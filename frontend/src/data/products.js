/* Live product data. These arrays start empty and are filled from the GrosGo API (MySQL)
   by loadCatalog() in catalogStore.js BEFORE the app renders, so every page can keep
   importing PRODUCTS / ART exactly as before. */
export const PRODUCTS = [];
export const ART = {};
export const IM = {};

export const sortByPopularity = (a, b) => b.popularity - a.popularity;
export const bestSellerProducts = (products) => [...products].sort(sortByPopularity).slice(0, 10);
export const onePoundProducts = (products) => products.filter((product) => product.price <= 1);
