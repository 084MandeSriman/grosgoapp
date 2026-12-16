import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import app from "../src/app.js";
import { stripeClient, stripeSessionParams, stripeSessionState, stripeSetup } from "../src/utils/stripe.js";

const env = {
  STRIPE_SECRET_KEY: "sk_test_grosgo_fixture",
  STRIPE_WEBHOOK_SECRET: "whsec_grosgo_fixture",
  STRIPE_STOREFRONT_URL: "http://localhost:5173",
};

test("only test keys and valid storefront origins enable Stripe", () => {
  assert.equal(stripeSetup(env).ready, true);
  assert.equal(stripeSetup({ ...env, STRIPE_SECRET_KEY: "sk_live_unused" }).ready, false);
  assert.equal(stripeSetup({ ...env, STRIPE_WEBHOOK_SECRET: "" }).ready, false);
  assert.equal(stripeSetup({ ...env, STRIPE_STOREFRONT_URL: "http://example.invalid" }).ready, false);
});

test("creates hosted GBP Checkout params from the stored order", () => {
  const params = stripeSessionParams({ id: 42, number: "GG#123456-UK", total: "19.99" }, env.STRIPE_STOREFRONT_URL, 0);
  assert.equal(params.line_items[0].price_data.unit_amount, 1999);
  assert.deepEqual(params.allowed_payment_method_types, ["card"]);
  assert.equal(Object.hasOwn(params, "payment_method_types"), false);
  assert.equal(new URL(params.success_url).searchParams.get("order"), "GG#123456-UK");
  assert.equal(new URL(params.cancel_url).searchParams.get("cancel"), "1");
  assert.equal(params.expires_at, 2100);
  assert.throws(() => stripeSessionParams({ total: 0 }, env.STRIPE_STOREFRONT_URL), { status: 400 });
});

test("accepts only matching test payments with the expected amount and currency", () => {
  const order = { order_id: 42, session_id: "cs_test_test", total: "19.99" };
  const session = { id: order.session_id, metadata: { grosgo_order_id: "42" }, livemode: false, amount_total: 1999,
    currency: "gbp", status: "complete", payment_status: "paid" };
  assert.equal(stripeSessionState(session, order), "paid");
  assert.equal(stripeSessionState({ ...session, status: "expired", payment_status: "unpaid" }, order), "expired");
  assert.equal(stripeSessionState({ ...session, status: "open", payment_status: "unpaid" }, order), "pending");
  assert.throws(() => stripeSessionState({ ...session, livemode: true }, order), { status: 409 });
  assert.throws(() => stripeSessionState({ ...session, amount_total: 1998 }, order), { status: 409 });
  assert.throws(() => stripeSessionState({ ...session, currency: "usd" }, order), { status: 409 });
});

test("webhook verifies the raw body and rejects a modified signature payload", async () => {
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const payload = JSON.stringify({ id: "evt_test", type: "checkout.session.completed", livemode: true, data: {} });
    const signature = stripeClient().webhooks.generateTestHeaderString({ payload, secret: env.STRIPE_WEBHOOK_SECRET });
    const url = `http://127.0.0.1:${server.address().port}/api/stripe/webhook`;
    const post = (body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "Stripe-Signature": signature }, body });
    assert.equal((await post(payload)).status, 200);
    assert.equal((await post(payload + " ")).status, 400);
  } finally {
    server.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
