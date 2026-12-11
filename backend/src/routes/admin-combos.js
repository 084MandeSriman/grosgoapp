import { Router } from "express";
import { query, withTransaction } from "../db.js";
import { bad, HttpError, notFound, slugify, str } from "../utils/http.js";

const r = Router();
const validId = (id) => /^[1-9]\d{0,19}$/.test(id) && BigInt(id) <= 18446744073709551615n;

r.param("id", (_req, _res, next, id) => {
  if (!validId(id)) throw notFound("Combo not found.");
  next();
});

function readCombo(body) {
  const name = str(body?.name, 160);
  if (!name) throw bad("Combo name is required.");
  if (typeof body.isActive !== "boolean") throw bad("Visibility must be true or false.");
  if (!Array.isArray(body.items) || body.items.length === 0) throw bad("Add at least one product.");
  const seen = new Set();
  const items = body.items.map((item) => {
    const id = String(item?.productId ?? "");
    if (!validId(id) || seen.has(id)) throw bad("Choose a different product for each row.");
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      throw bad("Product quantities must be whole numbers from 1 to 99.");
    }
    seen.add(id);
    return [id, item.quantity];
  });
  return {
    fields: [name, str(body.short, 190), str(body.copy, 400), str(body.image, 500),
      str(body.icon, 16) || "🛍️", body.isActive],
    items,
  };
}

async function saveItems(conn, id, items) {
  const rows = items.map(([productId, quantity], position) => [id, productId, quantity, position]);
  try {
    await conn.query("INSERT INTO combo_items (combo_id, product_id, qty, position) VALUES ?", [rows]);
  } catch (error) {
    if (error.code === "ER_NO_REFERENCED_ROW_2") throw bad("One of these products no longer exists. Refresh the product list and try again.");
    throw error;
  }
}

r.get("/", async (_req, res) => {
  const [rows, items, products] = await Promise.all([
    query("SELECT id, slug, name, short, copy, image, icon, is_active FROM combos ORDER BY sort_order, id"),
    query("SELECT combo_id, product_id, qty FROM combo_items ORDER BY combo_id, position, product_id"),
    query(`SELECT p.id, p.name, (p.is_active AND c.is_active) AS is_active
           FROM products p JOIN categories c ON c.id = p.category_id ORDER BY p.name, p.id`),
  ]);
  const byCombo = new Map();
  for (const item of items) {
    if (!byCombo.has(item.combo_id)) byCombo.set(item.combo_id, []);
    byCombo.get(item.combo_id).push({ productId: String(item.product_id), quantity: item.qty });
  }
  res.json({
    combos: rows.map(({ is_active, ...row }) => ({ ...row, isActive: !!is_active, items: byCombo.get(row.id) || [] })),
    products: products.map(({ id, name, is_active }) => ({ id: String(id), name, isActive: !!is_active })),
  });
});

r.post("/", async (req, res) => {
  const { fields, items } = readCombo(req.body);
  const id = await withTransaction(async (conn) => {
    const base = slugify(fields[0]);
    let slug = base;
    for (let suffix = 2; ; suffix++) {
      const [rows] = await conn.query("SELECT id FROM combos WHERE slug = ?", [slug]);
      if (!rows.length) break;
      slug = `${base}-${suffix}`;
    }
    const [[{ nextOrder }]] = await conn.query("SELECT COALESCE(MAX(sort_order), 0) + 1 AS nextOrder FROM combos");
    let result;
    try {
      [result] = await conn.query(
        "INSERT INTO combos (slug, name, short, copy, image, icon, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [slug, ...fields, nextOrder],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "That combo link was just taken. Please try again.");
      throw error;
    }
    await saveItems(conn, result.insertId, items);
    return result.insertId;
  });
  res.status(201).json({ id });
});

r.put("/:id", async (req, res) => {
  const id = req.params.id;
  const { fields, items } = readCombo(req.body);
  await withTransaction(async (conn) => {
    const [rows] = await conn.query("SELECT id FROM combos WHERE id = ? FOR UPDATE", [id]);
    if (!rows.length) throw notFound("Combo not found.");
    await conn.query("UPDATE combos SET name=?, short=?, copy=?, image=?, icon=?, is_active=? WHERE id=?", [...fields, id]);
    await conn.query("DELETE FROM combo_items WHERE combo_id = ?", [id]);
    await saveItems(conn, id, items);
  });
  res.json({ ok: true });
});

r.delete("/:id", async (req, res) => {
  const result = await query("DELETE FROM combos WHERE id = ?", [req.params.id]);
  if (!result.affectedRows) throw notFound("Combo not found.");
  res.json({ ok: true });
});

export default r;
