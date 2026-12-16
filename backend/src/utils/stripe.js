import Stripe from "stripe";
import { config } from "../config.js";
import { HttpError } from "./http.js";

export function stripeSetup(env = process.env) {
  const key = env.STRIPE_SECRET_KEY?.trim() || "";
  const webhook = env.STRIPE_WEBHOOK_SECRET?.trim() || "";
  let origin;
  try {
    const url = new URL(env.STRIPE_STOREFRONT_URL || config.clientUrls[0]);
    if (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) origin = url.origin;
  } catch { /* Invalid deployment configuration */ }
  return {
    key, webhook, origin,
    ready: /^(sk|rk)_test_\S+$/.test(key) && /^whsec_\S+$/.test(webhook) && Boolean(origin),
  };
}

export function stripeClient(setup = stripeSetup()) {
  if (!setup.ready) throw new HttpError(503, "Stripe test checkout is not configured.");
  return new Stripe(setup.key, { timeout: 8000, maxNetworkRetries: 0 });
}

export function stripeSessionParams(order, origin, now = Date.now()) {
  const amount = Math.round(Number(order.total) * 100);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new HttpError(400, "Choose another payment method for a zero-total order.");
  const returnUrl = new URL("/stripe-return", origin);
  returnUrl.searchParams.set("order", order.number);
  const cancelUrl = new URL(returnUrl);
  cancelUrl.searchParams.set("cancel", "1");
  return {
    mode: "payment", allowed_payment_method_types: ["card"], expires_at: Math.floor(now / 1000) + 35 * 60,
    success_url: returnUrl.href, cancel_url: cancelUrl.href,
    client_reference_id: String(order.id), metadata: { grosgo_order_id: String(order.id) },
    line_items: [{ quantity: 1, price_data: {
      currency: "gbp", unit_amount: amount, product_data: { name: `GrosGo order ${order.number}` },
    } }],
  };
}

export function stripeSessionState(session, order) {
  if (session.livemode !== false || session.id !== order.session_id || session.metadata?.grosgo_order_id !== String(order.order_id)
      || session.currency !== "gbp" || session.amount_total !== Math.round(Number(order.total) * 100)) {
    throw new HttpError(409, "Stripe session does not match the GrosGo order.");
  }
  if (session.status === "complete" && session.payment_status === "paid") return "paid";
  return session.status === "expired" && session.payment_status === "unpaid" ? "expired" : "pending";
}
