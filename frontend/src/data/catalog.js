import { PRODUCTS } from "./products.js";

/* Live catalogue data - filled from the GrosGo API (MySQL) by catalogStore.js before the app renders. */
export const CATEGORIES = [];
export const CAT_TINT = {};
export const DEALS = [];
export const COMBOS = [];

export const productById = (id) => PRODUCTS.find(p => p.id === id);

export function productsForCollection(collection) {
  if (!collection.productIds) return PRODUCTS.filter((product) => product.categorySlug === collection.slug);
  const byId = new Map(PRODUCTS.map((product) => [String(product.id), product]));
  return collection.productIds.map((id) => byId.get(String(id))).filter(Boolean);
}

export const bundleTotal = (c) => c.items.reduce((s,[id,q]) => s + productById(id).price * q, 0);

export const bundleCount = (c) => c.items.reduce((s,[,q]) => s + q, 0);
