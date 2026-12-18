import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import ProductTile from "./ProductTile.jsx";

const options = [
  ["popular", "Sort: Popularity"],
  ["low", "Price: Low to high"],
  ["high", "Price: High to low"],
];

function CollectionSort({ sort, setSort }) {
  const panel = useRef(null);
  useEffect(() => {
    function closeOutside(event) {
      if (panel.current?.open && !panel.current.contains(event.target)) panel.current.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, []);

  function close() {
    panel.current.open = false;
    panel.current.querySelector("summary").focus({ preventScroll: true });
  }

  return <details className="collection-sort" ref={panel} onKeyDown={event => {
    if (event.key === "Escape") close();
  }}>
    <summary aria-label="Sort products" data-filtered={sort !== "popular"}>
      <SlidersHorizontal size={20} />
    </summary>
    <div role="group" aria-label="Sort by">
      {options.map(([value, label]) => (
        <button key={value} type="button" aria-pressed={sort === value}
          onClick={() => { setSort(value); close(); }}>
          {label}{sort === value && <Check size={16} aria-hidden="true" />}
        </button>
      ))}
    </div>
  </details>;
}

export default function ProductSection({products,cart,add,decrement,onAdd,heading,bundleQuantity,collectionSort=false}){
  const [sort,setSort]=useState("popular");const [query,setQuery]=useState("");
  const list=useMemo(()=>{const p=products.filter(x=>x.name.toLowerCase().includes(query.toLowerCase()));if(sort==="low")p.sort((a,b)=>a.price-b.price);else if(sort==="high")p.sort((a,b)=>b.price-a.price);else p.sort((a,b)=>b.popularity-a.popularity);return p},[products,sort,query]);
  return <section className="collection-products">
    <div className="collection-products-head"><h2>{heading}</h2>
      <div className="sort-search">
        <label className="listing-search"><Search size={16}/><input aria-label="Find a product" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a product"/></label>
        {collectionSort && <CollectionSort sort={sort} setSort={setSort} />}
        <label className="sort-select"><SlidersHorizontal size={15}/>
          <select aria-label="Sort products" value={sort} onChange={e=>setSort(e.target.value)}>
            {options.map(([value,label]) => <option key={value} value={value}>{label}</option>)}
          </select><ChevronDown size={14}/>
        </label>
      </div>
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
