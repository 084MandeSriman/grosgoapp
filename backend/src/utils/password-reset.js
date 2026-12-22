import { createHash, randomBytes } from "node:crypto";
import { config } from "../config.js";
import { storeSettings } from "./store-settings.js";
import { brevoSettings, sendBrevoEmail } from "./brevo.js";

export const newResetToken = () => randomBytes(32).toString("base64url");
export const hashResetToken = (token) => createHash("sha256").update(token).digest();
export const resetEmailConfigured = () => brevoSettings().emailReady || Boolean(config.passwordReset.apiKey && config.passwordReset.from);

export async function sendResetEmail(email, token) {
  const { storefrontUrl } = config.passwordReset;
  const link = new URL("/reset-password", storefrontUrl);
  link.hash = new URLSearchParams({ token }).toString();
  const subject = "Reset your GrosGo password";
  const text = `Choose a new GrosGo password using this link:\n${link.href}\n\nThe link expires in 30 minutes. If you didn't request this, you can ignore this email.`;
  return sendAccountEmail(email, subject, text);
}

export async function sendAccountEmail(email, subject, text, { preferApi = false } = {}) {
  const { apiKey, from } = config.passwordReset;
  const brevo = brevoSettings();
  if (brevo.emailReady) return sendBrevoEmail({ to: email, subject, text }, { ...brevo, preferApi });
  const { general } = await storeSettings(["general"]);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      reply_to: general.supportEmail,
      to: [email],
      subject, text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Account email provider returned HTTP ${response.status}.`);
}
