import { useMemo, useState } from "react";
import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import ProductTile from "./ProductTile.jsx";

export default function ProductSection({products,cart,add,decrement,onAdd,heading,bundleQuantity}){
  const [sort,setSort]=useState("popular");const [query,setQuery]=useState("");
  const list=useMemo(()=>{const p=products.filter(x=>x.name.toLowerCase().includes(query.toLowerCase()));if(sort==="low")p.sort((a,b)=>a.price-b.price);else if(sort==="high")p.sort((a,b)=>b.price-a.price);else p.sort((a,b)=>b.popularity-a.popularity);return p},[products,sort,query]);
  return <section className="collection-products">
    <div className="collection-products-head"><h2>{heading}</h2>
      <div className="sort-search"><label className="listing-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a product"/></label><label className="sort-select"><SlidersHorizontal size={15}/><select value={sort} onChange={e=>setSort(e.target.value)}><option value="popular">Sort: Popularity</option><option value="low">Price: Low to high</option><option value="high">Price: High to low</option></select><ChevronDown size={14}/></label></div>
    </div>
    <div className="listing-count">{list.length} {list.length===1?"product":"products"}</div>
    {list.length ? (
      <div className="compact-product-grid">
        {list.map((product) => (
          <ProductTile key={product.id} p={product} qty={cart[product.id] || 0}
            add={add} decrement={decrement} onAdd={onAdd} bundleQuantity={bundleQuantity?.(product.id)} />
        ))}
      </div>
    ) : <div className="empty-state"><span><Search size={28}/></span><h2>Nothing matches “{query}”.</h2><p>Try a different word or clear the search.</p></div>}
  </section>;
}
