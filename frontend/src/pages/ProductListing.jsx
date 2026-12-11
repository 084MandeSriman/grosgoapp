import { useMemo, useState } from "react";
import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import ProductTile from "../components/ui/ProductTile.jsx";
import { PRODUCTS, bestSellerProducts, onePoundProducts, sortByPopularity } from "../data/products.js";

export default function ProductListing({cart,add,decrement,onAdd,collection: pageCollection}){
 const params = new URLSearchParams(window.location.search);
 const collection = pageCollection ?? params.get("collection");
 const title = collection === "best-sellers" ? "Best sellers" : collection === "under-1" ? "£1 or less" : "All products";
 const [sort, setSort] = useState("popular");
 const [filter, setFilter] = useState("All");
 const [query, setQuery] = useState(params.get("search") || "");
 const categories=["All","Rice","Millets & Pulses","Oil & Ghee","Snacks & Cooldrinks","Flours","Mix & Munch","Fresh Produce","Spices","Pantry"];
 const filtered = useMemo(() => {
   const source = collection === "best-sellers" ? bestSellerProducts(PRODUCTS)
     : collection === "under-1" ? onePoundProducts(PRODUCTS) : PRODUCTS;
   const matches = source.filter((product) =>
     (filter === "All" || product.category.toLowerCase().includes(filter.toLowerCase())) &&
     product.name.toLowerCase().includes(query.toLowerCase()));
   if (sort === "low") return matches.sort((a, b) => a.price - b.price);
   if (sort === "high") return matches.sort((a, b) => b.price - a.price);
   return matches.sort(sortByPopularity);
 }, [collection, filter, query, sort]);
 return (
   <div className="wrap page-content">
     <div className="page-intro"><h1>{title}</h1></div>
     <div className="listing-tools">
       <div className="category-rail">
         {categories.map((category) => (
           <button key={category} className={filter === category ? "selected" : ""} onClick={() => setFilter(category)}>
             {category}
           </button>
         ))}
       </div>
       <div className="sort-search">
         <label className="listing-search">
           <Search size={16} />
           <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a product" />
         </label>
         <label className="sort-select">
           <SlidersHorizontal size={15} />
           <select value={sort} onChange={(event) => setSort(event.target.value)}>
             <option value="popular">Sort: Popularity</option>
             <option value="low">Price: Low to high</option>
             <option value="high">Price: High to low</option>
           </select>
           <ChevronDown size={14} />
         </label>
       </div>
     </div>
     <div className="listing-count">{filtered.length} {filtered.length === 1 ? "product" : "products"}</div>
     <div className="compact-product-grid">
       {filtered.map((product) => (
         <ProductTile key={product.id} p={product} qty={cart[product.id] || 0}
           add={add} decrement={decrement} onAdd={onAdd ?? ((id) => add(id))} />
       ))}
     </div>
   </div>
 );
}
