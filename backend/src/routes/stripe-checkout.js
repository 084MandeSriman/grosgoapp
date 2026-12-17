import { Router } from "express";
import { queryOne, withTransaction } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { bad, HttpError, notFound, str } from "../utils/http.js";
import { stripeClient, stripeSessionParams, stripeSessionState, stripeSetup } from "../utils/stripe.js";
import { createOrder, ordersWithItems } from "./orders.js";
import { enqueueOrderNotification } from "../utils/order-notifications.js";

const r = Router();
const select = `SELECT s.order_id,s.session_id,s.state,o.number,o.total,o.user_id
  FROM stripe_checkouts s JOIN orders o ON o.id=s.order_id`;

async function callStripe(operation) {
  try { return await operation(); }
  catch (error) {
    if (error.type === "StripeInvalidRequestError" && /must set an account or business name/i.test(error.message)) {
      throw new HttpError(503, "Add a business name to the Stripe test account in Stripe Dashboard, then retry checkout.");
    }
    throw new HttpError(502, "Stripe test checkout is temporarily unavailable. Please try again.");
  }
}

async function reconcile(session) {
  return withTransaction(async (connection) => {
    const [[payment]] = await connection.query(`${select} WHERE s.session_id=? FOR UPDATE`, [session.id]);
    if (!payment) return null;
    const next = stripeSessionState(session, payment);
    if (payment.state !== "pending" || next === "pending") return payment.state;
    await connection.query("UPDATE stripe_checkouts SET state=? WHERE order_id=?", [next, payment.order_id]);
    if (next === "paid") {
      await connection.query("UPDATE order_payments SET received_at=UTC_TIMESTAMP() WHERE order_id=?", [payment.order_id]);
      await enqueueOrderNotification(connection, payment.order_id, "confirmed");
      await connection.query(`UPDATE cart_items c JOIN order_items i ON i.product_id=c.product_id AND i.order_id=?
        SET c.qty=GREATEST(0,c.qty-i.qty) WHERE c.user_id=?`, [payment.order_id, payment.user_id]);
      await connection.query("DELETE FROM cart_items WHERE user_id=? AND qty=0", [payment.user_id]);
    } else {
      await connection.query(`UPDATE products p JOIN order_items i ON i.product_id=p.id SET
        p.stock=p.stock+i.qty,p.shop_stock=p.shop_stock+i.shop_qty WHERE i.order_id=?`, [payment.order_id]);
      await connection.query("DELETE FROM discount_redemptions WHERE order_id=?", [payment.order_id]);
      await connection.query("UPDATE orders SET status='cancelled' WHERE id=?", [payment.order_id]);
    }
    return next;
  });
}

r.post("/stripe/start", requireAuth, async (req, res) => {
  const setup = stripeSetup();
  const stripe = stripeClient(setup);
  const idem = req.get("Idempotency-Key") || "";
  if (!/^[a-z0-9_.-]{1,80}$/i.test(idem)) throw bad("A checkout reference is required.");
  const uid = req.user.id;
  const payment = await withTransaction(async (connection) => {
    await connection.query("SELECT id FROM users WHERE id=? FOR UPDATE", [uid]);
    const [[existing]] = await connection.query(`SELECT o.id,o.number,o.payment_method,s.session_id
      FROM orders o LEFT JOIN stripe_checkouts s ON s.order_id=o.id WHERE o.user_id=? AND o.idempotency_key=?`, [uid, idem]);
    if (existing) {
      if (existing.payment_method !== "stripe" || !existing.session_id) throw new HttpError(409, "A different order already uses this checkout reference.");
      return existing;
    }
    const body = { ...req.body, payment: { method: "stripe" } };
    const id = await createOrder(connection, uid, body, idem, { stripe: true });
    const [[order]] = await connection.query("SELECT id,number,total FROM orders WHERE id=?", [id]);
    const params = stripeSessionParams(order, setup.origin);
    const session = await callStripe(() => stripe.checkout.sessions.create(params, { idempotencyKey: `grosgo-order-${id}` }));
    if (session.livemode !== false || !session.id || !session.url) throw new HttpError(502, "Stripe did not return a test checkout link.");
    await connection.query("INSERT INTO stripe_checkouts (order_id,session_id) VALUES (?,?)", [id, session.id]);
    await connection.query("INSERT INTO order_payments (order_id,method_name,instructions) VALUES (?,'Stripe test payment','')", [id]);
    return { ...order, session_id: session.id, url: session.url };
  });
  const url = payment.url || (await callStripe(() => stripe.checkout.sessions.retrieve(payment.session_id))).url;
  const returnUrl = new URL("/stripe-return", setup.origin);
  returnUrl.searchParams.set("order", payment.number);
  res.set("Cache-Control", "no-store").json({ url: url || returnUrl.href, order: payment.number });
});

r.post("/stripe/return", requireAuth, async (req, res) => {
  const number = str(req.body?.order, 20);
  const payment = await queryOne(`${select} WHERE o.user_id=? AND o.number=?`, [req.user.id, number]);
  if (!payment) throw notFound("Stripe checkout not found.");
  let state = payment.state;
  let resumeUrl;
  if (state === "pending") {
    const stripe = stripeClient();
    let session = await callStripe(() => stripe.checkout.sessions.retrieve(payment.session_id));
    if (req.body?.cancel === true && session.status === "open") {
      try { session = await stripe.checkout.sessions.expire(payment.session_id); }
      catch { session = await callStripe(() => stripe.checkout.sessions.retrieve(payment.session_id)); }
    }
    state = await reconcile(session);
    if (state === "pending" && session.status === "open") resumeUrl = session.url;
  }
  res.set("Cache-Control", "no-store");
  const [order] = state === "paid" ? await ordersWithItems("id = ? AND user_id = ?", [payment.order_id, req.user.id]) : [];
  res.json({ state, order, resumeUrl });
});

export async function stripeWebhook(req, res) {
  const setup = stripeSetup();
  const stripe = stripeClient(setup);
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, req.get("stripe-signature"), setup.webhook); }
  catch { throw bad("Invalid Stripe webhook signature."); }
  if (!event.livemode && ["checkout.session.completed", "checkout.session.expired"].includes(event.type)) {
    await reconcile(event.data.object);
  }
  res.json({ received: true });
}

export default r;
