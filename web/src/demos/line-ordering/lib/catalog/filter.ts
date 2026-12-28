import type { Product } from "../../types/ordering.ts";

/** Storefront category + text search filter (client-side, display only). */
export function filterStorefrontProducts(params: {
  products: Product[];
  categoryId: string;
  searchQuery: string;
}): Product[] {
  const query = params.searchQuery.trim().toLowerCase();
  return params.products.filter((product) => {
    const matchesCategory =
      params.categoryId === "all" || product.categoryId === params.categoryId;
    if (!matchesCategory) return false;
    if (!query) return true;
    return (
      product.name.toLowerCase().includes(query) ||
      product.englishName.toLowerCase().includes(query) ||
      product.description.toLowerCase().includes(query)
    );
  });
}
