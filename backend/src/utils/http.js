export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const bad = (msg) => new HttpError(400, msg);
export const notFound = (msg = "Not found.") => new HttpError(404, msg);

export const str = (v, max = 255) => String(v ?? "").trim().slice(0, max);
export const emailOk = (e) => /^\S+@\S+\.\S+$/.test(e) && e.length <= 190;
export const parseJson = (v, fallback) => {
  if (v === null || v === undefined) return fallback;
  if (typeof v === "object") return v;
  try { return JSON.parse(v); } catch { return fallback; }
};
export const int = (v, d = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const money = (n) => Math.round(Number(n) * 100) / 100;
export const slugify = (s) =>
  String(s).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "item";
export const isHexColor = (v) => /^#[0-9a-fA-F]{3,8}$/.test(String(v || ""));
