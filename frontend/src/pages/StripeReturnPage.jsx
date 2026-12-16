import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, legacyOrder } from "../api.js";
import { clearCheckoutAttempt } from "../hooks/useCheckoutAttempt.js";

export default function StripeReturnPage({ onPaid }) {
  const [params] = useSearchParams();
  const order = params.get("order");
  const [cancel, setCancel] = useState(params.get("cancel") === "1");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const navigate = useNavigate();
  const paid = useRef(onPaid);
  paid.current = onPaid;
  useEffect(() => {
    if (!order) return;
    let active = true;
    setResult(null);
    api("/stripe/return", { method: "POST", body: { order, cancel } }).then((data) => {
      if (!active) return;
      if (data.state === "expired" || data.state === "paid") {
        if (sessionStorage.getItem("grosgo-stripe-order") === order) {
          sessionStorage.removeItem("grosgo-stripe-order");
          clearCheckoutAttempt();
        }
        if (data.state === "paid" && data.order) {
          sessionStorage.setItem("grosgo-order", JSON.stringify(legacyOrder(data.order)));
          if (!sessionStorage.getItem(`grosgo-stripe-confirmed-${order}`)) {
            sessionStorage.setItem(`grosgo-stripe-confirmed-${order}`, "1");
            paid.current(data.order.items);
          }
          navigate("/success", { replace: true });
          return;
        }
      }
      setResult(data);
    }).catch((failure) => { if (active) setResult({ error: failure.message }); });
    return () => { active = false; };
  }, [order, cancel, attempt, navigate]);

  return <main className="wrap page-content">
    <h1>Stripe test checkout</h1>
    {!order ? <p>No checkout reference found.</p> : !result ? <p role="status">Checking with Stripe…</p> : result.error ?
      <p role="alert">{result.error}</p> : result.state === "expired" ? <p>This checkout expired or was cancelled. Your payment was not taken.</p> :
        <p>This test payment is awaiting confirmation.</p>}
    <div className="center-action">
      {result?.state === "pending" && result.resumeUrl && <a className="button button-dark" href={result.resumeUrl} target="_top">Resume Stripe checkout</a>}
      {result?.state === "pending" && !cancel && <button className="button button-outline" onClick={() => setCancel(true)}>Cancel checkout</button>}
      {result && result.state !== "expired" && <button className="button button-outline" onClick={() => setAttempt((count) => count + 1)}>Check again</button>}
      {result?.state === "expired" && <Link className="button button-dark" to="/payment">Back to payment</Link>}
    </div>
  </main>;
}
