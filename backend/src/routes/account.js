/* cart, addresses, preferences, newsletter - everything that belongs to the signed-in customer */
import { Router } from "express";
import { pool, query, queryOne, withTransaction } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { bad, notFound, str, int, clamp, emailOk, parseJson } from "../utils/http.js";

const r = Router();

/* ---------------- cart ---------------- */
r.get("/cart", requireAuth, async (req, res) => {
  const rows = await query(
    `SELECT ci.product_id, ci.qty FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.user_id = ? AND p.is_active = 1`,
    [req.user.id]);
  res.json({ items: Object.fromEntries(rows.map((x) => [x.product_id, x.qty])) });
});

r.put("/cart", requireAuth, async (req, res) => {
  const raw = req.body?.items && typeof req.body.items === "object" ? req.body.items : {};
  const wanted = Object.entries(raw)
    .map(([id, q]) => [int(id), clamp(int(q), 0, 99)])
    .filter(([id, q]) => id > 0 && q > 0)
    .slice(0, 200);
  await withTransaction(async (c) => {
    await c.query("DELETE FROM cart_items WHERE user_id = ?", [req.user.id]);
    if (wanted.length) {
      const [valid] = await c.query("SELECT id FROM products WHERE id IN (?)", [wanted.map((w) => w[0])]);
      const ok = new Set(valid.map((v) => v.id));
      const rows = wanted.filter(([id]) => ok.has(id)).map(([id, q]) => [req.user.id, id, q]);
      if (rows.length) await c.query("INSERT INTO cart_items (user_id,product_id,qty) VALUES ?", [rows]);
    }
  });
  res.json({ ok: true });
});

/* ---------------- addresses ---------------- */
const addrOut = (a) => ({ id: a.id, label: a.label, line: a.line, city: a.city, postcode: a.postcode, isDefault: !!a.is_default });

r.get("/addresses", requireAuth, async (req, res) => {
  const rows = await query("SELECT * FROM addresses WHERE user_id = ? ORDER BY id", [req.user.id]);
  res.json({ addresses: rows.map(addrOut) });
});

r.post("/addresses", requireAuth, async (req, res) => {
  const label = str(req.body?.label, 60) || "Home";
  const line = str(req.body?.line, 255), city = str(req.body?.city, 120), postcode = str(req.body?.postcode, 20);
  if (!line || !city || !postcode) throw bad("Please fill in the street address, town / city and postcode.");
  const has = await queryOne("SELECT COUNT(*) AS n FROM addresses WHERE user_id = ?", [req.user.id]);
  const [ins] = await pool.query(
    "INSERT INTO addresses (user_id,label,line,city,postcode,is_default) VALUES (?,?,?,?,?,?)",
    [req.user.id, label, line, city, postcode, has.n === 0 ? 1 : 0]);
  const a = await queryOne("SELECT * FROM addresses WHERE id = ?", [ins.insertId]);
  res.status(201).json({ address: addrOut(a) });
});

r.post("/addresses/:id/default", requireAuth, async (req, res) => {
  const id = int(req.params.id);
  if (!(await queryOne("SELECT id FROM addresses WHERE id=? AND user_id=?", [id, req.user.id]))) throw notFound("Address not found.");
  await query("UPDATE addresses SET is_default = (id = ?) WHERE user_id = ?", [id, req.user.id]);
  res.json({ ok: true });
});

r.delete("/addresses/:id", requireAuth, async (req, res) => {
  const id = int(req.params.id);
  await query("DELETE FROM addresses WHERE id=? AND user_id=?", [id, req.user.id]);
  const left = await query("SELECT id,is_default FROM addresses WHERE user_id=? ORDER BY id", [req.user.id]);
  if (left.length && !left.some((a) => a.is_default)) await query("UPDATE addresses SET is_default=1 WHERE id=?", [left[0].id]);
  res.json({ ok: true });
});

/* ---------------- preferences ---------------- */
const DEFAULT_NOTIFY = { "Order updates by email": true, "Delivery status by SMS": true, "Offers and new arrivals": false, "Back-in-stock alerts": true };
const DEFAULT_SETTINGS = { "Allow substitutions if an item is out of stock": true, "Contactless delivery": true, "Eco-friendly packaging": false };

r.get("/preferences", requireAuth, async (req, res) => {
  const p = await queryOne("SELECT notify,settings FROM user_preferences WHERE user_id = ?", [req.user.id]);
  res.json({ notify: parseJson(p?.notify, DEFAULT_NOTIFY), settings: parseJson(p?.settings, DEFAULT_SETTINGS) });
});

const boolMap = (o) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).slice(0, 30).map(([k, v]) => [str(k, 80), !!v]));
r.put("/preferences", requireAuth, async (req, res) => {
  await query(
    `INSERT INTO user_preferences (user_id,notify,settings) VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE notify = VALUES(notify), settings = VALUES(settings)`,
    [req.user.id, JSON.stringify(boolMap(req.body?.notify)), JSON.stringify(boolMap(req.body?.settings))]);
  res.json({ ok: true });
});

/* ---------------- newsletter (public) ---------------- */
r.post("/newsletter", async (req, res) => {
  const email = str(req.body?.email, 190).toLowerCase();
  if (!emailOk(email)) throw bad("Please enter a valid email address.");
  await query("INSERT IGNORE INTO newsletter_subscribers (email) VALUES (?)", [email]);
  res.json({ ok: true });
});

export default r;
