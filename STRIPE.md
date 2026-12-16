# Stripe test payments

Use a Stripe sandbox or test account and a GrosGo development or staging database. Stripe moves no real funds in this mode, but GrosGo still creates orders, reserves stock and evaluates discounts.

Run `npm run stripe:migrate` from `backend`. Set the following in the backend environment or the untracked backend environment file, then restart the backend:

| Setting | Value |
| --- | --- |
| `STRIPE_SECRET_KEY` | The sandbox secret key beginning with `sk_test_`. A restricted test key can also be used if it permits creating, reading and expiring Checkout Sessions. |
| `STRIPE_WEBHOOK_SECRET` | The signing secret beginning with `whsec_` for the endpoint that delivers webhook events to this backend. |
| `STRIPE_STOREFRONT_URL` | The frontend origin Stripe should return customers to, such as `http://localhost:5173` for local development. Defaults to the first configured client origin. |

No publishable key is required because customers enter card details on Stripe's hosted page. Keep the secret key and webhook secret out of chat, source code and frontend environment variables. See [Stripe API keys](https://docs.stripe.com/keys).

## Webhook delivery

For local development, run:

```sh
stripe login
stripe listen --events checkout.session.completed,checkout.session.expired --forward-to http://localhost:5000/api/stripe/webhook
```

Use the signing secret printed by this listener for local testing. Leave the listener running while testing. On deployed staging, create a Stripe sandbox event destination at `https://YOUR_BACKEND/api/stripe/webhook` for the same events and use that destination's signing secret. See [Stripe Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment?ui=full-page).

Open **Admin → Settings → Payments**, enable **Stripe test checkout**, and save. Use a basket with a payable total. Select **Card via Stripe (test)** at checkout. Enter `4242 4242 4242 4242`, a future expiry date, and any three-digit CVC on the hosted page. See [Stripe test cards](https://docs.stripe.com/testing).

## How orders move through checkout

GrosGo checks stock, discounts and shipping server-side before creating the hosted session. A pending order reserves inventory. A matching, verified test payment confirms it. Cancelled or expired sessions release the reservation when GrosGo receives the expiry event or reconciles the session. Repeated webhook deliveries do not repeat these actions. Stripe test orders cannot be marked as manually paid. Cancelling a paid order in GrosGo does not initiate a Stripe refund.

Run `npm run stripe:test` from `backend` for configuration, amount and currency checks, and webhook signature tests. A real sandbox checkout requires your account configuration.
