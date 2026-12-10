import { useRef, useState } from "react";
import { motion } from "motion/react";
import { useParams } from "react-router-dom";
import { Check, ShoppingBag } from "lucide-react";
import ChipRail from "../components/ui/ChipRail.jsx";
import CollectionHero from "../components/ui/CollectionHero.jsx";
import NotFound from "../components/ui/NotFound.jsx";
import ProductSection from "../components/ui/ProductSection.jsx";
import { COMBOS, productById, bundleTotal, bundleCount } from "../data/catalog.js";
import { money } from "../utils/helpers.js";

export default function ComboPage({cart,add,decrement,onAdd,onBundle}){
  const {slug}=useParams(); const c=COMBOS.find(x=>x.slug===slug);
  const heroRef=useRef(null); const btnRef=useRef(null); const [added,setAdded]=useState(false);
  if(!c)return <NotFound to="/combos" label="All combos"/>;
  const products=c.items.map(([id])=>productById(id));
  const qtyIn=(id)=>c.items.find(([i])=>i===id)?.[1]||1;
  const addAll=()=>{onBundle(c.items,heroRef.current?.querySelector("img"),c.name,btnRef.current);setAdded(true);setTimeout(()=>setAdded(false),1800)};
  return <div className="wrap page-content collection-page">
    <div ref={heroRef}><CollectionHero backTo="/combos" backLabel="All combos" eyebrow="CURATED BUNDLE" title={c.name} copy={c.copy} image={c.image} icon={c.icon} foods={c.foods} stats={[`${bundleCount(c)} items`,`${products.length} products`]}>
      <div className="bundle-actions"><div className="bundle-total"><small>BUNDLE TOTAL</small><b>{money(bundleTotal(c))}</b></div><motion.button ref={btnRef} className={`button button-cream bundle-add ${added?"is-added":""}`} whileTap={{scale:.95}} onClick={addAll}>{added?<><Check size={16}/> Added to basket</>:<><ShoppingBag size={16}/> Add whole bundle</>}</motion.button></div>
    </CollectionHero></div>
    <ProductSection key={c.slug} products={products} cart={cart} add={add} decrement={decrement} onAdd={onAdd} heading="What’s inside" eyebrow="INSIDE THE BAG" badgeFor={(p)=>`×${qtyIn(p.id)} IN BUNDLE`}/>
    <ChipRail title="More bundles" items={COMBOS.map(x=>({slug:x.slug,icon:x.icon,label:x.name}))} base="/combos" current={c.slug}/>
  </div>;
}
