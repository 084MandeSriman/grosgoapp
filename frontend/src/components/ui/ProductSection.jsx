import { useMemo, useState } from "react";
import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import ProductCard from "./ProductCard.jsx";

export default function ProductSection({products,cart,add,decrement,onAdd,heading,eyebrow="PRODUCTS",badgeFor}){
  const [sort,setSort]=useState("popular");const [query,setQuery]=useState("");
  const list=useMemo(()=>{const p=products.filter(x=>x.name.toLowerCase().includes(query.toLowerCase()));if(sort==="low")p.sort((a,b)=>a.price-b.price);else if(sort==="high")p.sort((a,b)=>b.price-a.price);else p.sort((a,b)=>b.popularity-a.popularity);return p},[products,sort,query]);
  return <section className="collection-products">
    <div className="collection-products-head"><div><span className="eyebrow">{eyebrow}</span><h2>{heading}</h2></div>
      <div className="sort-search"><label className="listing-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a product"/></label><label className="sort-select"><SlidersHorizontal size={15}/><select value={sort} onChange={e=>setSort(e.target.value)}><option value="popular">Sort: Popularity</option><option value="low">Price: Low to high</option><option value="high">Price: High to low</option></select><ChevronDown size={14}/></label></div>
    </div>
    <div className="listing-count">{list.length} {list.length===1?"product":"products"} <span>Tap ADD and watch it fly to your basket</span></div>
    {list.length?<div className="product-grid listing-grid">{list.map((p,i)=><ProductCard key={p.id} product={p} qty={cart[p.id]||0} onAdd={onAdd} onMinus={decrement} onPlus={add} index={i} badge={badgeFor?.(p)}/>)}</div>:<div className="empty-state"><span><Search size={28}/></span><h2>Nothing matches “{query}”.</h2><p>Try a different word or clear the search.</p></div>}
  </section>;
}
