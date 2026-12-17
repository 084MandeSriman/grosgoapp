import { query, queryOne, withTransaction } from "../db.js";
import { config } from "../config.js";
import { brevoSettings, sendBrevoEmail, sendBrevoSms } from "./brevo.js";
import { emailOk, parseJson } from "./http.js";

const events = {
  confirmed: "Order confirmed", preparing: "Order being prepared", dispatched: "Order out for delivery",
  delivered: "Order delivered", pickup_ready: "Order ready for pickup", picked_up: "Order collected", cancelled: "Order cancelled",
};
export const statusNotification = { preparing: "preparing", out_for_delivery: "dispatched", delivered: "delivered", cancelled: "cancelled" };
const on = (value) => /^(true|1)$/i.test(value ?? "");
export function orderNotificationSwitches(env = process.env) {
  return { email: on(env.BREVO_ORDER_EMAIL_ENABLED), sms: on(env.BREVO_ORDER_SMS_ENABLED) };
}

export async function enqueueOrderNotification(connection, orderId, event) {
  if (!Object.hasOwn(events, event)) return;
  const channels = Object.entries(orderNotificationSwitches()).filter(([, enabled]) => enabled).map(([channel]) => channel);
  if (!channels.length) return;
  const [[order]] = await connection.query(`SELECT o.payment_method,s.state AS stripe_state
    FROM orders o LEFT JOIN stripe_checkouts s ON s.order_id=o.id WHERE o.id=?`, [orderId]);
  if (!order || (order.payment_method === "stripe" && order.stripe_state !== "paid")) return;
  await connection.query(`INSERT INTO order_notification_outbox (order_id,event_name,channel) VALUES ?
    ON DUPLICATE KEY UPDATE id=id`, [channels.map((channel) => [orderId, event, channel])]);
}

export function smsNumber(value) {
  const number = String(value ?? "").replace(/[ ().-]/g, "").replace(/^00/, "+").replace(/^07(?=\d{9}$)/, "+447");
  return /^\+[1-9]\d{7,14}$/.test(number) ? number : "";
}

export function notificationContent(order, event, origin) {
  const shipping = parseJson(order.selection, {}) ?? {};
  const title = events[event];
  const tracking = new URL("/tracking", origin);
  tracking.searchParams.set("order", order.number);
  const summary = (event === "confirmed") ? [
    `Order total: £${Number(order.total).toFixed(2)}`, shipping.name || order.delivery_slot,
    shipping.kind === "pickup" ? shipping.address : "",
  ] : event === "pickup_ready" ? [shipping.location, shipping.address, shipping.details] : [];
  return {
    subject: `GrosGo: ${title} · ${order.number}`,
    text: [`Hello ${order.delivery_name || "there"},`, `${title}: ${order.number}`, ...summary, `View order: ${tracking.href}`].filter(Boolean).join("\n\n"),
    sms: `GrosGo: ${title.toLowerCase()} for ${order.number}. ${tracking.href}`,
  };
}

async function finish(job, state, error = null, provider = null) {
  await query(`UPDATE order_notification_outbox SET state=?,last_error=?,provider_id=?,
    next_attempt_at=DATE_ADD(UTC_TIMESTAMP(), INTERVAL 2 MINUTE) WHERE id=? AND state='sending'`, [state, error, provider, job.id]);
}

export async function processOrderNotifications() {
  const switches = orderNotificationSwitches();
  const brevo = brevoSettings();
  const channels = [switches.email && brevo.emailReady && "email", switches.sms && brevo.smsReady && "sms"].filter(Boolean);
  if (!channels.length) return;
  const origin = new URL(process.env.BREVO_NOTIFICATION_STOREFRONT_URL || config.clientUrls[0]).origin;
  await query(`UPDATE order_notification_outbox SET state='failed',last_error='Delivery outcome unknown'
    WHERE state='sending' AND updated_at < UTC_TIMESTAMP() - INTERVAL 5 MINUTE`);
  for (let count = 0; count < 10; count++) {
    const job = await withTransaction(async (connection) => {
      const [[row]] = await connection.query(`SELECT id,order_id,event_name,channel,attempts FROM order_notification_outbox
        WHERE state='queued' AND channel IN (?) AND next_attempt_at<=UTC_TIMESTAMP() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`, [channels]);
      if (row) await connection.query("UPDATE order_notification_outbox SET state='sending',attempts=attempts+1 WHERE id=?", [row.id]);
      return row;
    });
    if (!job) break;
    const order = await queryOne(`SELECT o.number,o.delivery_name,o.delivery_phone,o.delivery_slot,o.total,o.status,u.email,s.selection
      FROM orders o JOIN users u ON u.id=o.user_id LEFT JOIN order_shipping_selection s ON s.order_id=o.id WHERE o.id=?`, [job.order_id]);
    const to = job.channel === "email" ? order?.email : smsNumber(order?.delivery_phone);
    if (!order || (order.status === "cancelled" && job.event_name !== "cancelled") || !to || (job.channel === "email" && !emailOk(to))) {
      await finish(job, "skipped", "No eligible recipient or order");
      continue;
    }
    const content = notificationContent(order, job.event_name, origin);
    let accepted;
    try {
      accepted = job.channel === "email" ? await sendBrevoEmail({ to, subject: content.subject, text: content.text }, brevo)
        : await sendBrevoSms({ to, content: content.sms }, brevo);
    } catch (error) {
      const retry = [429, 421, 450, 451, 452].includes(error.status) && job.attempts < 3;
      await finish(job, retry ? "queued" : "failed", retry ? "Provider throttled delivery" : "Provider delivery failed or unconfirmed");
      continue;
    }
    await finish(job, "accepted", null, accepted?.messageId == null ? null : String(accepted.messageId).slice(0, 255));
  }
}

export function startOrderNotifications() {
  if (!Object.values(orderNotificationSwitches()).some(Boolean)) return;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try { await processOrderNotifications(); }
    catch { console.error("Brevo order notification worker could not finish its batch."); }
    finally { busy = false; }
  };
  tick();
  setInterval(tick, 15000).unref();
}
