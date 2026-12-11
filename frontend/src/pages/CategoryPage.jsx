import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import NotFound from "../components/ui/NotFound.jsx";
import ProductSection from "../components/ui/ProductSection.jsx";
import { CATEGORIES } from "../data/catalog.js";
import { PRODUCTS } from "../data/products.js";

export default function CategoryPage({cart,add,decrement,onAdd}){
  const {slug}=useParams(); const cat=CATEGORIES.find(c=>c.slug===slug);
  if(!cat)return <NotFound to="/categories" label="All categories"/>;
  const products=PRODUCTS.filter(p=>p.category===cat.match);
  return <div className="wrap page-content">
    <div className="page-intro">
      <Link to="/categories" className="text-link"><ArrowLeft size={16} aria-hidden="true" /> All categories</Link>
      <h1>{cat.title}</h1>
    </div>
    <ProductSection key={cat.slug} products={products} cart={cart} add={add} decrement={decrement} onAdd={onAdd} heading="Products"/>
  </div>;
}
