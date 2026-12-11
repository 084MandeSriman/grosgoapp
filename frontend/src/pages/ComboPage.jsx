import { useRef, useState } from "react";
import { motion } from "motion/react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, ShoppingBag } from "lucide-react";
import NotFound from "../components/ui/NotFound.jsx";
import ProductSection from "../components/ui/ProductSection.jsx";
import { COMBOS, productById, bundleTotal, bundleCount } from "../data/catalog.js";
import { money } from "../utils/helpers.js";

export default function ComboPage({cart,add,decrement,onAdd,onBundle}){
  const {slug}=useParams(); const c=COMBOS.find(x=>x.slug===slug);
  const productsRef=useRef(null); const btnRef=useRef(null); const [added,setAdded]=useState(false);
  if(!c)return <NotFound to="/combos" label="All combos"/>;
  const products=c.items.map(([id])=>productById(id));
  const qtyIn=(id)=>c.items.find(([i])=>i===id)?.[1]||1;
  const addAll=()=>{onBundle(c.items,productsRef.current?.querySelector(".home-product-photo img, .home-product-photo .art-tile"),c.name,btnRef.current);setAdded(true);setTimeout(()=>setAdded(false),1800)};
  const count = bundleCount(c);
  return <div className="wrap page-content">
    <header className="page-intro">
      <Link to="/combos" className="text-link"><ArrowLeft size={16} aria-hidden="true" /> All combos</Link>
      <h1>{c.name}</h1>
      {c.copy && <p>{c.copy}</p>}
      <div className="bundle-actions">
        <div className="bundle-total"><small>Bundle total · {count} {count === 1 ? "item" : "items"}</small><b>{money(bundleTotal(c))}</b></div>
        <motion.button ref={btnRef} type="button" className={`button button-dark bundle-add ${added ? "is-added" : ""}`} whileTap={{scale:.95}} onClick={addAll}>
          {added ? <><Check size={16} /> Added to basket</> : <><ShoppingBag size={16} /> Add whole bundle</>}
        </motion.button>
      </div>
    </header>
    <div ref={productsRef}>
      <ProductSection key={c.slug} products={products} cart={cart} add={add} decrement={decrement} onAdd={onAdd} heading="What’s inside" bundleQuantity={qtyIn}/>
    </div>
  </div>;
}
