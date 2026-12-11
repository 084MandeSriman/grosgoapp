import { useEffect, useRef, useState } from "react";
import "../checkout.css";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Check, ChevronsRight, ChevronUp, Leaf } from "lucide-react";
import CheckoutSteps from "../components/ui/CheckoutSteps.jsx";
import BackButton from "../components/ui/BackButton.jsx";
import OrderSummary from "../components/ui/OrderSummary.jsx";
import BottomSheet from "../components/ui/BottomSheet.jsx";
import { readCheckout, shippingOption, SHIPPING_OPTIONS } from "../data/checkout.js";
import { PRODUCTS } from "../data/products.js";
import { img, money } from "../utils/helpers.js";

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

function ukPhoneDigits(value) {
  const digits = value.trim().replace(/^\+44|^0044/, "").replace(/\D/g, "");
  return (digits.length > 10 && digits.startsWith("0") ? digits.slice(1) : digits).slice(0, 10);
}

export default function CheckoutPage({subtotal,cart={}}){
const navigate=useNavigate();
const formRef=useRef(null);
const [saved] = useState(readCheckout);
const [sumOpen, setSumOpen] = useState(false);
const [fulfillment, setFulfillment] = useState(saved.fulfillment || "delivery");
const [shipping, setShipping] = useState(saved.shipping || "local");
const [delivery, setDelivery] = useState({
  name: saved.name || "", address: saved.address || "", city: saved.city || "London",
  postcode: saved.postcode || "", phone: ukPhoneDigits(saved.phone || ""),
});
const [error, setError] = useState("");
const pickup = fulfillment === "pickup";
const fee = pickup ? 0 : shippingOption(shipping).fee;
const feeLabel = pickup ? "Pickup" : "Delivery";
useEffect(() => {
  document.body.classList.add("has-co-sticky");
  return () => document.body.classList.remove("has-co-sticky");
}, []);
const continueToPayment = () => {
  const form = formRef.current;
  if (!form?.reportValidity()) return false;
  form.requestSubmit();
  return true;
};
return <div className="wrap page-content co-page"><BackButton to="/cart" label="Back to cart"/><div className="page-intro compact-intro"><h1>Address</h1></div><CheckoutSteps current={1}/><div className="checkout-layout"><form ref={formRef} className="form-panel" onSubmit={e=>{e.preventDefault();if(!delivery.name.trim()||(!pickup&&(!delivery.address.trim()||!delivery.city.trim()||!delivery.postcode.trim()))||delivery.phone.length!==10){setError("Please complete the required delivery details.");return}sessionStorage.setItem("grosgo-delivery",JSON.stringify({...delivery,phone:`+44${delivery.phone}`,fulfillment,shipping}));navigate("/payment")}}><div className="co-card"><div className="panel-heading"><span>01</span><div><h2>Pickup or delivery</h2></div></div>
<fieldset className="checkout-options">
  <legend>Fulfillment method</legend>
  {["pickup", "delivery"].map((method) => (
    <label className="checkout-option" key={method}>
      <input type="radio" name="fulfillment" checked={fulfillment===method} onChange={()=>setFulfillment(method)}/>
      <span>{method==="pickup" ? "Pickup" : "Delivery"}</span>
    </label>
  ))}
</fieldset>
{error&&<div className="form-error">{error}</div>}<div className="form-grid"><label>Full name<input required value={delivery.name} onChange={e=>setDelivery({...delivery,name:e.target.value})} placeholder="Full name" autoComplete="name"/></label><label>Mobile number
  <span className="co-phone-field" data-filled={Boolean(delivery.phone)}>
    <span className="co-phone-prefix">+44</span>
    <input required type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="+44"
      aria-label="Mobile number after +44" pattern="[0-9]{10}" title="Enter 10 digits after +44"
      value={delivery.phone} onChange={(e) => setDelivery({...delivery,phone:ukPhoneDigits(e.target.value)})} />
  </span>
</label>{!pickup && <><label className="span-2">Address<input required value={delivery.address} onChange={e=>setDelivery({...delivery,address:e.target.value})} placeholder="House number and street" autoComplete="street-address"/></label><label>Town / city<input required value={delivery.city} onChange={e=>setDelivery({...delivery,city:e.target.value})} autoComplete="address-level2"/></label><label>Postcode<input required value={delivery.postcode} onChange={e=>setDelivery({...delivery,postcode:e.target.value})} placeholder="Postcode" autoComplete="postal-code"/></label></>}</div></div>
{!pickup && <fieldset className="co-card checkout-options">
  <legend>Shipping options</legend>
  <p>Choose a mock distance from the shop.</p>
  {SHIPPING_OPTIONS.map((option) => (
    <label className="checkout-option" key={option.id}>
      <input type="radio" name="shipping" checked={shipping===option.id} onChange={()=>setShipping(option.id)}/>
      <span><b>{option.name}</b><small>{option.distance}{option.timing && ` ? ${option.timing}`}</small></span>
      <strong>{money(option.fee)}</strong>
    </label>
  ))}
</fieldset>}
</form><aside className="checkout-aside"><div className="aside-photo"><img src={img("photo-1542838132-92c53300491e")} alt="Fresh groceries"/></div><div className="aside-caption"><Leaf size={17}/><span>Freshness, packed with care.</span></div><OrderSummary subtotal={subtotal} delivery={fee} onContinue={continueToPayment} continueLabel="Continue to payment" feeLabel={feeLabel} showDeliveryNote={false}/></aside></div>{createPortal(<div className="co-sticky"><button type="button" className="co-sticky-total" aria-label="View order summary" onClick={()=>setSumOpen(true)}><small>Total <ChevronUp size={12}/></small><b>{money(subtotal+fee)}</b></button><SwipeToContinue onComplete={continueToPayment}/></div>,document.body)}<BottomSheet open={sumOpen} onClose={()=>setSumOpen(false)} title="Order summary" subtitle={`${Object.values(cart).reduce((a,b)=>a+b,0)} items · ${pickup ? "Pickup" : shippingOption(shipping).name}`} icon="🧺" maxHeight="76dvh" footer={<button type="button" className="button button-dark full-button" onClick={()=>setSumOpen(false)}>Done</button>}><div className="sh-list">{Object.entries(cart).map(([id,q])=>{const p=PRODUCTS.find(x=>x.id===Number(id));return p&&q>0?<div key={id} className="sh-row sh-row-lite"><div className="sh-info"><b>{p.name}</b><small>{p.unit} · Qty {q}</small></div><div className="sh-price">{money(p.price*q)}</div></div>:null})}</div><div className="sh-totals"><div className="summary-line"><span>Subtotal</span><b>{money(subtotal)}</b></div><div className="summary-line"><span>{feeLabel}</span><b>{fee===0?"FREE":money(fee)}</b></div><div className="summary-total"><span>Total</span><b>{money(subtotal+fee)}</b></div></div></BottomSheet></div>}
