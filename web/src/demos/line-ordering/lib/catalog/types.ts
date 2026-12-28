/**
 * Catalog row shapes as read from Supabase, and the public catalog DTO
 * returned by GET /api/catalog. All money is integer satang.
 */

export type CategoryRow = {
  id: string;
  name: string;
  name_en?: string | null;
  sort_order: number;
  is_active: boolean;
};

export type ProductRow = {
  id: string;
  category_id: string | null;
  name: string;
  name_en?: string | null;
  description: string | null;
  base_price_satang: number;
  image_path: string | null;
  is_active: boolean;
  sort_order: number;
};

export type OptionGroupRow = {
  id: string;
  product_id: string;
  name: string;
  name_en?: string | null;
  description: string | null;
  is_required: boolean;
  min_selections: number;
  max_selections: number;
  sort_order: number;
  is_active: boolean;
};

export type OptionValueRow = {
  id: string;
  group_id: string;
  name: string;
  name_en?: string | null;
  description: string | null;
  additional_price_satang: number;
  sort_order: number;
  is_active: boolean;
};

export type CatalogRows = {
  categories: CategoryRow[];
  products: ProductRow[];
  optionGroups: OptionGroupRow[];
  optionValues: OptionValueRow[];
};

export type PublicOptionValue = {
  id: string;
  name: string;
  name_en?: string | null;
  description: string | null;
  additional_price_satang: number;
};

export type PublicOptionGroup = {
  id: string;
  name: string;
  name_en?: string | null;
  description: string | null;
  is_required: boolean;
  min_selections: number;
  max_selections: number;
  values: PublicOptionValue[];
};

export type PublicProduct = {
  id: string;
  category_id: string;
  name: string;
  name_en?: string | null;
  description: string | null;
  base_price_satang: number;
  image_path: string | null;
  /**
   * False when an active option group cannot be satisfied with the currently
   * active option values (for example, a required group with no active values).
   */
  is_orderable: boolean;
  option_groups: PublicOptionGroup[];
};

export type PublicCategory = {
  id: string;
  name: string;
  name_en?: string | null;
};

export type PublicCatalog = {
  categories: PublicCategory[];
  products: PublicProduct[];
};
