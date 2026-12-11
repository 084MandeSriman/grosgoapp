import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import NotFound from "../components/ui/NotFound.jsx";
import ProductSection from "../components/ui/ProductSection.jsx";
import { DEALS } from "../data/catalog.js";
import { PRODUCTS } from "../data/products.js";

export default function DealPage({cart,add,decrement,onAdd}){
  const {slug}=useParams(); const d=DEALS.find(x=>x.slug===slug);
  if(!d)return <NotFound to="/deals" label="All deals"/>;
  const products=PRODUCTS.filter(d.pick);
  return <div className="wrap page-content">
    <header className="page-intro">
      <Link to="/deals" className="text-link"><ArrowLeft size={16} aria-hidden="true" /> All deals</Link>
      <h1>{d.title}</h1>
      {d.copy && <p>{d.copy}</p>}
    </header>
    {products.length
      ? <ProductSection key={d.slug} products={products} cart={cart} add={add} decrement={decrement} onAdd={onAdd} heading="Products"/>
      : <div className="empty-state"><h2>No products available in this deal</h2></div>}
  </div>;
}
