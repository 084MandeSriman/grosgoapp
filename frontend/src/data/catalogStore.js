import { storefrontSettings } from "./storeSettings.js";
/* Loads the catalogue from the API and pours it into the shared arrays the pages already use. */
import { api, assetUrl } from "../api.js";
import { PRODUCTS, ART } from "./products.js";
import { CATEGORIES, CAT_TINT, DEALS, COMBOS } from "./catalog.js";

const swap = (target, items) => target.splice(0, target.length, ...items);

export async function loadCatalog() {
  const d = await api("/catalog");
  Object.assign(storefrontSettings, d.settings);

  swap(CATEGORIES, d.categories.map((c) => ({ ...c, image: assetUrl(c.image) })));
  Object.keys(CAT_TINT).forEach((k) => delete CAT_TINT[k]);
  d.categories.forEach((c) => { CAT_TINT[c.slug] = c.tint; });

  Object.keys(ART).forEach((k) => delete ART[k]);
  d.products.forEach((p) => { if (p.art) ART[p.id] = p.art; });
  swap(PRODUCTS, d.products.map((p) => ({ ...p, image: assetUrl(p.image) })));

  swap(DEALS, d.deals.map((x) => {
    const { type, value } = x.rule;
    const pick = type === "max_price" ? (p) => p.price <= Number(value)
      : type === "category" ? (p) => p.categorySlug === value
      : (() => { const ids = new Set(String(value).split(",").map((id) => id.trim())); return (p) => ids.has(String(p.id)); })();
    return { ...x, image: assetUrl(x.image), pick };
  }));
  swap(COMBOS, d.combos.map((c) => ({ ...c, image: assetUrl(c.image) })));
}
