import { useEffect, useState } from "react";
import { api } from "../api.js";

export default function useOrderQuote(cart, delivery, shippingMethod) {
  const [code, setCode] = useState("");
  const [request, setRequest] = useState({ code: "" });
  const [result, setResult] = useState(null);
  const hasItems = Object.values(cart).some((quantity) => quantity > 0);
  useEffect(() => {
    if (!hasItems) return;
    let active = true;
    api("/checkout/quote", { method: "POST", body: { items: cart, discountCode: request.code, delivery, shippingMethod } })
      .then((quote) => { if (active) setResult({ request, cart, quote, delivery, shippingMethod }); })
      .catch((error) => { if (active) setResult({ request, cart, error: error.message, delivery, shippingMethod }); });
    return () => { active = false; };
  }, [request, cart, hasItems, delivery, shippingMethod]);
  const current = result?.request === request && result.cart === cart && result.delivery === delivery
    && result.shippingMethod === shippingMethod ? result : null;
  return {
    code, setCode, appliedCode: request.code,
    pending: hasItems && !current, quote: current?.quote, previousQuote: result?.quote, error: current?.error,
    apply: () => setRequest({ code: code.trim().toUpperCase() }),
    remove: () => { setCode(""); setRequest({ code: "" }); },
    retry: () => setRequest((previous) => ({ ...previous })),
  };
}
