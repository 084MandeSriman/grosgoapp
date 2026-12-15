import { useEffect, useState } from "react";
import { api } from "../api.js";

export default function useOrderQuote(cart) {
  const [code, setCode] = useState("");
  const [request, setRequest] = useState({ code: "" });
  const [result, setResult] = useState(null);
  const hasItems = Object.values(cart).some((quantity) => quantity > 0);
  useEffect(() => {
    if (!hasItems) return;
    let active = true;
    api("/checkout/quote", { method: "POST", body: { items: cart, discountCode: request.code } })
      .then((quote) => { if (active) setResult({ request, cart, quote }); })
      .catch((error) => { if (active) setResult({ request, cart, error: error.message }); });
    return () => { active = false; };
  }, [request, cart, hasItems]);
  const current = result?.request === request && result.cart === cart ? result : null;
  return {
    code, setCode, appliedCode: request.code,
    pending: hasItems && !current, quote: current?.quote, error: current?.error,
    apply: () => setRequest({ code: code.trim().toUpperCase() }),
    remove: () => { setCode(""); setRequest({ code: "" }); },
    retry: () => setRequest((previous) => ({ ...previous })),
  };
}
