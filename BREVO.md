# GrosGo Brevo notifications

Run `npm run brevo:migrate` in `backend` and restart the backend. The migration adds a MySQL outbox and does not send any messages.

Configure these values in the backend environment:

- Email sender: `BREVO_FROM_NAME`, `BREVO_FROM_EMAIL`. Verify the sender in Brevo.
- SMTP email: `BREVO_SMTP_HOST=smtp-relay.brevo.com`, `BREVO_SMTP_PORT=587`, `BREVO_SMTP_USER`, `BREVO_SMTP_KEY`. Enter each value on its own line without a trailing backslash.
- Transactional API: `BREVO_API_KEY` (raw key from Brevo). Used by SMS and by email when SMTP is not configured.
- SMS: `BREVO_SMS_SENDER`. Use the sender approved for your account and destinations.
- Order delivery: Set `BREVO_ORDER_EMAIL_ENABLED=true` and/or `BREVO_ORDER_SMS_ENABLED=true` when ready to send real notifications. Both are off by default. Set `BREVO_NOTIFICATION_STOREFRONT_URL` to the customer-facing frontend URL for tracking links. Without it, links use the first configured client origin.

Password resets use Brevo when a Brevo email transport is configured. An existing Resend configuration remains available when Brevo is absent.

Order events queue confirmation, preparation, dispatch, delivery, pickup-ready, collection and cancellation updates. Stripe orders, including test payments, only queue messages after payment is verified. The worker records provider acceptance separately from delivery. It retries explicit throttling responses, and leaves uncertain outcomes for review to avoid duplicate sends.

Open **Admin → Settings → Notifications** to check configuration and recent outbox statuses. Marketing campaigns, OTP delivery and WhatsApp are separate workflows.
