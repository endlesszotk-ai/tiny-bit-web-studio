import type { CatalogRows } from "../../../line-ordering/lib/catalog/types.ts";

import type { ChannelPrices } from "./types.ts";

/**
 * The menu a platform channel sells: only products and option values that have a price in the
 * channel's own table, at that price. Anything unpriced is dropped, so it cannot even be tapped
 * (the database refuses it too). A product whose required group has no priced value is left in
 * the rows; `buildPublicCatalog` then marks it not orderable.
 */
export function applyChannelPrices(rows: CatalogRows, prices: ChannelPrices): CatalogRows {
  const productPrice = new Map(prices.products.map((p) => [p.product_id, p.price_satang]));
  const optionPrice = new Map(prices.options.map((o) => [o.option_value_id, o.additional_price_satang]));
  const products = rows.products
    .filter((p) => productPrice.has(p.id))
    .map((p) => ({ ...p, base_price_satang: productPrice.get(p.id) as number }));
  const soldProducts = new Set(products.map((p) => p.id));
  return {
    categories: rows.categories,
    products,
    optionGroups: rows.optionGroups.filter((g) => soldProducts.has(g.product_id)),
    optionValues: rows.optionValues
      .filter((v) => optionPrice.has(v.id))
      .map((v) => ({ ...v, additional_price_satang: optionPrice.get(v.id) as number })),
  };
}
