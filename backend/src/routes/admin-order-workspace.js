import { Router } from "express";
import { query, queryOne, withTransaction } from "../db.js";
import { bad, notFound, HttpError, parseJson, str } from "../utils/http.js";
import { createOrder, orderEstimate } from "./orders.js";

const r = Router();
r.param("id", (_req, _res, next, id) => {
  if (!/^[1-9]\d{0,19}$/.test(id)) throw notFound("Record not found.");
  next();
});

r.get("/summary", async (_req, res) => {
  const stats = await queryOne(`
    SELECT COUNT(*) AS orders,
      COALESCE(SUM(o.status IN ('placed', 'preparing')), 0) AS awaitingFulfilment,
      COALESCE(SUM(o.status = 'out_for_delivery'), 0) AS outForDelivery,
      COALESCE(SUM(o.status = 'delivered'), 0) AS delivered
    FROM orders o`);
  res.json(Object.fromEntries(Object.entries(stats).map(([key, value]) => [key, Number(value)])));
});

r.get("/draft-options", async (_req, res) => {
  const [customers, products] = await Promise.all([
    query("SELECT id, name, email FROM users WHERE role = 'customer' AND is_active = 1 ORDER BY name, id"),
    query(`SELECT p.id, p.name, p.price FROM products p JOIN categories c ON c.id = p.category_id
           WHERE p.is_active = 1 AND c.is_active = 1 ORDER BY p.name, p.id`),
  ]);
  res.json({ customers, products });
});

r.get("/drafts", async (_req, res) => {
  const items = await query(`SELECT d.*, u.name AS customer, u.email, o.number AS orderNumber
    FROM order_drafts d JOIN users u ON u.id = d.user_id LEFT JOIN orders o ON o.id = d.order_id
    ORDER BY d.updated_at DESC, d.id DESC`);
  res.json({ items: items.map((row) => ({ ...row, details: parseJson(row.details, {}) })) });
});

async function draftFields(body) {
  const userId = String(body?.userId ?? "");
  if (!/^[1-9]\d{0,19}$/.test(userId) || !(await queryOne(
    "SELECT id FROM users WHERE id = ? AND role = 'customer' AND is_active = 1", [userId],
  ))) throw bad("Choose an active customer.");
  const items = body?.items;
  const { total } = await orderEstimate(items);
  const delivery = Object.fromEntries(Object.entries({
    name: 120, address: 255, city: 120, postcode: 20, phone: 40, slot: 80,
  }).map(([key, length]) => [key, str(body.delivery?.[key], length)]));
  return [userId, JSON.stringify({ delivery, items }), total];
}

r.post("/drafts", async (req, res) => {
  const result = await query("INSERT INTO order_drafts (user_id, details, total) VALUES (?, ?, ?)", await draftFields(req.body));
  res.status(201).json({ id: result.insertId });
});

r.put("/drafts/:id", async (req, res) => {
  const fields = await draftFields(req.body);
  const result = await query("UPDATE order_drafts SET user_id = ?, details = ?, total = ? WHERE id = ? AND order_id IS NULL",
    [...fields, req.params.id]);
  if (!result.affectedRows) throw notFound("Open draft not found.");
  res.json({ ok: true });
});

r.delete("/drafts/:id", async (req, res) => {
  const result = await query("DELETE FROM order_drafts WHERE id = ? AND order_id IS NULL", [req.params.id]);
  if (!result.affectedRows) throw notFound("Open draft not found.");
  res.json({ ok: true });
});

r.post("/drafts/:id/convert", async (req, res) => {
  const orderId = await withTransaction(async (conn) => {
    const [[draft]] = await conn.query("SELECT * FROM order_drafts WHERE id = ? FOR UPDATE", [req.params.id]);
    if (!draft) throw notFound("Draft not found.");
    if (draft.order_id) return draft.order_id;
    const [[customer]] = await conn.query("SELECT id FROM users WHERE id = ? AND is_active = 1 AND role = 'customer' FOR UPDATE", [draft.user_id]);
    if (!customer) throw bad("The draft customer is no longer active.");
    const id = await createOrder(conn, draft.user_id, parseJson(draft.details, {}), null, { manual: true });
    await conn.query("UPDATE order_drafts SET order_id = ? WHERE id = ?", [id, draft.id]);
    return id;
  });
  res.json({ orderId });
});

r.get("/labels", async (_req, res) => {
  const items = await query(`SELECT l.*, o.number, o.status, o.delivery_name, o.delivery_address,
      o.delivery_city, o.delivery_postcode
    FROM order_shipping_labels l JOIN orders o ON o.id = l.order_id ORDER BY l.created_at DESC, l.order_id DESC`);
  res.json({ items });
});

r.put("/labels/:id", async (req, res) => {
  const result = await query(`INSERT INTO order_shipping_labels (order_id)
    SELECT id FROM orders WHERE id = ? AND status <> 'cancelled'
    AND delivery_address <> '' AND delivery_postcode <> ''
    AND (payment_method <> 'stripe' OR EXISTS (
      SELECT 1 FROM stripe_checkouts s WHERE s.order_id=orders.id AND s.state='paid'
    ))
    ON DUPLICATE KEY UPDATE order_id = order_shipping_labels.order_id`, [req.params.id]);
  if (!result.affectedRows && !(await queryOne("SELECT order_id FROM order_shipping_labels WHERE order_id = ?", [req.params.id]))) {
    throw new HttpError(409, "An active order with a delivery address is required.");
  }
  res.json({ ok: true });
});

r.patch("/labels/:id/printed", async (req, res) => {
  const result = await query("UPDATE order_shipping_labels SET printed_at = CURRENT_TIMESTAMP WHERE order_id = ?", [req.params.id]);
  if (!result.affectedRows) throw notFound("Shipping label not found.");
  res.json({ ok: true });
});

r.get("/abandoned", async (_req, res) => {
  const items = await query(`SELECT a.checkout_key AS checkoutKey, a.last_seen AS lastSeen,
      a.item_count AS itemCount, a.total, u.name AS customer, u.email
    FROM order_checkout_attempts a JOIN users u ON u.id = a.user_id
    LEFT JOIN orders o ON o.user_id = a.user_id
      AND CAST(o.idempotency_key AS BINARY) = CAST(a.checkout_key AS BINARY)
    WHERE a.last_seen <= UTC_TIMESTAMP() - INTERVAL 1 HOUR AND o.id IS NULL
    ORDER BY a.last_seen DESC, a.user_id, a.checkout_key`);
  res.json({ items });
});

export default r;
