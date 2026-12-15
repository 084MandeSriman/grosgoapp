import { Router } from "express";
import { pool, query, queryOne, withTransaction } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { bad, notFound, str, int, clamp, money, HttpError } from "../utils/http.js";
import { orderOut } from "../utils/serialize.js";
import { checkoutDiscounts } from "../utils/discounts.js";
import { validAnalyticsId } from "./analytics-events.js";

const r = Router();

export async function ordersWithItems(where, params) {
  const orders = await query(`SELECT * FROM orders WHERE ${where} ORDER BY created_at DESC, id DESC`, params);
  if (!orders.length) return [];
  const items = await query("SELECT * FROM order_items WHERE order_id IN (?) ORDER BY id", [orders.map((o) => o.id)]);
  const by = {};
  items.forEach((i) => (by[i.order_id] ||= []).push(i));
  return orders.map((o) => orderOut(o, by[o.id] || []));
}

r.get("/orders", requireAuth, async (req, res) => {
  res.json({ orders: await ordersWithItems("user_id = ?", [req.user.id]) });
});

r.get("/orders/:number", requireAuth, async (req, res) => {
  const [o] = await ordersWithItems("user_id = ? AND number = ?", [req.user.id, String(req.params.number)]);
  if (!o) throw notFound("We couldn't find that order.");
  res.json({ order: o });
});

const METHODS = ["card", "paypal", "apple"];
const FREE_DELIVERY_FROM = 35;
const DELIVERY_FEE = 2.5;

r.put("/checkout-attempts/:key", requireAuth, async (req, res) => {
  const key = req.params.key;
  if (!/^[\w.-]{1,80}$/.test(key)) throw bad("Invalid checkout reference.");
  const { total, itemCount } = await orderEstimate(req.body?.items);
  await query(
    `INSERT INTO order_checkout_attempts (user_id, checkout_key, item_count, total)
     VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE item_count = ?, total = ?, last_seen = CURRENT_TIMESTAMP`,
    [req.user.id, key, itemCount, total, itemCount, total],
  );
  res.status(204).end();
});

export async function orderEstimate(items) {
  const entries = Object.entries(items || {});
  if (!entries.length || entries.some(([id, qty]) =>
    !/^[1-9]\d*$/.test(id) || !Number.isInteger(qty) || qty < 1 || qty > 99)) {
    throw bad("Choose products with quantities from 1 to 99.");
  }
  const rows = await query(
    `SELECT p.id, p.price FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.id IN (?) AND p.is_active = 1 AND c.is_active = 1`, [entries.map(([id]) => id)],
  );
  if (rows.length !== entries.length) throw bad("Some products are no longer available.");
  const subtotal = money(rows.reduce((sum, row) => sum + Number(row.price) * items[row.id], 0));
  return { total: money(subtotal + (subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE)),
    itemCount: entries.reduce((sum, [, qty]) => sum + qty, 0) };
}

async function loadCheckoutLines(dbQuery, items, lock = false) {
  const wanted = Object.entries(items && typeof items === "object" ? items : {})
    .filter(([id]) => /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)))
    .map(([id, q]) => [int(id), clamp(int(q), 0, 99)])
    .filter(([id, q]) => id > 0 && q > 0);
  if (!wanted.length) throw bad("Your basket is empty.");
  const ids = wanted.map((w) => w[0]);
  const [rows] = await dbQuery(
    `SELECT p.id,p.name,p.unit,p.price,p.stock,p.shop_stock,p.category_id,p.tag,p.details,p.is_active,
       c.title AS category,c.title AS c_title,c.is_active AS c_is_active
     FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.id IN (?) AND p.is_active = 1 AND c.is_active = 1 ${lock ? "FOR UPDATE" : ""}`, [ids]);
  const byId = new Map(rows.map((p) => [Number(p.id), p]));
  const lines = [];
  for (const [id, qty] of wanted) {
    const p = byId.get(id);
    if (!p) throw bad("An item in your basket is no longer available. Please refresh the page and review your basket.");
    if (p.stock < qty) throw bad(p.stock > 0 ? `Only ${p.stock} of "${p.name}" left in stock. Please lower the quantity.` : `Sorry, "${p.name}" is out of stock right now.`);
    lines.push({ ...p, qty, shopQty: Math.max(0, qty - (p.stock - p.shop_stock)) });
  }
  return lines;
}

async function checkoutTotal(dbQuery, uid, lines, code, { lock, manual } = {}) {
  const subtotal = money(lines.reduce((sum, line) => sum + Number(line.price) * line.qty, 0));
  const fee = subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  return manual ? { subtotal, fee, total: money(subtotal + fee), discounts: [] }
    : checkoutDiscounts(dbQuery, uid, lines, fee, code, lock);
}

r.post("/checkout/quote", requireAuth, async (req, res) => {
  const dbQuery = pool.query.bind(pool);
  const lines = await loadCheckoutLines(dbQuery, req.body?.items);
  const quote = await checkoutTotal(dbQuery, req.user.id, lines, req.body?.discountCode);
  res.json({ ...quote, discounts: quote.discounts.map(({ title, code, amount }) => ({ title, code, amount })) });
});

export async function createOrder(c, uid, body, idem, { manual = false } = {}) {
  const d = body?.delivery || {};
  const delivery = {
    name: str(d.name, 120), phone: str(d.phone, 40), address: str(d.address, 255),
    city: str(d.city, 120) || "London", postcode: str(d.postcode, 20), slot: str(d.slot, 80),
  };
  if (!delivery.name || !delivery.address || !delivery.postcode) throw bad("Please complete the required delivery details.");
  const method = manual ? "manual" : METHODS.includes(body?.payment?.method) ? body.payment.method : "card";
  const dbQuery = c.query.bind(c);
  const lines = await loadCheckoutLines(dbQuery, body?.items, true);
  const { subtotal, fee, total, discounts } = await checkoutTotal(dbQuery, uid, lines, body?.discountCode, { lock: true, manual });
  if (!manual && body?.quotedTotal !== undefined && body.quotedTotal !== total) {
    throw new HttpError(409, "Your order total changed. Review the updated total and try again.");
  }

  let orderId = null, number = "";
  for (let attempt = 0; attempt < 6 && !orderId; attempt++) {
    number = "GG-" + (100000 + Math.floor(Math.random() * 900000));
    try {
      const [ins] = await c.query(
        `INSERT INTO orders (number,user_id,subtotal,fee,total,payment_method,delivery_name,delivery_phone,delivery_address,delivery_city,delivery_postcode,delivery_slot,idempotency_key,discounts)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [number, uid, subtotal, fee, total, method, delivery.name, delivery.phone, delivery.address, delivery.city, delivery.postcode, delivery.slot, idem,
          discounts.length ? JSON.stringify(discounts) : null]);
      orderId = ins.insertId;
    } catch (e) {
      if (e.code === "ER_DUP_ENTRY" && /uq_orders_idem/.test(e.message)) throw new HttpError(409, "This order was already submitted.");
      if (e.code !== "ER_DUP_ENTRY") throw e;
    }
  }
  if (!orderId) throw new HttpError(500, "Could not create the order number. Please try again.");
  if (discounts.length) {
    await c.query("INSERT INTO discount_redemptions (discount_id,order_id,user_id,amount) VALUES ?",
      [discounts.map(({ id, amount }) => [id, orderId, uid, amount])]);
  }

  await c.query("INSERT INTO order_items (order_id,product_id,name,unit,category,price,qty,shop_qty) VALUES ?",
    [lines.map((l) => [orderId, l.id, l.name, l.unit, l.category, l.price, l.qty, l.shopQty])]);
  for (const l of lines) {
    await c.query("UPDATE products SET stock = stock - ?, shop_stock = shop_stock - ? WHERE id = ?", [l.qty, l.shopQty, l.id]);
  }
  return orderId;
}

r.post("/orders", requireAuth, async (req, res) => {
  const uid = req.user.id;
  const idem = str(req.get("idempotency-key"), 80) || null;

  // a retried request (double click, bad network) returns the order that was already placed
  if (idem) {
    const [existing] = await ordersWithItems("user_id = ? AND idempotency_key = ?", [uid, idem]);
    if (existing) return res.json({ order: existing });
  }

  const created = await withTransaction(async (c) => {
    const id = await createOrder(c, uid, req.body, idem);
    const session = req.get("x-analytics-session");
    if (validAnalyticsId(session)) {
      await c.query(`INSERT INTO analytics_order_sessions (order_id,session_id)
        SELECT ?,id FROM analytics_sessions WHERE id=? AND last_seen >= UTC_TIMESTAMP() - INTERVAL 30 MINUTE`, [id, session]);
    }
    await c.query("DELETE FROM cart_items WHERE user_id = ?", [uid]);
    return id;
  }).catch(async (error) => {
    if (idem && error instanceof HttpError) {
      const [existing] = await ordersWithItems("user_id = ? AND idempotency_key = ?", [uid, idem]);
      if (existing) return existing.id;
    }
    throw error;
  });

  const [order] = await ordersWithItems("id = ?", [created]);
  res.status(201).json({ order });
});

export default r;
