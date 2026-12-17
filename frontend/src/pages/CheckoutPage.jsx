import { deliveryFee, storefrontSettings } from "../data/storeSettings.js";
import useCheckoutAttempt from "../hooks/useCheckoutAttempt.js";
import { useEffect, useRef, useState } from "react";
import "../checkout.css";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Check, ChevronsRight, ChevronUp, Clock3, Leaf } from "lucide-react";
import CheckoutSteps from "../components/ui/CheckoutSteps.jsx";
import BackButton from "../components/ui/BackButton.jsx";
import OrderSummary from "../components/ui/OrderSummary.jsx";
import BottomSheet from "../components/ui/BottomSheet.jsx";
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

const completeDelivery = (delivery) => delivery.name && delivery.phone && (storefrontSettings.shipping.profilesEnabled || (delivery.address && delivery.postcode));

export default function CheckoutPage({subtotal,cart={},destination}){useCheckoutAttempt(cart);const navigate=useNavigate();const [sumOpen,setSumOpen]=useState(false);const [delivery,setDelivery]=useState({name:"",address:"",city:"London",postcode:"",phone:"",...(destination ? {address:destination.line, city:destination.city, postcode:destination.postcode} : {})});const [slot,setSlot]=useState(storefrontSettings.shipping.deliverySlots[0]);const [error,setError]=useState("");const fee=deliveryFee(subtotal);useEffect(()=>{document.body.classList.add("has-co-sticky");return()=>document.body.classList.remove("has-co-sticky")},[]);const swipeContinue=()=>{if(!completeDelivery(delivery)){setError("Please complete the required delivery details.");window.scrollTo({top:0,behavior:"smooth"});return false}const f=document.getElementById("co-form");if(f&&f.requestSubmit)f.requestSubmit();else if(f)f.dispatchEvent(new Event("submit",{cancelable:true,bubbles:true}));return true};return <div className="wrap page-content co-page"><BackButton to="/cart" label="Back to cart"/><div className="page-intro compact-intro"><h1>Delivery details</h1></div><CheckoutSteps current={1}/><div className="co-progress" aria-label="Checkout progress"><div className="co-progress-top"><span>Step 2 of 4</span><b>Delivery</b></div><div className="co-track"><i style={{width:"50%"}}/></div><div className="co-progress-labels">{["Cart","Delivery","Payment","Summary"].map((l,i)=><span key={l} className={i<=1?"on":""}>{l}</span>)}</div></div><div className="checkout-layout"><form id="co-form" className="form-panel" onSubmit={e=>{e.preventDefault();if(!completeDelivery(delivery)){setError("Please complete the required delivery details.");return}sessionStorage.setItem("grosgo-delivery",JSON.stringify({...delivery,slot}));navigate("/payment")}}><div className="co-card"><div className="panel-heading"><span>01</span><div><h2>Where should we deliver?</h2><p>{storefrontSettings.shipping.profilesEnabled ? "Enter your address for delivery or continue to check pickup options." : "Your delivery details"}</p></div></div>{error&&<div className="form-error">{error}</div>}<div className="form-grid"><label>Full name<input required value={delivery.name} onChange={e=>setDelivery({...delivery,name:e.target.value})} placeholder="Full name" autoComplete="name"/></label><label>Phone number<input required value={delivery.phone} onChange={e=>setDelivery({...delivery,phone:e.target.value})} placeholder="+44" type="tel" inputMode="tel" autoComplete="tel"/></label><label className="span-2">Address<input required={!storefrontSettings.shipping.profilesEnabled} value={delivery.address} onChange={e=>setDelivery({...delivery,address:e.target.value})} placeholder="House number and street" autoComplete="street-address"/></label><label>Town / city<input required value={delivery.city} onChange={e=>setDelivery({...delivery,city:e.target.value})} autoComplete="address-level2"/></label><label>Country code<input required maxLength={2} pattern="[A-Za-z]{2}" value={delivery.country ?? "GB"} onChange={e=>setDelivery({...delivery,country:e.target.value.toUpperCase()})}/></label><label>Region {(!delivery.country || delivery.country === "GB") ? <select value={delivery.region || ""} onChange={e=>setDelivery({...delivery,region:e.target.value})}><option value="">Select region</option><option value="ENG">England</option><option value="SCT">Scotland</option><option value="WLS">Wales</option><option value="NIR">Northern Ireland</option></select> : <input value={delivery.region || ""} onChange={e=>setDelivery({...delivery,region:e.target.value.toUpperCase()})} />}</label><label className="span-2">Delivery instructions (optional)<input maxLength={500} value={delivery.instructions || ""} onChange={e=>setDelivery({...delivery,instructions:e.target.value})}/></label><label>Postcode<input required={!storefrontSettings.shipping.profilesEnabled} value={delivery.postcode} onChange={e=>setDelivery({...delivery,postcode:e.target.value})} placeholder="Postcode" autoComplete="postal-code"/></label></div></div>{!storefrontSettings.shipping.profilesEnabled && <div className="co-card"><div className="panel-heading slot-heading"><span>02</span><div><h2>Choose a delivery window</h2><p>{storefrontSettings.checkout.note || 'Pick a time that works for you.'}</p></div></div><div className="slot-grid">{storefrontSettings.shipping.deliverySlots.map(s=><button type="button" key={s} className={slot===s?"slot selected":"slot"} onClick={()=>setSlot(s)}><Clock3 size={16}/>{s}{slot===s&&<Check size={14}/>}</button>)}</div></div>}</form><aside className="checkout-aside"><div className="aside-photo"><img src={img("photo-1542838132-92c53300491e")} alt="Fresh groceries"/></div><div className="aside-caption"><Leaf size={17}/><span>Freshness, packed with care.</span></div><OrderSummary subtotal={subtotal} delivery={fee} submitForm="co-form" continueLabel="Continue to payment"/></aside></div>{createPortal(<div className="co-sticky"><button type="button" className="co-sticky-total" aria-label="View order summary" onClick={()=>setSumOpen(true)}><small>Total <ChevronUp size={12}/></small><b>{money(subtotal+fee)}</b></button><SwipeToContinue onComplete={swipeContinue}/></div>,document.body)}<BottomSheet open={sumOpen} onClose={()=>setSumOpen(false)} title="Order summary" subtitle={`${Object.values(cart).reduce((a,b)=>a+b,0)} items · ${slot}`} icon="🧺" maxHeight="76dvh" footer={<button type="button" className="button button-dark full-button" onClick={()=>setSumOpen(false)}>Done</button>}><div className="sh-list">{Object.entries(cart).map(([id,q])=>{const p=PRODUCTS.find(x=>x.id===Number(id));return p&&q>0?<div key={id} className="sh-row sh-row-lite"><div className="sh-info"><b>{p.name}</b><small>{p.unit} · Qty {q}</small></div><div className="sh-price">{money(p.price*q)}</div></div>:null})}</div><div className="sh-totals"><div className="summary-line"><span>Subtotal</span><b>{money(subtotal)}</b></div><div className="summary-line"><span>Delivery</span><b>{fee===0?"FREE":money(fee)}</b></div><div className="summary-total"><span>Total</span><b>{money(subtotal+fee)}</b></div></div></BottomSheet></div>}
