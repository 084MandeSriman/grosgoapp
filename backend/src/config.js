import dotenv from "dotenv";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "..");
dotenv.config({ path: [...new Set([path.join(ROOT, ".env"), path.resolve(".env")])] });

const env = process.env;
const isProd = env.NODE_ENV === "production";
const bool = (v, d = false) => (v === undefined || v === "" ? d : /^(1|true|yes|on)$/i.test(String(v)));

let jwtSecret = env.JWT_SECRET;
if (!jwtSecret || jwtSecret.startsWith("change-me")) {
  if (isProd) {
    console.error("\n✖ JWT_SECRET is not set. Add a long random string to backend/.env before running in production.\n");
    process.exit(1);
  }
  jwtSecret = crypto.randomBytes(32).toString("hex");
  console.warn("⚠ JWT_SECRET is not set - using a temporary one. Everyone will be signed out whenever the server restarts.");
}

export const config = {
  isProd,
  port: Number(env.PORT || 5000),
  clientUrls: String(env.CLIENT_URL || "http://localhost:5173").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean),
  jwtSecret,
  jwtExpiresIn: env.JWT_EXPIRES_IN || "7d",
  adminInviteUrl: env.ADMIN_INVITE_URL || "",
  passwordReset: {
    apiKey: env.RESEND_API_KEY || "",
    from: env.RESET_EMAIL_FROM || "",
    storefrontUrl: env.PASSWORD_RESET_URL || String(env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim(),
  },
  uploadDir: path.resolve(ROOT, env.UPLOAD_DIR || "./uploads"),
  db: {
    host: env.DB_HOST || "127.0.0.1",
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || "root",
    password: env.DB_PASSWORD || "",
    database: env.DB_NAME || "grosgo",
    ssl: bool(env.DB_SSL, false),
    caPath: env.DB_CA_PATH ? path.resolve(ROOT, env.DB_CA_PATH) : "",
    rejectUnauthorized: bool(env.DB_SSL_REJECT_UNAUTHORIZED, true),
  },
};
