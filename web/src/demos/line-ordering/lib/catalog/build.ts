import type {
  CatalogRows,
  OptionGroupRow,
  OptionValueRow,
  PublicCatalog,
  PublicOptionGroup,
  PublicProduct,
} from "./types.ts";

function bySortOrder<T extends { sort_order: number; name: string; id: string }>(
  a: T,
  b: T,
): number {
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  const byName = a.name.localeCompare(b.name, "th");
  if (byName !== 0) return byName;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Indexed view of the *orderable* catalog: only active categories, active
 * products inside an active category, active option groups, and active option
 * values. Inactive or orphaned records are absent, so anything not found here
 * is unavailable to customers.
 *
 * Row-level security already hides inactive rows from the anon role, but it
 * does not check a product's category, so the category filter is enforced here.
 */
export type ActiveCatalogIndex = {
  categories: CatalogRows["categories"];
  products: Map<string, CatalogRows["products"][number]>;
  groupsByProduct: Map<string, OptionGroupRow[]>;
  valuesByGroup: Map<string, OptionValueRow[]>;
  values: Map<string, OptionValueRow>;
  groups: Map<string, OptionGroupRow>;
};

export function buildActiveCatalogIndex(rows: CatalogRows): ActiveCatalogIndex {
  const categories = rows.categories.filter((c) => c.is_active).sort(bySortOrder);
  const activeCategoryIds = new Set(categories.map((c) => c.id));

  const products = new Map<string, CatalogRows["products"][number]>();
  for (const product of rows.products) {
    if (
      product.is_active &&
      product.category_id !== null &&
      activeCategoryIds.has(product.category_id)
    ) {
      products.set(product.id, product);
    }
  }

  const groups = new Map<string, OptionGroupRow>();
  const groupsByProduct = new Map<string, OptionGroupRow[]>();
  for (const group of rows.optionGroups) {
    if (!group.is_active || !products.has(group.product_id)) continue;
    groups.set(group.id, group);
    const list = groupsByProduct.get(group.product_id) ?? [];
    list.push(group);
    groupsByProduct.set(group.product_id, list);
  }
  for (const list of groupsByProduct.values()) list.sort(bySortOrder);

  const values = new Map<string, OptionValueRow>();
  const valuesByGroup = new Map<string, OptionValueRow[]>();
  for (const value of rows.optionValues) {
    if (!value.is_active || !groups.has(value.group_id)) continue;
    values.set(value.id, value);
    const list = valuesByGroup.get(value.group_id) ?? [];
    list.push(value);
    valuesByGroup.set(value.group_id, list);
  }
  for (const list of valuesByGroup.values()) list.sort(bySortOrder);

  return { categories, products, groupsByProduct, valuesByGroup, values, groups };
}

/**
 * A group is satisfiable when its minimum can be met with distinct active
 * values. (Selecting the same value more than once is not supported yet; see
 * the pricing engine.)
 */
export function isGroupSatisfiable(
  group: OptionGroupRow,
  activeValueCount: number,
): boolean {
  return activeValueCount >= group.min_selections;
}

export function buildPublicCatalog(rows: CatalogRows): PublicCatalog {
  const index = buildActiveCatalogIndex(rows);

  const products: PublicProduct[] = [...index.products.values()]
    .sort(bySortOrder)
    .map((product) => {
      const groups = index.groupsByProduct.get(product.id) ?? [];
      let isOrderable = true;
      const optionGroups: PublicOptionGroup[] = groups.map((group) => {
        const values = index.valuesByGroup.get(group.id) ?? [];
        if (!isGroupSatisfiable(group, values.length)) isOrderable = false;
        return {
          id: group.id,
          name: group.name,
          name_en: group.name_en ?? null,
          description: group.description,
          is_required: group.is_required,
          min_selections: group.min_selections,
          max_selections: group.max_selections,
          values: values.map((value) => ({
            id: value.id,
            name: value.name,
            name_en: value.name_en ?? null,
            description: value.description,
            additional_price_satang: value.additional_price_satang,
          })),
        };
      });

      return {
        id: product.id,
        // Non-null: the index only keeps products with an active category.
        category_id: product.category_id as string,
        name: product.name,
        name_en: product.name_en ?? null,
        description: product.description,
        base_price_satang: product.base_price_satang,
        image_path: product.image_path,
        is_orderable: isOrderable,
        option_groups: optionGroups,
      };
    });

  return {
    categories: index.categories.map((c) => ({ id: c.id, name: c.name, name_en: c.name_en ?? null })),
    products,
  };
}
