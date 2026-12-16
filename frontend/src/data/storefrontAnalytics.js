import { api } from "../api.js";
import { storefrontSettings } from "./storeSettings.js";

const KEY = "grosgo-analytics-session";
const local = /^(localhost|127(?:\.\d+){3}|\[?::1\]?|0\.0\.0\.0|.+\.localhost)$/i;
let handle;
let queue = Promise.resolve();

function enabled() {
  return storefrontSettings.privacy.analytics && !local.test(location.hostname)
    && navigator.doNotTrack !== "1" && navigator.globalPrivacyControl !== true;
}

export function analyticsSession() {
  if (!enabled()) return null;
  if (handle === undefined) {
    try { handle = sessionStorage.getItem(KEY); } catch { handle = null; }
  }
  return handle;
}

export function trackStorefront(event, path = location.pathname) {
  if (!enabled()) return;
  let referrer = "";
  try { referrer = new URL(document.referrer).hostname; } catch { /* direct visit */ }
  const medium = new URLSearchParams(location.search).get("utm_medium")?.toLowerCase();
  const device = matchMedia("(max-width: 600px)").matches ? "Mobile"
    : matchMedia("(max-width: 1024px) and (pointer: coarse)").matches ? "Tablet" : "Desktop";
  queue = queue.then(async () => {
    const { id } = await api("/analytics/events", { auth: false, method: "POST", body: { id: analyticsSession(), event, path, device, referrer, medium } });
    if (id) {
      handle = id;
      try { sessionStorage.setItem(KEY, id); } catch { /* use the page's in-memory handle */ }
    }
  }).catch(() => {});
}
