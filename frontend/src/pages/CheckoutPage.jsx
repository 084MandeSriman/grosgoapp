import { useEffect, useRef, useState } from "react";
import "../checkout.css";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, ChevronsRight, ChevronUp, Clock3, Leaf } from "lucide-react";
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

export default function CheckoutPage({subtotal,cart={}}){const navigate=useNavigate();const [sumOpen,setSumOpen]=useState(false);const [delivery,setDelivery]=useState({name:"",address:"",city:"London",postcode:"",phone:""});const [slot,setSlot]=useState("Tomorrow, 10am – 12pm");const [error,setError]=useState("");const fee=subtotal>=35?0:2.5;useEffect(()=>{document.body.classList.add("has-co-sticky");return()=>document.body.classList.remove("has-co-sticky")},[]);const swipeContinue=()=>{if(!delivery.name||!delivery.address||!delivery.postcode||!delivery.phone){setError("Please complete the required delivery details.");window.scrollTo({top:0,behavior:"smooth"});return false}const f=document.getElementById("co-form");if(f&&f.requestSubmit)f.requestSubmit();else if(f)f.dispatchEvent(new Event("submit",{cancelable:true,bubbles:true}));return true};return <div className="wrap page-content co-page"><BackButton to="/cart" label="Back to cart"/><div className="page-intro compact-intro"><span className="eyebrow">ALMOST AT YOUR DOOR</span><h1>Delivery details</h1><p>Tell us where your groceries should land.</p></div><CheckoutSteps current={1}/><div className="co-progress" aria-label="Checkout progress"><div className="co-progress-top"><span>Step 2 of 4</span><b>Delivery</b></div><div className="co-track"><i style={{width:"50%"}}/></div><div className="co-progress-labels">{["Cart","Delivery","Payment","Summary"].map((l,i)=><span key={l} className={i<=1?"on":""}>{l}</span>)}</div></div><div className="checkout-layout"><form id="co-form" className="form-panel" onSubmit={e=>{e.preventDefault();if(!delivery.name||!delivery.address||!delivery.postcode||!delivery.phone){setError("Please complete the required delivery details.");return}sessionStorage.setItem("grosgo-delivery",JSON.stringify({...delivery,slot}));navigate("/payment")}}><div className="co-card"><div className="panel-heading"><span>01</span><div><h2>Where should we deliver?</h2><p>Your delivery details</p></div></div>{error&&<div className="form-error">{error}</div>}<div className="form-grid"><label>Full name<input required value={delivery.name} onChange={e=>setDelivery({...delivery,name:e.target.value})} placeholder="Full name" autoComplete="name"/></label><label>Phone number<input required value={delivery.phone} onChange={e=>setDelivery({...delivery,phone:e.target.value})} placeholder="+44" type="tel" inputMode="tel" autoComplete="tel"/></label><label className="span-2">Address<input required value={delivery.address} onChange={e=>setDelivery({...delivery,address:e.target.value})} placeholder="House number and street" autoComplete="street-address"/></label><label>Town / city<input required value={delivery.city} onChange={e=>setDelivery({...delivery,city:e.target.value})} autoComplete="address-level2"/></label><label>Postcode<input required value={delivery.postcode} onChange={e=>setDelivery({...delivery,postcode:e.target.value})} placeholder="Postcode" autoComplete="postal-code"/></label></div></div><div className="co-card"><div className="panel-heading slot-heading"><span>02</span><div><h2>Choose a delivery window</h2><p>Pick a time that works for you.</p></div></div><div className="slot-grid">{["Today, 6pm – 8pm","Tomorrow, 10am – 12pm","Tomorrow, 2pm – 4pm"].map(s=><button type="button" key={s} className={slot===s?"slot selected":"slot"} onClick={()=>setSlot(s)}><Clock3 size={16}/>{s}{slot===s&&<Check size={14}/>}</button>)}</div></div><button className="button button-dark" type="submit">Continue to payment <ArrowRight size={16}/></button></form><aside className="checkout-aside"><div className="aside-photo"><img src={img("photo-1542838132-92c53300491e")} alt="Fresh groceries"/></div><div className="aside-caption"><Leaf size={17}/><span>Freshness, packed with care.</span></div><OrderSummary subtotal={subtotal} delivery={fee} onContinue={()=>{}}/></aside></div>{createPortal(<div className="co-sticky"><button type="button" className="co-sticky-total" aria-label="View order summary" onClick={()=>setSumOpen(true)}><small>Total <ChevronUp size={12}/></small><b>{money(subtotal+fee)}</b></button><SwipeToContinue onComplete={swipeContinue}/></div>,document.body)}<BottomSheet open={sumOpen} onClose={()=>setSumOpen(false)} title="Order summary" subtitle={`${Object.values(cart).reduce((a,b)=>a+b,0)} items · ${slot}`} icon="🧺" maxHeight="76dvh" footer={<button type="button" className="button button-dark full-button" onClick={()=>setSumOpen(false)}>Done</button>}><div className="sh-list">{Object.entries(cart).map(([id,q])=>{const p=PRODUCTS.find(x=>x.id===Number(id));return p&&q>0?<div key={id} className="sh-row sh-row-lite"><div className="sh-info"><b>{p.name}</b><small>{p.unit} · Qty {q}</small></div><div className="sh-price">{money(p.price*q)}</div></div>:null})}</div><div className="sh-totals"><div className="summary-line"><span>Subtotal</span><b>{money(subtotal)}</b></div><div className="summary-line"><span>Delivery</span><b>{fee===0?"FREE":money(fee)}</b></div><div className="summary-total"><span>Total</span><b>{money(subtotal+fee)}</b></div></div></BottomSheet></div>}
