import { storefrontSettings } from "../data/storeSettings.js";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, MapPin, PackageCheck, Plus, Truck, Trash2, LogOut } from "lucide-react";
import FloatingFoods from "../components/ui/FloatingFoods.jsx";
import Switch from "../components/ui/Switch.jsx";
import { CATEGORIES } from "../data/catalog.js";
import { PROFILE_TABS } from "../data/profile.js";
import { money, EASE } from "../utils/helpers.js";
import { api } from "../api.js";

export default function ProfilePage({user,onLogout,onUserChange}){
  const nameParts=(user?.name||"").trim().split(" ");
  const [tab,setTab]=useState("Overview");
  const [first,setFirst]=useState(nameParts[0]||"Guest");
  const [last,setLast]=useState(nameParts.slice(1).join(" "));
  const [email,setEmail]=useState(user?.email||"");
  const [phone,setPhone]=useState("");
  const [dob,setDob]=useState("");
  const [saved,setSaved]=useState(false);
  const [addresses,setAddresses]=useState([]);
  const [adding,setAdding]=useState(false);
  const [draft,setDraft]=useState({label:"Home",line:"",city:"",postcode:""});
  const [notify,setNotify]=useState({"Order updates by email":true,"Delivery status by SMS":true,"Offers and new arrivals":false,"Back-in-stock alerts":true});
  const [prefs,setPrefs]=useState({"Allow substitutions if an item is out of stock":true,"Contactless delivery":true,"Eco-friendly packaging":false});
  const [orders,setOrders]=useState([]);
  const [err,setErr]=useState("");
  const order=orders[0]||null;
  useEffect(()=>{
    api("/me").then(d=>{setPhone(d.user.phone||"");setDob(d.user.dob||"")}).catch(()=>{});
    api("/addresses").then(d=>setAddresses(d.addresses)).catch(()=>{});
    api("/orders").then(d=>setOrders(d.orders)).catch(()=>{});
    api("/preferences").then(d=>{setNotify(d.notify);setPrefs(d.settings)}).catch(()=>{});
  },[]);
  const savePrefs=(n,p)=>api("/preferences",{method:"PUT",body:{notify:n,settings:p}}).catch(()=>{});
  const lastAddr=order?.delivery?.address?{label:"Last delivery",line:order.delivery.address,city:order.delivery.city||"",postcode:order.delivery.postcode||""}:null;
  const fullName=`${first} ${last}`.trim()||"GrosGo Customer";
  const hour=new Date().getHours();
  const saveProfile=async e=>{e.preventDefault();setErr("");try{const d=await api("/me",{method:"PATCH",body:{name:fullName,email,phone,dob}});if(onUserChange)onUserChange(d.user);setSaved(true);setTimeout(()=>setSaved(false),2200)}catch(x){setErr(x.message)}};
  const saveAddr=async a=>{setErr("");try{const d=await api("/addresses",{method:"POST",body:{label:a.label,line:a.line,city:a.city,postcode:a.postcode}});setAddresses(x=>[...x,d.address]);return true}catch(x){setErr(x.message);return false}};
  const addAddress=async e=>{e.preventDefault();if(!draft.line.trim()||!draft.postcode.trim())return;if(await saveAddr(draft)){setDraft({label:"Home",line:"",city:"",postcode:""});setAdding(false)}};
  const makeDefault=async id=>{try{await api(`/addresses/${id}/default`,{method:"POST"});setAddresses(a=>a.map(x=>({...x,isDefault:x.id===id})))}catch(x){setErr(x.message)}};
  const removeAddress=async id=>{try{await api(`/addresses/${id}`,{method:"DELETE"});setAddresses(a=>{const rest=a.filter(x=>x.id!==id);if(rest.length&&!rest.some(x=>x.isDefault))rest[0]={...rest[0],isDefault:true};return rest})}catch(x){setErr(x.message)}};
  const stats=[{icon:<PackageCheck size={20}/>,value:orders.length,label:"Orders placed"},{icon:<MapPin size={20}/>,value:addresses.length,label:"Saved addresses"},{icon:<Truck size={20}/>,value:new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(storefrontSettings.shipping.freeFrom),label:"Free delivery from"}];
  return <div className="wrap page-content pf-page">
    <section className="pf-hero">
      <FloatingFoods items={["🥕","🍅","🌶️","🥭","🍋","🥬"]}/>
      <div className="pf-hero-body">{user?.role==="admin"&&<a href="/admin" target="_top" className="button button-cream small-button" style={{marginBottom:12}}>Open admin panel →</a>}
        <motion.div className="pf-avatar" initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}} transition={{type:"spring",stiffness:200,damping:14}}><span>{(first||"G").slice(0,1).toUpperCase()}</span></motion.div>
        <div>
          <motion.h1 initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} transition={{delay:.1,duration:.6,ease:EASE}}>Hello, <em>{first||"there"}</em></motion.h1>
          <motion.p initial={{opacity:0}} animate={{opacity:1}} transition={{delay:.25}}>{email||"Welcome to your GrosGo space."}</motion.p>
        </div>
      </div>
    </section>
    <div className="pf-layout">
      <aside className="pf-side">
        <nav className="pf-tabs">{PROFILE_TABS.map(({id,icon:Icon})=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}>{tab===id&&<motion.span layoutId="pfPill" className="pf-pill" transition={{type:"spring",stiffness:380,damping:32}}/>}<Icon size={17}/><span>{id}</span></button>)}</nav>
        <button className="pf-logout" onClick={onLogout}><LogOut size={15}/> Log out</button>
      </aside>
      <motion.section className="pf-panel" key={tab} initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{duration:.35,ease:EASE}}>
        <div className="pf-panel-head"><div><h2>{tab}</h2></div>{tab==="My Addresses"&&<button className="button button-dark small-button" onClick={()=>setAdding(v=>!v)}>{adding?"Close":<><Plus size={13}/> Add address</>}</button>}</div>
        {err&&<div className="form-error">{err}</div>}
        {tab==="Overview"&&<div>
          <div className="pf-stats">{stats.map((s,i)=><motion.div key={s.label} className="pf-stat" initial={{opacity:0,y:18}} animate={{opacity:1,y:0}} transition={{delay:.1+i*.08}}><span>{s.icon}</span><b>{s.value}</b><small>{s.label}</small></motion.div>)}</div>
          <h3 className="pf-sub">Quick actions</h3>
          <div className="pf-actions">{[["/all-products","🛒","All products","Browse the full catalogue"],["/collections","🗂️","Collections","Browse every aisle"],["/deals","🏷️","Deals","Small prices, big joy"],["/combos","🎁","Combos","Ready-made bundles"]].map(([to,e,t,s])=><Link key={to} to={to} className="pf-action"><em>{e}</em><div><b>{t}</b><small>{s}</small></div><ArrowRight size={15}/></Link>)}</div>
          <h3 className="pf-sub">Jump to an aisle</h3>
          <div className="cat-chips">{CATEGORIES.map(c=><Link key={c.slug} to={`/collections/${c.slug}`} className="cat-chip"><span>{c.icon}</span>{c.title}</Link>)}</div>
        </div>}
        {tab==="My Profile"&&<form onSubmit={saveProfile} className="pf-form">
          <div className="form-grid">
            <label>First name<input value={first} onChange={e=>setFirst(e.target.value)}/></label>
            <label>Last name<input value={last} onChange={e=>setLast(e.target.value)} placeholder="Last name"/></label>
            <label className="span-2">Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
            <label>Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+44"/></label>
            <label>Date of birth<input value={dob} onChange={e=>setDob(e.target.value)} placeholder="DD / MM / YYYY"/></label>
          </div>
          <div className="pf-form-foot"><button className="button button-dark">Save changes <ArrowRight size={15}/></button><AnimatePresence>{saved&&<motion.span className="save-confirm" initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}} exit={{opacity:0}}><Check size={14}/> Changes saved</motion.span>}</AnimatePresence></div>
        </form>}
        {tab==="My Orders"&&(orders.length?orders.map(o=><div key={o.number} className="pf-order">
          <div className="pf-order-top"><div><small>ORDER</small><b>{o.number}</b></div><div><small>TOTAL</small><b>{money(o.total)}</b></div><span className="pf-status"><i/> {o.status==="cancelled"?"Cancelled":["Confirmed","Preparing","On the way","Delivered"][o.statusIndex]||"Preparing"}</span></div>
          <div className="pf-steps">{["Placed","Packed","On the way","Delivered"].map((s,i)=><div key={s} className={i<o.statusIndex+1?"done":""}><span>{i<o.statusIndex+1?<Check size={13}/>:i+1}</span><b>{s}</b></div>)}</div>
          <div className="pf-items">{o.items.map(i=><div key={i.id} className="pf-item"><em>{CATEGORIES.find(c=>c.match===i.category)?.icon||"🛒"}</em><div><b>{i.name}</b><small>{i.unit} · Qty {i.qty}</small></div><span>{money(i.price*i.qty)}</span></div>)}</div>
          {o.payment && o.status !== "cancelled" && <div><strong>{o.payment.name} · {o.payment.status === "received" ? "Payment received" : "Awaiting payment"}</strong>
            {o.payment.status === "pending" && <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{o.payment.instructions}</p>}</div>}
          {o.shipping && o.status !== "cancelled" && <div><strong>{o.shipping.name}</strong>
            {o.shipping.pickupStatus && <p>{o.shipping.pickupStatus.replaceAll("_", " ")}</p>}</div>}
          <Link to={`/tracking?order=${encodeURIComponent(o.number)}`} className="button button-dark small-button">Track order <ArrowRight size={14}/></Link>
        </div>):<div className="pf-empty"><span>📦</span><h3>No orders yet</h3><p>Your orders will appear here once you check out.</p><Link to="/all-products" className="button button-dark small-button">Shop all products <ArrowRight size={14}/></Link></div>)}
        {tab==="My Addresses"&&<div>
          <AnimatePresence>{adding&&<motion.form className="pf-address-form" onSubmit={addAddress} initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}} exit={{opacity:0,height:0}}>
            <div className="form-grid">
              <label>Label<input value={draft.label} onChange={e=>setDraft({...draft,label:e.target.value})} placeholder="Home, Work…"/></label>
              <label>Postcode<input value={draft.postcode} onChange={e=>setDraft({...draft,postcode:e.target.value})} placeholder="Postcode"/></label>
              <label className="span-2">Address<input value={draft.line} onChange={e=>setDraft({...draft,line:e.target.value})} placeholder="House number and street"/></label>
              <label className="span-2">Town / city<input value={draft.city} onChange={e=>setDraft({...draft,city:e.target.value})} placeholder="Town or city"/></label>
            </div>
            <button className="button button-dark small-button">Save address</button>
          </motion.form>}</AnimatePresence>
          {lastAddr&&!addresses.some(a=>a.line===lastAddr.line)&&<div className="pf-suggest"><MapPin size={16}/><div><b>Use your last delivery address?</b><small>{lastAddr.line}, {lastAddr.city} {lastAddr.postcode}</small></div><button className="button button-outline small-button" onClick={()=>saveAddr(lastAddr)}>Save it</button></div>}
          {addresses.length?<div className="pf-addresses">{addresses.map(a=><motion.div key={a.id} className={`pf-address ${a.isDefault?"default":""}`} initial={{opacity:0,scale:.95}} animate={{opacity:1,scale:1}}>
            <div className="pf-address-top"><b>{a.label||"Address"}</b>{a.isDefault&&<span className="default-pill">DEFAULT</span>}</div>
            <p>{fullName}<br/>{a.line}<br/>{a.city} {a.postcode}</p>
            <div className="pf-address-actions">{!a.isDefault&&<button onClick={()=>makeDefault(a.id)}>Make default</button>}<button onClick={()=>removeAddress(a.id)}><Trash2 size={13}/> Remove</button></div>
          </motion.div>)}</div>:!adding&&<div className="pf-empty"><span>🏠</span><h3>No saved addresses</h3><p>Add an address to speed up checkout.</p></div>}
        </div>}
        {tab==="Payment Methods"&&<div className="pf-pay">
          <div className="pf-card-visual"><span className="pf-chip"/><b>•••• •••• •••• ••••</b><small>CARD HOLDER</small><div>{fullName.toUpperCase()}</div></div>
          <div><h3>No saved payment methods</h3><p>This is a demo storefront, so card details are never stored. You can still try the checkout with demo details.</p><Link to="/all-products" className="button button-outline small-button">Start shopping <ArrowRight size={14}/></Link></div>
        </div>}
        {tab==="Notifications"&&<div className="pf-toggles">{Object.keys(notify).map(k=><div key={k} className="pf-toggle"><span><b>{k}</b><small>{notify[k]?"On":"Off"}</small></span><Switch on={notify[k]} label={k} onChange={v=>{const n={...notify,[k]:v};setNotify(n);savePrefs(n,prefs)}}/></div>)}</div>}
        {tab==="Settings"&&<div className="pf-toggles">{Object.keys(prefs).map(k=><div key={k} className="pf-toggle"><span><b>{k}</b><small>{prefs[k]?"On":"Off"}</small></span><Switch on={prefs[k]} label={k} onChange={v=>{const n={...prefs,[k]:v};setPrefs(n);savePrefs(notify,n)}}/></div>)}
          <div className="pf-toggle"><span><b>Sign out of GrosGo</b><small>You can sign back in any time.</small></span><button className="button button-outline small-button" onClick={onLogout}><LogOut size={13}/> Log out</button></div></div>}
      </motion.section>
    </div>
  </div>;
}
