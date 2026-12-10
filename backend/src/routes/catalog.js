/* public storefront catalogue - one call gives the website everything it shows */
import { Router } from "express";
import { query } from "../db.js";
import { parseJson } from "../utils/http.js";
import { categoryOut, productOut } from "../utils/serialize.js";

const r = Router();

export const PRODUCT_SELECT = `
  SELECT p.*, c.title AS c_title, c.slug AS c_slug, c.icon AS c_icon, c.tint_from AS c_tint_from, c.tint_to AS c_tint_to
  FROM products p JOIN categories c ON c.id = p.category_id`;

r.get("/catalog", async (_req, res) => {
  const [cats, prods, deals, combos, comboItems, reviews] = await Promise.all([
    query("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order, id"),
    query(`${PRODUCT_SELECT} WHERE p.is_active = 1 AND c.is_active = 1 ORDER BY p.id`),
    query("SELECT * FROM deals WHERE is_active = 1 ORDER BY sort_order, id"),
    query("SELECT * FROM combos WHERE is_active = 1 ORDER BY sort_order, id"),
    query(`SELECT ci.combo_id, ci.product_id, ci.qty FROM combo_items ci
           JOIN products p ON p.id = ci.product_id AND p.is_active = 1
           JOIN categories c ON c.id = p.category_id AND c.is_active = 1
           ORDER BY ci.combo_id, ci.position`),
    query("SELECT name,place,rating,text FROM reviews WHERE is_active = 1 ORDER BY sort_order, id"),
  ]);

  const itemsByCombo = {};
  comboItems.forEach((i) => (itemsByCombo[i.combo_id] ||= []).push([i.product_id, i.qty]));

  res.set("Cache-Control", "no-cache");
  res.json({
    categories: cats.map(categoryOut),
    products: prods.map(productOut),
    deals: deals.map((d) => ({
      slug: d.slug, title: d.title, sub: d.sub, eyebrow: d.eyebrow, copy: d.copy, image: d.image, icon: d.icon,
      tone: d.tone, badge: d.badge, foods: parseJson(d.foods, []), rule: { type: d.rule_type, value: d.rule_value },
    })),
    combos: combos
      .map((c) => ({
        slug: c.slug, name: c.name, short: c.short, copy: c.copy, image: c.image, icon: c.icon,
        foods: parseJson(c.foods, []), items: itemsByCombo[c.id] || [],
      }))
      .filter((c) => c.items.length),
    reviews,
  });
});

export default r;
