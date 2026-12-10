import { Router } from "express";
import { pool, query, queryOne, withTransaction } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { bad, notFound, str, int, clamp, money, HttpError } from "../utils/http.js";
import { orderOut } from "../utils/serialize.js";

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

r.post("/orders", requireAuth, async (req, res) => {
  const uid = req.user.id;
  const idem = str(req.get("idempotency-key"), 80) || null;

  // a retried request (double click, bad network) returns the order that was already placed
  if (idem) {
    const [existing] = await ordersWithItems("user_id = ? AND idempotency_key = ?", [uid, idem]);
    if (existing) return res.json({ order: existing });
  }

  const wanted = Object.entries(req.body?.items && typeof req.body.items === "object" ? req.body.items : {})
    .map(([id, q]) => [int(id), clamp(int(q), 0, 99)])
    .filter(([id, q]) => id > 0 && q > 0);
  if (!wanted.length) throw bad("Your basket is empty.");

  const d = req.body?.delivery || {};
  const delivery = {
    name: str(d.name, 120), phone: str(d.phone, 40), address: str(d.address, 255),
    city: str(d.city, 120) || "London", postcode: str(d.postcode, 20), slot: str(d.slot, 80),
  };
  if (!delivery.name || !delivery.address || !delivery.postcode) throw bad("Please complete the required delivery details.");
  const method = METHODS.includes(req.body?.payment?.method) ? req.body.payment.method : "card";
  // NOTE: card numbers / CVV are never read, logged or stored by this server.

  const created = await withTransaction(async (c) => {
    const ids = wanted.map((w) => w[0]);
    const [rows] = await c.query(
      `SELECT p.id,p.name,p.unit,p.price,p.stock,c.title AS category
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.id IN (?) AND p.is_active = 1 AND c.is_active = 1 FOR UPDATE`, [ids]);
    const byId = new Map(rows.map((p) => [p.id, p]));
    const lines = [];
    for (const [id, qty] of wanted) {
      const p = byId.get(id);
      if (!p) throw bad("An item in your basket is no longer available. Please refresh the page and review your basket.");
      if (p.stock < qty) throw bad(p.stock > 0 ? `Only ${p.stock} of "${p.name}" left in stock. Please lower the quantity.` : `Sorry, "${p.name}" is out of stock right now.`);
      lines.push({ ...p, qty });
    }
    const subtotal = money(lines.reduce((s, l) => s + Number(l.price) * l.qty, 0));
    const fee = subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
    const total = money(subtotal + fee);

    let orderId = null, number = "";
    for (let attempt = 0; attempt < 6 && !orderId; attempt++) {
      number = "GG-" + (100000 + Math.floor(Math.random() * 900000));
      try {
        const [ins] = await c.query(
          `INSERT INTO orders (number,user_id,subtotal,fee,total,payment_method,delivery_name,delivery_phone,delivery_address,delivery_city,delivery_postcode,delivery_slot,idempotency_key)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [number, uid, subtotal, fee, total, method, delivery.name, delivery.phone, delivery.address, delivery.city, delivery.postcode, delivery.slot, idem]);
        orderId = ins.insertId;
      } catch (e) {
        if (e.code === "ER_DUP_ENTRY" && /uq_orders_idem/.test(e.message)) throw new HttpError(409, "This order was already submitted.");
        if (e.code !== "ER_DUP_ENTRY") throw e;
      }
    }
    if (!orderId) throw new HttpError(500, "Could not create the order number. Please try again.");

    await c.query("INSERT INTO order_items (order_id,product_id,name,unit,category,price,qty) VALUES ?",
      [lines.map((l) => [orderId, l.id, l.name, l.unit, l.category, l.price, l.qty])]);
    for (const l of lines) await c.query("UPDATE products SET stock = stock - ? WHERE id = ?", [l.qty, l.id]);
    await c.query("DELETE FROM cart_items WHERE user_id = ?", [uid]);
    return orderId;
  });

  const [order] = await ordersWithItems("id = ?", [created]);
  res.status(201).json({ order });
});

export default r;
