import { storefrontSettings, policyTitles } from "../../data/storeSettings.js";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { api } from "../../api.js";
import { CATEGORIES } from "../../data/catalog.js";
import "./Footer.css";

function StayUpdated(){
  const [email,setEmail]=useState("");const [done,setDone]=useState(false);const [err,setErr]=useState("");
  const submit=async e=>{e.preventDefault();if(!/^\S+@\S+\.\S+$/.test(email)){setErr("Please enter a valid email address.");return}setErr("");try{await api("/newsletter",{method:"POST",body:{email}});setDone(true)}catch(x){setErr(x.message)}};
  return <div className="wrap mobile-only stay-wrap"><form className="stay" onSubmit={submit} noValidate>
    <h3>Newsletter</h3>
    {done?<div className="stay-done">✅ You are on the list. Welcome to GrosGo!</div>
    :<div className="stay-row"><input type="email" inputMode="email" autoComplete="email" placeholder="Your email address" value={email} onChange={e=>setEmail(e.target.value)} aria-label="Email address"/><button type="submit" className="button button-dark">Subscribe <ArrowRight size={15}/></button></div>}
    {err&&<small className="stay-err">{err}</small>}
  </form></div>;
}

const FOOTER_CATEGORIES = ["rice", "millets", "oil-and-ghee", "spices", "flours"];

export default function Footer() {
  const { general, policies } = storefrontSettings;
  const categories = FOOTER_CATEGORIES.map((slug) => CATEGORIES.find((category) => category.slug === slug)).filter(Boolean);
  return (
    <footer className="footer store-footer">
      <StayUpdated />
      <div className="wrap footer-content">
        <Link to="/" className="footer-home brand-logo-card" aria-label="GrosGo home">
          <img className="brand-logo" src="/logo/logo-full.png" alt="GrosGo — Freshness Delivered Daily" draggable="false" />
        </Link>
        <nav className="footer-group" aria-labelledby="footer-shop">
          <h2 id="footer-shop">Shop</h2>
          <Link to="/all-products">All products</Link>
          <Link to="/collections">Collections</Link>
          <Link to="/deals">Deals & offers</Link>
          <Link to="/combos">Combos & bags</Link>
        </nav>
        {categories.length > 0 && (
          <nav className="footer-group" aria-labelledby="footer-categories">
            <h2 id="footer-categories">Collections</h2>
            {categories.map(({ slug, title }) => <Link to={`/collections/${slug}`} key={slug}>{title}</Link>)}
          </nav>
        )}
        <nav className="footer-group footer-support" aria-labelledby="footer-support">
          <h2 id="footer-support">Help & support</h2>
          <Link to="/profile">My account</Link>
          <Link to="/tracking">Track your order</Link>
          {storefrontSettings.storefrontLocations?.length > 0 && <Link to="/store-locations">Store locations</Link>}
          <a href={"mailto:" + general.supportEmail}>{general.supportEmail}</a>
        </nav>
      </div>
      <div className="wrap footer-bottom">
        <span>© 2026 {general.name}. All rights reserved.</span>
        <nav aria-label="Store policies">{Object.entries(policyTitles).filter(([key]) => policies[key]).map(([key, title]) => <Link key={key} to={"/policies/" + key}>{title}</Link>)}</nav>
      </div>
    </footer>
  );
}
