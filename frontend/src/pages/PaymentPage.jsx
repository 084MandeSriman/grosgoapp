import { storefrontSettings } from "../data/storeSettings.js";
import { analyticsSession } from "../data/storefrontAnalytics.js";
import useOrderQuote from "../hooks/useOrderQuote.js";
import useCheckoutAttempt, { clearCheckoutAttempt } from "../hooks/useCheckoutAttempt.js";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Banknote, CreditCard, MapPin } from "lucide-react";
import CheckoutSteps from "../components/ui/CheckoutSteps.jsx";
import BackButton from "../components/ui/BackButton.jsx";
import { PRODUCTS } from "../data/products.js";
import { money } from "../utils/helpers.js";
import { api, legacyOrder } from "../api.js";

export default function PaymentPage({ cart, subtotal, clearCart }) {
  const navigate = useNavigate();
  const [method, setMethod] = useState(null);
  const [shippingMethod, setShippingMethod] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [delivery] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("grosgo-delivery") || "{}") || {}; }
    catch { return {}; }
  });
  const idemKey = useCheckoutAttempt(cart);
  const pricing = useOrderQuote(cart, delivery, shippingMethod);
  const methods = pricing.quote?.methods ?? storefrontSettings.payments?.methods ?? [];
  const deliveryOptions = pricing.quote?.deliveryOptions ?? (pricing.pending ? pricing.previousQuote?.deliveryOptions : null);
  const selected = methods.find(({ id }) => id === method) ?? methods[0];
  const fee = pricing.quote?.fee;
  const total = pricing.quote?.total;
  const entries = Object.entries(cart).map(([id, q]) => ({ p: PRODUCTS.find((product) => product.id === Number(id)), q })).filter(({ p }) => p);



  async function place() {
    if (!selected || !pricing.quote || processing) return;
    setError("");
    setProcessing(true);
    try {
      const session = analyticsSession();
      const stripe = selected.kind === "stripe";
      const data = await api(stripe ? "/stripe/start" : "/orders", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey, ...(session && { "X-Analytics-Session": session }) },
        body: { items: cart, delivery, payment: { method: selected.id },
          discountCode: pricing.appliedCode, quotedTotal: pricing.quote.total,
          shippingMethod: pricing.quote.selectedShipping, shippingQuote: pricing.quote.shippingQuote },
      });
      if (stripe) {
        sessionStorage.setItem("grosgo-stripe-order", data.order);
        (window.top ?? window).location.assign(data.url);
        return;
      }
      sessionStorage.setItem("grosgo-order", JSON.stringify(legacyOrder(data.order)));
      clearCheckoutAttempt();
      clearCart();
      navigate("/success");
    } catch (failure) {
      setError(failure.message);
      setProcessing(false);
      if ([400, 409].includes(failure.status)) pricing.retry();
    }
  }

  return <div className="wrap page-content">
    <BackButton to="/checkout" label="Back to delivery" />
    <div className="page-intro compact-intro"><h1>Payment</h1></div>
    <CheckoutSteps current={2} />
    <div className="payment-layout">
      <section className="form-panel payment-panel">
        {sessionStorage.getItem("grosgo-stripe-order") && <Link className="text-link"
          to={`/stripe-return?order=${encodeURIComponent(sessionStorage.getItem("grosgo-stripe-order"))}`}>Resume Stripe test checkout</Link>}
        {pricing.quote?.automaticDelivery && <div className="co-rate">
          <MapPin size={20} /><div><strong>{pricing.quote.automaticDelivery.name}</strong>
          <p>{pricing.quote.automaticDelivery.details}</p></div><b>{fee === 0 ? "FREE" : money(fee)}</b>
        </div>}
        {deliveryOptions && <fieldset className="method-fields">
          <legend>Delivery options</legend>
          {deliveryOptions.map((option) => <label key={option.id}>
            <span><input type="radio" name="shipping-option" checked={(pricing.quote?.selectedShipping ?? shippingMethod) === option.id}
              disabled={processing} onChange={() => setShippingMethod(option.id)} /> {option.name} · {money(option.price / 100)}</span>
            {option.estimate && <small>Estimated {option.estimate.earliest} to {option.estimate.latest}</small>}
            {option.details && <small>{option.details}</small>}
          </label>)}
        </fieldset>}
        <div className="panel-heading"><span>03</span><div><h2>Choose payment method</h2></div></div>
        <div className="payment-methods">
          {methods.map((option) => {
            const Icon = option.kind === "manual" ? Banknote : CreditCard;
            return <button type="button" key={option.id} disabled={processing} aria-pressed={selected?.id === option.id}
              onClick={() => setMethod(option.id)} className={selected?.id === option.id ? "payment-method selected" : "payment-method"}>
              <span className="payment-method-icon"><Icon size={20} /></span>
              <span><b>{option.name}</b><small>{option.kind === "stripe" ? "Continue to Stripe’s hosted test page" :
                option.kind === "demo" ? "Demo · no charge" : option.details || "Pay outside checkout"}</small></span>
              <span className="radio-dot">{selected?.id === option.id && <i />}</span>
            </button>;
          })}
        </div>
        {pricing.quote && !methods.length && <p role="status">No payment methods are currently available. Please try again later.</p>}
        {selected?.kind === "manual" && <p>Payment instructions will appear after you place your order.</p>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button button-dark full-button place-order" disabled={processing || !pricing.quote || !selected} onClick={place}>
          {processing ? "Processing…" : !pricing.quote ? "Awaiting order total" : <>{selected?.kind === "stripe" ? "Continue to Stripe" : "Place order"} · {money(total)} <ArrowRight size={16} /></>}
        </button>
      </section>
      <aside className="payment-summary"><div className="panel-heading"><span>04</span><div><h2>Order summary</h2><p>{entries.length} product types</p></div></div><div className="payment-products">{entries.map(({p,q})=><div className="payment-product" key={p.id}><img src={p.image} alt=""/><div><b>{p.name}</b><small>Qty {q} · {money(p.price)} each</small></div><strong>{money(p.price*q)}</strong></div>)}</div><form className="payment-discount" onSubmit={(event)=>{event.preventDefault();pricing.apply()}}>
  <label htmlFor="discount-code">Discount code</label>
  <div className="payment-discount-row">
    <input id="discount-code" value={pricing.code} maxLength={40} onChange={(event)=>pricing.setCode(event.target.value)} disabled={processing} />
    <button type="submit" className="button button-outline" disabled={processing||pricing.pending||!pricing.code.trim()}>Apply</button>
    {pricing.appliedCode && <button type="button" className="button button-outline" disabled={processing} onClick={pricing.remove}>Remove</button>}
  </div>
  {pricing.pending && <small role="status">Checking order total…</small>}
  {pricing.error && <div className="form-error" role="alert">{pricing.error} <button type="button" className="button button-outline" disabled={processing} onClick={pricing.retry}>Retry</button></div>}
</form>
<div className="summary-line"><span>Subtotal</span><b>{money(pricing.quote?.subtotal ?? subtotal)}</b></div><div className="summary-line"><span>Delivery</span><b>{fee == null ? "Pending" : fee ? money(fee) : "FREE"}</b></div><div aria-live="polite">{pricing.quote?.discounts.map((discount,index)=><div key={index} className="summary-line payment-discount-saving"><span>{discount.title}</span><b>-{money(discount.amount)}</b></div>)}<div className="summary-total"><span>Total due</span><b>{total == null ? "Pending" : money(total)}</b></div></div><div className="ship-to"><MapPin size={16}/><div><b>Delivering to</b><p>{delivery.name||"Your name"}<br/>{delivery.address||"Delivery address"}<br/>{delivery.city||"London"} {delivery.postcode||""}</p></div></div></aside></div></div>}
