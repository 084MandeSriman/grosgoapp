import { storeSettings } from "../utils/store-settings.js";
import { Router } from "express";
import { enqueueOrderNotification } from "../utils/order-notifications.js";
import { pool, query, queryOne, withTransaction } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { bad, notFound, str, int, clamp, money, HttpError } from "../utils/http.js";
import { orderOut } from "../utils/serialize.js";
import { checkoutDiscounts } from "../utils/discounts.js";
import { validAnalyticsId } from "./analytics-events.js";
import { checkoutMethods } from "../utils/payment-settings.js";
import { createHmac } from "node:crypto";
import { config } from "../config.js";
import { calculateShipping, shippingItems } from "../utils/shipping-engine.js";
import { loadShipping, shippingAdapters, shippingCollections } from "../utils/shipping-store.js";
import { checkoutPhone, deliveryMiles, deliveryRate, shopPostcode, ukPostcodeRegion } from "../utils/uk-delivery.js";

const r = Router();

export async function ordersWithItems(where, params) {
  const orders = await query(`SELECT * FROM orders WHERE ${where} ORDER BY created_at DESC, id DESC`, params);
  if (!orders.length) return [];
  const ids = orders.map((order) => order.id);
  const [items, payments, shipping] = await Promise.all([
    query("SELECT * FROM order_items WHERE order_id IN (?) ORDER BY id", [ids]),
    query("SELECT * FROM order_payments WHERE order_id IN (?)", [ids]),
    query("SELECT * FROM order_shipping_selection WHERE order_id IN (?)", [ids]),
  ]);
  const by = {};
  items.forEach((i) => (by[i.order_id] ||= []).push(i));
  const paymentByOrder = new Map(payments.map((payment) => [payment.order_id, payment]));
  const selectionByOrder = new Map(shipping.map((row) => [row.order_id, row]));
  return orders.map((o) => orderOut(o, by[o.id] || [], paymentByOrder.get(o.id), selectionByOrder.get(o.id)));
}

r.get("/orders", requireAuth, async (req, res) => {
  res.json({ orders: await ordersWithItems("user_id = ?", [req.user.id]) });
});

r.get("/orders/:number", requireAuth, async (req, res) => {
  const [o] = await ordersWithItems("user_id = ? AND number = ?", [req.user.id, String(req.params.number)]);
  if (!o) throw notFound("We couldn't find that order.");
  res.json({ order: o });
});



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
  const { shipping } = await storeSettings(["shipping"]);
  return { total: money(subtotal + (subtotal >= shipping.freeFrom ? 0 : shipping.fee)),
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

async function deliveryContext(dbQuery, body) {
  const settings = await loadShipping(dbQuery);
  if (settings.config.enabled) {
    const delivery = body?.delivery;
    let region = str(delivery?.region, 45).toUpperCase();
    const needsRegion = settings.config.profiles.some(({ groups }) => groups.some(({ zones }) =>
      zones.some(({ destinations }) => destinations.some((destination) => destination.country === "GB" && destination.regions))));
    if (!region && delivery?.postcode && (!delivery.country || String(delivery.country).toUpperCase() === "GB") && needsRegion) {
      region = await ukPostcodeRegion(delivery.postcode);
    }
    return { settings, region };
  }
  const { general } = await storeSettings(["general"], dbQuery);
  const origin = shopPostcode(settings.config, general);
  const miles = await deliveryMiles(origin, body?.delivery?.postcode);
  return { settings, miles };
}

export async function checkoutTotal(dbQuery, uid, lines, code, { lock, manual, body, context } = {}) {
  const subtotal = money(lines.reduce((sum, line) => sum + Number(line.price) * line.qty, 0));
  if (manual) {
    const { shipping } = await storeSettings(["shipping"], dbQuery);
    const fee = subtotal >= shipping.freeFrom ? 0 : shipping.fee;
    return { subtotal, fee, total: money(subtotal + fee), discounts: [] };
  }
  let selection, deliveryOptions, shippingQuote;
  const { settings, miles, region } = context ?? await deliveryContext(dbQuery, body);
  if (!settings.config.enabled) {
    selection = deliveryRate(subtotal, miles);
    if (lock && (body?.shippingQuote || (body?.shippingMethod && body.shippingMethod !== selection.id))) {
      throw new HttpError(409, "Your delivery rate changed. Review your total and try again.");
    }
  }
  if (settings?.config.enabled) {
    const source = body?.delivery ?? {};
    const destination = {
      country: str(source.country, 2).toUpperCase() || "GB", region: region ?? "",
      postcode: str(source.postcode, 20), address: str(source.address, 255), city: str(source.city, 120),
      phone: str(source.phone, 40),
    };
    const items = shippingItems(await shippingCollections(lines, settings.config, dbQuery));
    const result = await calculateShipping(settings.config, { items, destination }, shippingAdapters(settings.config));
    const options = result.methods.filter(({ kind }) => kind === "digital" || kind === "pickup" || (destination.address && destination.postcode));
    selection = options.find(({ id }) => id === body?.shippingMethod);
    if (!lock && !selection) selection = options[0];
    if (!selection) throw new HttpError(lock ? 409 : 400, result.reasons[0] || "No delivery method is available for this basket and address.");
    shippingQuote = createHmac("sha256", config.jwtSecret).update(JSON.stringify([
      settings.version, destination, items.map(({ id, qty, price }) => [id, qty, price]), selection.id, selection.price, selection.allocation,
    ])).digest("hex");
    if (lock && body?.shippingQuote !== shippingQuote) throw new HttpError(409, "Your shipping quote changed. Review delivery and try again.");
    deliveryOptions = options.map(({ allocation, components, ...publicMethod }) => publicMethod);
  }
  const fee = selection.price / 100;
  return { ...(await checkoutDiscounts(dbQuery, uid, lines, fee, code, lock)), selection, deliveryOptions, shippingQuote };
}

r.post("/checkout/quote", requireAuth, async (req, res) => {
  const dbQuery = pool.query.bind(pool);
  const lines = await loadCheckoutLines(dbQuery, req.body?.items);
  const { selection, ...quote } = await checkoutTotal(dbQuery, req.user.id, lines, req.body?.discountCode, { body: req.body });
  const { payments } = await storeSettings(["payments"]);
  res.json({ ...quote, selectedShipping: selection?.id,
    automaticDelivery: quote.deliveryOptions ? undefined : selection,
    methods: checkoutMethods(payments), discounts: quote.discounts.map(({ title, code, amount }) => ({ title, code, amount })) });
});

export async function createOrder(c, uid, body, idem, { manual = false, stripe = false } = {}) {
  const d = body?.delivery || {};
  const delivery = {
    name: str(d.name, 120), phone: str(d.phone, 40), address: str(d.address, 255),
    city: str(d.city, 120) || "London", postcode: str(d.postcode, 20), slot: str(d.slot, 80),
  };
  if (!delivery.name) throw bad("Please enter your name.");
  const dbQuery = c.query.bind(c);
  const { general, payments } = await storeSettings(["general", "payments"], dbQuery);
  const selected = manual ? null : checkoutMethods(payments).find(({ id }) => id === body?.payment?.method);
  if (!manual && !selected) throw bad("This payment method is unavailable. Choose another method.");
  if ((selected?.kind === "stripe") !== stripe) throw bad("Start Stripe payments through Stripe Checkout.");
  const method = selected?.id ?? "manual";
  // Resolve postcodes before locking products, then price the locked basket on the server.
  const context = manual ? null : await deliveryContext(dbQuery, body);
  if (!manual && !context.settings.config.enabled) {
    delivery.phone = checkoutPhone(d.phone);
    delivery.postcode = delivery.postcode.toUpperCase();
  }
  const lines = await loadCheckoutLines(dbQuery, body?.items, true);
  const { subtotal, fee, total, discounts, selection } = await checkoutTotal(dbQuery, uid, lines, body?.discountCode, { lock: true, manual, body, context });
  if ((!selection || ["local", "shipping"].includes(selection.kind)) && (!delivery.address || !delivery.postcode)) {
    throw bad("Please complete the required delivery details.");
  }
  if (!manual) delivery.slot = selection.name;
  if (!manual && body?.quotedTotal !== undefined && body.quotedTotal !== total) {
    throw new HttpError(409, "Your order total changed. Review the updated total and try again.");
  }

  let orderId = null, number = "";
  const { orderPrefix, orderSuffix } = general;
  for (let attempt = 0; attempt < 6 && !orderId; attempt++) {
    number = `${orderPrefix}${100000 + Math.floor(Math.random() * 900000)}${orderSuffix}`;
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
  if (selected?.kind === "manual") {
    const { name, instructions } = payments.manualMethods.find(({ id }) => id === method);
    await c.query("INSERT INTO order_payments (order_id,method_name,instructions) VALUES (?,?,?)", [orderId, name, instructions]);
  }
  if (selection) {
    const { allocation, components, ...summary } = selection;
    await c.query("INSERT INTO order_shipping_selection (order_id,selection,pickup_status) VALUES (?,?,?)", [
      orderId, JSON.stringify({ ...summary, country: str(d.country, 2).toUpperCase() || "GB",
        region: context?.region ?? str(d.region, 45).toUpperCase(), instructions: str(d.instructions, 500) }),
      selection.kind === "pickup" ? (selection.transfer ? "transfer_required" : "placed") : null,
    ]);
    for (const line of lines) {
      if (allocation?.[line.id]) line.shopQty = allocation[line.id].shop ?? 0;
    }
  }
  if (discounts.length) {
    await c.query("INSERT INTO discount_redemptions (discount_id,order_id,user_id,amount) VALUES ?",
      [discounts.map(({ id, amount }) => [id, orderId, uid, amount])]);
  }

  await c.query("INSERT INTO order_items (order_id,product_id,name,unit,category,price,qty,shop_qty) VALUES ?",
    [lines.map((l) => [orderId, l.id, l.name, l.unit, l.category, l.price, l.qty, l.shopQty])]);
  for (const l of lines) {
    await c.query("UPDATE products SET stock = stock - ?, shop_stock = shop_stock - ? WHERE id = ?", [l.qty, l.shopQty, l.id]);
  }
  if (!stripe) await enqueueOrderNotification(c, orderId, "confirmed");
  return orderId;
}

r.post("/orders", requireAuth, async (req, res) => {
  const uid = req.user.id;
  const idem = str(req.get("idempotency-key"), 80) || null;

  // a retried request (double click, bad network) returns the order that was already placed
  if (idem) {
    const [existing] = await ordersWithItems("user_id = ? AND idempotency_key = ?", [uid, idem]);
    if (existing?.method === "stripe") throw new HttpError(409, "Resume the existing Stripe checkout before placing another order.");
    if (existing) return res.json({ order: existing });
  }

  const created = await withTransaction(async (c) => {
    const id = await createOrder(c, uid, req.body, idem);
    const session = req.get("x-analytics-session");
    if (validAnalyticsId(session) && (await storeSettings(["privacy"], c.query.bind(c))).privacy.analytics) {
      await c.query(`INSERT INTO analytics_order_sessions (order_id,session_id)
        SELECT ?,id FROM analytics_sessions WHERE id=? AND last_seen >= UTC_TIMESTAMP() - INTERVAL 30 MINUTE`, [id, session]);
    }
    await c.query("DELETE FROM cart_items WHERE user_id = ?", [uid]);
    return id;
  }).catch(async (error) => {
    if (idem && error instanceof HttpError) {
      const [existing] = await ordersWithItems("user_id = ? AND idempotency_key = ?", [uid, idem]);
      if (existing?.method === "stripe") throw new HttpError(409, "Resume the existing Stripe checkout before placing another order.");
      if (existing) return existing.id;
    }
    throw error;
  });

  const [order] = await ordersWithItems("id = ?", [created]);
  res.status(201).json({ order });
});

export default r;
