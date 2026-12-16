import { storeSettings } from "../utils/store-settings.js";
import { randomUUID } from "node:crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { query, queryOne } from "../db.js";
import { config } from "../config.js";
import { bad } from "../utils/http.js";

const r = Router();
const stages = { page: "", heartbeat: "", cart: ", added_to_cart=1", checkout: ", reached_checkout=1" };
const local = /^(localhost|127(?:\.\d+){3}|\[?::1\]?|0\.0\.0\.0|.+\.localhost)$/i;
export const validAnalyticsId = (value) => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

function storefrontOrigin(req) {
  const origin = req.get("origin");
  if (!origin) return false;
  try {
    const url = new URL(origin);
    if (local.test(url.hostname) || !["http:", "https:"].includes(url.protocol)) return false;
    return config.clientUrls.includes(url.origin) || url.host === req.get("host");
  } catch { return false; }
}

const routes = /^(?:\/|\/(?:all-products|collections|deals|combos|best-sellers|cart|checkout|payment|wishlist|profile)\/?|\/products\/\d+\/?|\/(?:collections|deals|combos)\/[a-z0-9-]{1,120}\/?)$/i;

function source(body, origin) {
  let host = "";
  try {
    const candidate = String(body?.referrer ?? "").toLowerCase();
    if (/^[a-z0-9.-]{1,120}$/.test(candidate) && candidate !== new URL(origin).hostname && !local.test(candidate)) host = candidate;
  } catch { /* direct visit */ }
  const medium = body?.medium;
  if (["cpc", "ppc", "paid", "paid-social"].includes(medium)) return [host, "Paid"];
  if (medium === "email") return [host, "Email"];
  if (/(^|\.)(facebook\.com|instagram\.com|tiktok\.com|pinterest\.com|youtube\.com|x\.com|reddit\.com|linkedin\.com|t\.co)$/.test(host)) return [host, "Social"];
  if (/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)) return [host, "Search"];
  return [host, host ? "Referral" : "Direct"];
}

r.post("/analytics/events", rateLimit({
  windowMs: 60_000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false,
}), async (req, res) => {
  if (!storefrontOrigin(req)) return res.status(204).end();
  const { privacy } = await storeSettings(["privacy"]);
  if (!privacy.analytics) return res.status(204).end();
  const { event, id, path, device } = req.body ?? {};
  if (!Object.hasOwn(stages, event)) throw bad("Unknown analytics event.");
  if (validAnalyticsId(id)) {
    const result = await query(`UPDATE analytics_sessions SET last_seen=UTC_TIMESTAMP()${stages[event]}
      WHERE id=? AND last_seen >= UTC_TIMESTAMP() - INTERVAL 30 MINUTE`, [id]);
    if (result.affectedRows) return res.json({ id });
    // A repeated event in the same second can produce no changed rows.
    if (await queryOne("SELECT id FROM analytics_sessions WHERE id=? AND last_seen >= UTC_TIMESTAMP() - INTERVAL 30 MINUTE", [id])) {
      return res.json({ id });
    }
  }
  if (event !== "page" && event !== "heartbeat") return res.status(204).end();
  const newId = randomUUID();
  const landing = typeof path === "string" && routes.test(path) ? path : "/other";
  const type = ["Mobile", "Tablet", "Desktop"].includes(device) ? device : "Desktop";
  const [referrer, channel] = source(req.body, req.get("origin"));
  await query("INSERT INTO analytics_sessions (id,landing_path,device,referrer,channel) VALUES (?,?,?,?,?)",
    [newId, landing, type, referrer, channel]);
  res.status(201).json({ id: newId });
});

export default r;
