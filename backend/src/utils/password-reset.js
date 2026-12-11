import { createHash, randomBytes } from "node:crypto";
import { config } from "../config.js";

export const newResetToken = () => randomBytes(32).toString("base64url");
export const hashResetToken = (token) => createHash("sha256").update(token).digest();

export async function sendResetEmail(email, token) {
  const { apiKey, from, storefrontUrl } = config.passwordReset;
  const link = new URL("/reset-password", storefrontUrl);
  link.hash = new URLSearchParams({ token }).toString();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Reset your GrosGo password",
      text: `Choose a new GrosGo password using this link:\n${link.href}\n\nThe link expires in 30 minutes. If you didn't request this, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Password reset email provider returned HTTP ${response.status}.`);
}
