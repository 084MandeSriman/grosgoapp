import { useEffect, useState } from "react";
import { api } from "../api.js";

const KEY = "grosgo-checkout-key";

export function clearCheckoutAttempt() {
  sessionStorage.removeItem(KEY);
}

export default function useCheckoutAttempt(cart) {
  const [key] = useState(() => sessionStorage.getItem(KEY) ||
    (globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random()));

  useEffect(() => {
    if (!Object.values(cart).some((quantity) => quantity > 0)) return;
    sessionStorage.setItem(KEY, key);
    const record = () => api(`/checkout-attempts/${encodeURIComponent(key)}`, {
      method: "PUT",
      body: { items: cart },
    }).catch(() => {});
    record();
    const timer = setInterval(record, 15 * 60 * 1000);
    return () => clearInterval(timer);
  }, [cart, key]);

  return key;
}
