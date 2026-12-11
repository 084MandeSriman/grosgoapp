import { Router } from "express";
import { query, queryOne } from "../db.js";
import { bad, HttpError, notFound, slugify, str } from "../utils/http.js";
import { dealOut } from "../utils/serialize.js";

const r = Router();
const adminDeal = (row) => ({ ...dealOut(row), id: row.id, isActive: !!row.is_active });

r.param("id", (req, _res, next, id) => {
  if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > 18446744073709551615n) throw notFound("Deal not found.");
  next();
});

async function readDeal(body, existing) {
  const title = str(body?.title ?? existing?.title, 160);
  if (!title) throw bad("Deal name is required.");
  const type = body?.rule?.type ?? existing?.rule_type;
  let value = String(body?.rule?.value ?? existing?.rule_value ?? "").trim();
  const changed = type !== existing?.rule_type || value !== existing?.rule_value;
  if (changed) {
    switch (type) {
      case "max_price":
        if (!/^\d+(?:\.\d{1,2})?$/.test(value) || Number(value) > 99999999.99) {
          throw bad("Enter a valid maximum price with up to two decimal places.");
        }
        value = Number(value).toFixed(2);
        break;
      case "category":
        if (value.length > 120 || !value || !(await queryOne("SELECT id FROM categories WHERE slug = ?", [value]))) {
          throw bad("Choose an existing category.");
        }
        break;
      case "products": {
        if (value.length > 500 || !/^[1-9]\d*(?:,[1-9]\d*)*$/.test(value)) {
          throw bad("Choose products for this deal. If the list is too long, select fewer products.");
        }
        const ids = [...new Set(value.split(","))];
        const rows = await query("SELECT id FROM products WHERE id IN (?)", [ids]);
        if (rows.length !== ids.length) throw bad("One or more selected products no longer exist.");
        value = ids.join(",");
        break;
      }
      default:
        throw bad("Choose how to select products for this deal.");
    }
  }
  if (body?.isActive !== undefined && typeof body.isActive !== "boolean") {
    throw bad("Visibility must be true or false.");
  }
  return [
    title,
    str(body?.sub ?? existing?.sub, 190),
    str(body?.copy ?? existing?.copy, 400),
    str(body?.image ?? existing?.image, 500),
    str(body?.icon ?? existing?.icon, 16) || "🏷️",
    type, value, body?.isActive ?? existing?.is_active ?? true,
  ];
}

r.get("/", async (_req, res) => {
  const [deals, categories, products] = await Promise.all([
    query("SELECT * FROM deals ORDER BY sort_order, id"),
    query("SELECT slug, title FROM categories ORDER BY sort_order, id"),
    query("SELECT id, name FROM products ORDER BY name, id"),
  ]);
  res.json({ deals: deals.map(adminDeal), categories, products });
});

r.post("/", async (req, res) => {
  const fields = await readDeal(req.body);
  const base = slugify(fields[0]);
  let slug = base;
  for (let suffix = 2; await queryOne("SELECT id FROM deals WHERE slug = ?", [slug]); suffix++) {
    slug = `${base}-${suffix}`;
  }
  const { nextOrder } = await queryOne("SELECT COALESCE(MAX(sort_order), 0) + 1 AS nextOrder FROM deals");
  let result;
  try {
    result = await query(
      `INSERT INTO deals (slug, title, sub, copy, image, icon, rule_type, rule_value, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [slug, ...fields, nextOrder],
    );
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "That deal link was just taken. Please try again.");
    throw error;
  }
  res.status(201).json({ id: result.insertId });
});

r.put("/:id", async (req, res) => {
  const existing = await queryOne("SELECT * FROM deals WHERE id = ?", [req.params.id]);
  if (!existing) throw notFound("Deal not found.");
  const fields = await readDeal(req.body, existing);
  const result = await query(
    "UPDATE deals SET title=?, sub=?, copy=?, image=?, icon=?, rule_type=?, rule_value=?, is_active=? WHERE id=?",
    [...fields, existing.id],
  );
  if (!result.affectedRows) throw notFound("Deal not found.");
  res.json({ ok: true });
});

r.delete("/:id", async (req, res) => {
  const result = await query("DELETE FROM deals WHERE id = ?", [req.params.id]);
  if (!result.affectedRows) throw notFound("Deal not found.");
  res.json({ ok: true });
});

export default r;
