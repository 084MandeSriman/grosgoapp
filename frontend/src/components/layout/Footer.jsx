import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { api } from "../../api.js";

function StayUpdated(){
  const [email,setEmail]=useState("");const [done,setDone]=useState(false);const [err,setErr]=useState("");
  const submit=async e=>{e.preventDefault();if(!/^\S+@\S+\.\S+$/.test(email)){setErr("Please enter a valid email address.");return}setErr("");try{await api("/newsletter",{method:"POST",body:{email}});setDone(true)}catch(x){setErr(x.message)}};
  return <div className="wrap mobile-only stay-wrap"><form className="stay" onSubmit={submit} noValidate>
    <span className="stay-eyebrow">NEWSLETTER</span><h3>Stay Updated</h3><p>Fresh arrivals, deals and recipes, straight to your inbox.</p>
    {done?<div className="stay-done">✅ You are on the list. Welcome to GrosGo!</div>
    :<div className="stay-row"><input type="email" inputMode="email" autoComplete="email" placeholder="Your email address" value={email} onChange={e=>setEmail(e.target.value)} aria-label="Email address"/><button type="submit" className="button button-dark">Subscribe <ArrowRight size={15}/></button></div>}
    {err&&<small className="stay-err">{err}</small>}
  </form></div>;
}

export default function Footer(){
  return <footer className="footer"><StayUpdated/><div className="wrap footer-grid"><div className="footer-brand"><Link to="/" className="brand brand-light" aria-label="GrosGo home"><span className="brand-logo-card"><img className="brand-logo" src="/logo/logo-full.png" alt="GrosGo — Freshness Delivered Daily" draggable="false"/></span></Link><p>Premium South Asian groceries, handpicked for your kitchen and delivered with care.</p><div className="footer-social"><span>ig</span><span>f</span><span>in</span></div></div><div><h4>SHOP</h4><Link to="/best-sellers">Best Sellers</Link><Link to="/categories">All Groceries</Link><Link to="/deals">Deals & Offers</Link><Link to="/combos">Combos & Bags</Link></div><div><h4>CATEGORIES</h4>{[["Rice","rice"],["Millets & Pulses","millets"],["Oil & Ghee","oil-and-ghee"],["Spices & Masalas","spices"],["Atta & Flours","flours"]].map(([x,s])=><Link to={`/categories/${s}`} key={s}>{x}</Link>)}</div><div><h4>HELP & SUPPORT</h4><Link to="/about">Contact us</Link><Link to="/profile">My account</Link><Link to="/tracking">Track your order</Link><a href="mailto:hello@grosgo.co.uk">hello@grosgo.co.uk</a></div></div><div className="wrap footer-bottom"><span>© 2026 GrosGo. All rights reserved.</span><span>Designed with care for authentic South Asian communities.</span><span>Privacy · Terms</span></div></footer>;
}
