import nodemailer from "nodemailer";
import { emailOk } from "./http.js";
import { storeSettings } from "./store-settings.js";

export function brevoSettings(env = process.env) {
  const read = (key) => (env[key] || "").trim();
  const sender = { email: read("BREVO_FROM_EMAIL"), name: read("BREVO_FROM_NAME") || "GrosGo" };
  const apiKey = read("BREVO_API_KEY");
  const smsSender = read("BREVO_SMS_SENDER");
  const port = Number(read("BREVO_SMTP_PORT") || "587");
  const host = read("BREVO_SMTP_HOST") || "smtp-relay.brevo.com";
  const user = read("BREVO_SMTP_USER");
  const pass = read("BREVO_SMTP_KEY");
  const smtp = host === "smtp-relay.brevo.com" && [465, 587, 2525].includes(port) &&
    /^[^\s\\]+$/.test(user) && /^xsmtpsib-[^\s\\]+$/.test(pass)
    ? { host, port, secure: port === 465, requireTLS: port !== 465, auth: { user, pass } } : null;
  const rest = /^xkeysib-[^\s\\]+$/.test(apiKey);
  return { sender, smtp, apiKey, apiReady: rest, smsSender, emailReady: emailOk(sender.email) && Boolean(smtp || rest),
    smsReady: rest && /^(?:[a-z0-9]{1,11}|\+?[0-9]{1,15})$/i.test(smsSender) };
}

async function brevoRequest(path, apiKey, body) {
  const response = await fetch("https://api.brevo.com/v3/" + path, {
    method: "POST", headers: { "api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
  }).catch(() => { throw new Error("Brevo API request failed."); });
  if (!response.ok) throw Object.assign(new Error(`Brevo API returned HTTP ${response.status}.`), { status: response.status });
  return response.json();
}

export async function sendBrevoEmail({ to, subject, text }, settings = brevoSettings()) {
  if (!settings.emailReady || !emailOk(to)) throw new Error("Brevo email or recipient is unavailable.");
  const { general } = await storeSettings(["general"]);
  const replyTo = general.supportEmail;
  if (!settings.smtp || (settings.preferApi && settings.apiReady)) return brevoRequest("smtp/email", settings.apiKey, {
    sender: settings.sender, replyTo: { email: replyTo }, to: [{ email: to }], subject, textContent: text,
  });
  const transport = nodemailer.createTransport({
    ...settings.smtp, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  try {
    const result = await transport.sendMail({ from: { name: settings.sender.name, address: settings.sender.email }, replyTo, to, subject, text });
    return { messageId: result.messageId };
  } catch (error) {
    const status = Number.isInteger(error.responseCode) ? ` (SMTP ${error.responseCode})` : "";
    throw Object.assign(new Error("Brevo SMTP delivery failed" + status + "."), { status: error.responseCode });
  } finally { transport.close(); }
}

export async function sendBrevoSms({ to, content }, settings = brevoSettings()) {
  if (!settings.smsReady) throw new Error("Brevo SMS is not configured.");
  if (typeof to !== "string" || !/^\+[1-9]\d{7,14}$/.test(to) || typeof content !== "string" || !content.trim()) {
    throw new Error("A valid international recipient and message are required.");
  }
  return brevoRequest("transactionalSMS/send", settings.apiKey, {
    sender: settings.smsSender, recipient: to, content, type: "transactional",
  });
}
