import { publicStoreAddress, storeSettings } from "../utils/store-settings.js";
import { checkoutMethods } from "../utils/payment-settings.js";
import { loadShipping } from "../utils/shipping-store.js";
/* public storefront catalogue - one call gives the website everything it shows */
import { Router } from "express";
import { query } from "../db.js";
import { parseJson } from "../utils/http.js";
import { categoryOut, dealOut, productOut } from "../utils/serialize.js";
import { collectionConfig, collectionProducts } from "../utils/collections.js";

const r = Router();

export const PRODUCT_SELECT = `
  SELECT p.*, c.title AS c_title, c.slug AS c_slug, c.icon AS c_icon, c.tint_from AS c_tint_from, c.tint_to AS c_tint_to,
    c.is_active AS c_is_active
  FROM products p JOIN categories c ON c.id = p.category_id`;

r.get("/catalog", async (_req, res) => {
  const [cats, prods, deals, combos, comboItems, reviews, settings, shippingProfile] = await Promise.all([
    query("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order, id"),
    query(`${PRODUCT_SELECT} WHERE p.is_active = 1 AND c.is_active = 1 ORDER BY p.id`),
    query("SELECT * FROM deals WHERE is_active = 1 AND slug <> ? ORDER BY sort_order, id", ["under-1"]),
    query("SELECT * FROM combos WHERE is_active = 1 ORDER BY sort_order, id"),
    query(`SELECT ci.combo_id, ci.product_id, ci.qty FROM combo_items ci
           JOIN products p ON p.id = ci.product_id AND p.is_active = 1
           JOIN categories c ON c.id = p.category_id AND c.is_active = 1
           ORDER BY ci.combo_id, ci.position`),
    query("SELECT name,place,rating,text FROM reviews WHERE is_active = 1 ORDER BY sort_order, id"),
    storeSettings(["general", "shipping", "checkout", "accounts", "privacy", "locations", "policies", "payments"]),
    loadShipping(),
  ]);

  const itemsByCombo = {};
  comboItems.forEach((i) => (itemsByCombo[i.combo_id] ||= []).push([i.product_id, i.qty]));

  res.set("Cache-Control", "no-cache");
  res.json({
    categories: cats.map((category) => {
      const config = collectionConfig(category);
      return { ...categoryOut(category), productIds: collectionProducts(category.id, config, prods).map((product) => product.id),
        seoTitle: config.seoTitle, seoDescription: config.seoDescription };
    }),
    products: prods.map(productOut),
    deals: deals.map(dealOut),
    combos: combos
      .map((c) => ({
        slug: c.slug, name: c.name, short: c.short, copy: c.copy, image: c.image, icon: c.icon,
        foods: parseJson(c.foods, []), items: itemsByCombo[c.id] || [],
      }))
      .filter((c) => c.items.length),
    reviews,
    settings: {
      ...settings,
      general: { storeAddress: publicStoreAddress(settings.general), name: settings.general.name, supportEmail: settings.general.supportEmail },
      payments: { methods: checkoutMethods(settings.payments) },
      shipping: { ...settings.shipping, profilesEnabled: shippingProfile.config.enabled },
      storefrontLocations: shippingProfile.config.locations.filter((row) => row.active && row.storefront).map((row) => ({
        id: row.id, name: row.name, address: row.address, country: row.country, phone: row.addressFields?.phone || "",
      })),
    },
  });
});

export default r;
