/* GrosGo API client - talks to the Express + MySQL backend.
   In development Vite proxies /api and /uploads to http://localhost:5000 (see vite.config.js).
   For a separately hosted API set VITE_API_URL=https://your-api.example.com/api in .env.production */

const BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const KEY = "grosgo-token";
export const ADMIN_TOKEN_KEY = "grosgo-admin-token";
export const ADMIN_UNAUTH_EVENT = "grosgo-admin-unauth";

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const readToken = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const writeToken = (key, token) => {
  try { token ? localStorage.setItem(key, token) : localStorage.removeItem(key); } catch {}
};
export const getToken = () => readToken(KEY);
export const setToken = (token) => writeToken(KEY, token);
export const getAdminToken = () => readToken(ADMIN_TOKEN_KEY);
export const setAdminToken = (token) => writeToken(ADMIN_TOKEN_KEY, token);

/* uploaded images come back as "/uploads/xyz.jpg"; point them at the API server when it is on another origin */
const ORIGIN = (import.meta.env.VITE_ASSET_URL || (/^https?:\/\//.test(BASE) ? BASE.replace(/\/api$/, "") : "")).replace(/\/$/, "");
export const assetUrl = (u) => (u && u.startsWith("/uploads/") ? ORIGIN + u : u || "");

async function send(path, { method = "GET", body, headers, form, auth = true, admin = path.startsWith("/admin/") } = {}) {
  const readSession = admin ? getAdminToken : getToken;
  const token = auth ? readSession() : null;
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { ...(form ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: "Bearer " + token } : {}), ...headers },
      body: form ? form : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach GrosGo right now. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (token && token === readSession() && !path.startsWith("/auth/") &&
        (res.status === 401 || (admin && res.status === 403))) {
      window.dispatchEvent(new Event(admin ? ADMIN_UNAUTH_EVENT : "grosgo-unauth"));
    }
    const fallback = res.status >= 500 ? "Can't reach the GrosGo server right now. Please try again in a moment." : "Something went wrong. Please try again.";
    throw new ApiError(res.status, data.error || fallback);
  }
  return data;
}

export const api = (path, opts) => send(path, opts);
export const adminApi = (path, opts) => send(path, { ...opts, admin: true });
export const uploadImage = (file) => { const form = new FormData(); form.append("image", file); return send("/admin/upload", { method: "POST", form }); };

/* the screens were built around this order shape: {number,total,subtotal,fee,items:{id:qty},delivery,method} */
export const legacyOrder = (o) => ({
  ...o,
  items: Object.fromEntries(o.items.map((i) => [i.id, i.qty]))
});
