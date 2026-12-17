import { storefrontSettings } from "../data/storeSettings.js";
import useCheckoutAttempt from "../hooks/useCheckoutAttempt.js";
import { useEffect, useRef, useState } from "react";
import "../checkout.css";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Check, ChevronsRight, ChevronUp, ChevronDown, Truck, Leaf } from "lucide-react";
import CheckoutSteps from "../components/ui/CheckoutSteps.jsx";
import BackButton from "../components/ui/BackButton.jsx";
import OrderSummary from "../components/ui/OrderSummary.jsx";
import BottomSheet from "../components/ui/BottomSheet.jsx";
import { PRODUCTS } from "../data/products.js";
import { img, money } from "../utils/helpers.js";

import { api } from "../api.js";

const THUMB=48, PAD=4;

/* Swipe-to-continue slider: drag the round arrow from left to right */
function SwipeToContinue({onComplete}){
  const trackRef=useRef(null);
  const timer=useRef(null);
  const start=useRef({px:0,x:0,moved:false});
  const [x,setX]=useState(0);
  const [drag,setDrag]=useState(false);
  const [done,setDone]=useState(false);
  const [nudge,setNudge]=useState(false);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  const maxX=()=>Math.max(1,(trackRef.current?.offsetWidth||0)-THUMB-PAD*2);
  const finish=()=>{
    const ok=onComplete();
    if(ok){setX(maxX());setDone(true);timer.current=setTimeout(()=>{setDone(false);setX(0)},1800)}
    else setX(0);
  };
  const onDown=e=>{if(done)return;e.currentTarget.setPointerCapture(e.pointerId);start.current={px:e.clientX,x,moved:false};setDrag(true)};
  const onMove=e=>{if(!drag)return;const dx=e.clientX-start.current.px;if(Math.abs(dx)>3)start.current.moved=true;setX(Math.min(maxX(),Math.max(0,start.current.x+dx)))};
  const onUp=()=>{
    if(!drag)return;setDrag(false);
    if(!start.current.moved){setNudge(true);timer.current=setTimeout(()=>setNudge(false),700);setX(0);return}
    if(x>=maxX()*.85)finish();else setX(0);
  };
  const onKey=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();finish()}};
  const progress=Math.min(1,x/maxX());
  return <div ref={trackRef} className={`swipe${drag?" is-drag":""}${done?" is-done":""}${nudge?" is-nudge":""}`}>
    <div className="swipe-fill" style={{width:x+THUMB+PAD*2}}/>
    <span className="swipe-label" style={{opacity:done?1:1-progress*1.3}}>{done?"Opening payment…":"Swipe to continue"}</span>
    <button type="button" className="swipe-thumb" style={{transform:`translateX(${x}px)`}} aria-label="Swipe right to continue to payment" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={()=>{setDrag(false);setX(0)}} onKeyDown={onKey}>
      {done?<Check size={22}/>:<ChevronsRight size={22}/>}
    </button>
  </div>;
}

const postcodePattern = /^(?:GIR|[A-Z]{1,2}\d[A-Z\d]?)\d[A-Z]{2}$/;

function useDeliveryQuote(cart, postcode, enabled) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const ready = enabled && postcodePattern.test(postcode) && Object.values(cart).some(q => q > 0);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const quote = await api("/checkout/quote", {
          method: "POST", body: { items: cart, delivery: { country: "GB", postcode } },
        });
        if (!quote.automaticDelivery) throw new Error("Shipping settings changed. Refresh checkout.");
        if (active) setResult({ cart, postcode, attempt, quote });
      } catch (error) {
        if (active) setResult({ cart, postcode, attempt, error: error.message });
      }
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [ready, cart, postcode, attempt]);
  const current = ready && result?.cart === cart && result.postcode === postcode && result.attempt === attempt ? result : null;
  return { ...current, pending: ready && !current, retry: () => setAttempt(n => n + 1) };
}

function phoneDigits(value) {
  let digits = value.replace(/\D/g, "");
  if (value.trim().startsWith("+44") || (digits.length === 12 && digits.startsWith("44"))) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
}

export default function CheckoutPage({ subtotal, cart = {}, destination }) {
  useCheckoutAttempt(cart);
  const navigate = useNavigate();
  const [sumOpen, setSumOpen] = useState(false);
  const [delivery, setDelivery] = useState({
    name: "", country: "GB", phone: "", region: "", instructions: "",
    address: destination?.line || "", city: destination?.city || "London", postcode: destination?.postcode || "",
  });
  const [error, setError] = useState("");
  const automatic = !storefrontSettings.shipping.profilesEnabled;
  const postcode = delivery.postcode.toUpperCase().replace(/\s/g, "");
  const { quote, pending, error: quoteError, retry } = useDeliveryQuote(cart, postcode, automatic);
  const method = quote?.automaticDelivery;
  const total = quote?.total ?? subtotal;
  const fee = quote?.fee;
  const deliveryLabel = method ? method.name + " · " + method.details : "Enter your postcode to calculate delivery";
  const update = (field, value) => {
    setDelivery(prev => ({ ...prev, [field]: value }));
    setError("");
  };

  useEffect(() => {
    document.body.classList.add("has-co-sticky");
    return () => document.body.classList.remove("has-co-sticky");
  }, []);

  function continueToPayment() {
    if (!document.getElementById("co-form").reportValidity()) return false;
    if (!delivery.name.trim() || !delivery.city.trim() || (automatic && !delivery.address.trim())) {
      setError("Please complete the required delivery details.");
      return false;
    }
    if (automatic && !method) {
      if (!pending && !quoteError) setError("Enter a valid UK postcode.");
      document.getElementById("delivery-postcode").focus();
      return false;
    }
    sessionStorage.setItem("grosgo-delivery", JSON.stringify({
      ...delivery, phone: "+44" + delivery.phone, postcode: delivery.postcode.trim().toUpperCase(),
    }));
    navigate("/payment");
    return true;
  }

  return <div className="wrap page-content co-page">
    <BackButton to="/cart" label="Back to cart"/>
    <div className="page-intro compact-intro"><h1>Delivery details</h1></div>
    <CheckoutSteps current={1}/>
    <div className="co-progress" aria-label="Checkout progress">
      <div className="co-progress-top"><span>Step 2 of 4</span><b>Delivery</b></div>
      <div className="co-track"><i style={{width:"50%"}}/></div>
      <div className="co-progress-labels">{["Cart","Delivery","Payment","Summary"].map((l,i)=><span key={l} className={i<=1?"on":""}>{l}</span>)}</div>
    </div>
    <div className="checkout-layout">
      <form id="co-form" className="form-panel" onSubmit={e => { e.preventDefault(); continueToPayment(); }}>
        <div className="co-card">
          <div className="panel-heading"><span>01</span><div><h2>Where should we deliver?</h2>
            <p>{automatic ? "Your delivery details" : "Enter your address for delivery or continue to check pickup options."}</p>
          </div></div>
          {error && !quoteError && <div className="form-error" role="alert">{error}</div>}
          <div className="form-grid">
            <label>Full name<input required value={delivery.name} onChange={e=>update("name",e.target.value)} placeholder="Full name" autoComplete="name"/></label>
            <label>Phone number
              <span className={`co-phone${delivery.phone ? " populated" : ""}`}>
                <span aria-hidden="true">+44</span>
                <input required type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="+44"
                  pattern="[0-9]{10}" title="Enter exactly 10 digits after +44" aria-label="Phone number, 10 digits after +44"
                  value={delivery.phone} onChange={e=>update("phone",phoneDigits(e.target.value))} />
              </span>
            </label>
            <label className="span-2">Address<input required={automatic} value={delivery.address} onChange={e=>update("address",e.target.value)} placeholder="House number and street" autoComplete="street-address"/></label>
            <label>Town / city<input required value={delivery.city} onChange={e=>update("city",e.target.value)} autoComplete="address-level2"/></label>
            <label>Postcode<input id="delivery-postcode" required={automatic} maxLength={9} value={delivery.postcode} onChange={e=>update("postcode",e.target.value.toUpperCase())} placeholder="TW13 5BS" autoComplete="postal-code"/></label>
            <label className="span-2">Region
              <span className="co-region">
                <select value={delivery.region} onChange={e=>update("region",e.target.value)} autoComplete="address-level1">
                  <option value="">Select region</option><option value="ENG">England</option>
                  <option value="SCT">Scotland</option><option value="WLS">Wales</option><option value="NIR">Northern Ireland</option>
                </select><ChevronDown size={18} aria-hidden="true"/>
              </span>
            </label>
            <label className="span-2">Delivery instructions (optional)<input maxLength={500} value={delivery.instructions} onChange={e=>update("instructions",e.target.value)}/></label>
          </div>
        </div>
        {automatic && <div className="co-card co-rate" aria-live="polite">
          <Truck size={23} aria-hidden="true"/>
          <div><strong>{method?.name || "Delivery"}</strong>
            {quoteError ? <p role="alert">{quoteError} <button type="button" onClick={retry}>Retry</button></p>
              : <p>{pending ? "Checking your postcode…" : method?.details || deliveryLabel}</p>}
            {!method && <small>Free within 3 miles on orders over £35. Otherwise £6.99 for delivery in 1–3 days.</small>}
          </div>
          {method && <b>{fee === 0 ? "FREE" : money(fee)}</b>}
        </div>}
      </form>
      <aside className="checkout-aside">
        <div className="aside-photo"><img src={img("photo-1542838132-92c53300491e")} alt="Fresh groceries"/></div>
        <div className="aside-caption"><Leaf size={17}/><span>Freshness, packed with care.</span></div>
        <OrderSummary subtotal={quote?.subtotal ?? subtotal} delivery={fee} quote={quote} submitForm="co-form" continueLabel="Continue to payment"/>
      </aside>
    </div>
    {createPortal(<div className="co-sticky">
      <button type="button" className="co-sticky-total" aria-label="View order summary" onClick={()=>setSumOpen(true)}>
        <small>{method ? "Total" : "Items"} <ChevronUp size={12}/></small><b>{money(total)}</b>
      </button>
      <SwipeToContinue onComplete={continueToPayment}/>
    </div>,document.body)}
    <BottomSheet open={sumOpen} onClose={()=>setSumOpen(false)} title="Order summary"
      subtitle={`${Object.values(cart).reduce((a,b)=>a+b,0)} items · ${method?.name || "Delivery pending"}`}
      icon="🧺" maxHeight="76dvh" footer={<button type="button" className="button button-dark full-button" onClick={()=>setSumOpen(false)}>Done</button>}>
      <div className="sh-list">{Object.entries(cart).map(([id,q])=>{
        const p=PRODUCTS.find(x=>x.id===Number(id));
        return p && q > 0 && <div key={id} className="sh-row sh-row-lite"><div className="sh-info"><b>{p.name}</b><small>{p.unit} · Qty {q}</small></div><div className="sh-price">{money(p.price*q)}</div></div>;
      })}</div>
      <div className="sh-totals">
        <div className="summary-line"><span>Subtotal</span><b>{money(quote?.subtotal ?? subtotal)}</b></div>
        <div className="summary-line"><span>Delivery</span><b>{fee == null ? "Pending" : fee===0 ? "FREE" : money(fee)}</b></div>
        {!!quote?.discount && <div className="summary-line"><span>Discounts</span><b>−{money(quote.discount)}</b></div>}
        <div className="summary-total"><span>{method ? "Total" : "Items total"}</span><b>{money(total)}</b></div>
      </div>
    </BottomSheet>
  </div>;
}
