import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import NotFound from "../components/ui/NotFound.jsx";
import ProductSection from "../components/ui/ProductSection.jsx";
import { CATEGORIES, productsForCollection } from "../data/catalog.js";

export default function CategoryPage({cart,add,decrement,onAdd}){
  const {slug}=useParams(); const cat=CATEGORIES.find(c=>c.slug===slug);
  useEffect(() => {
    if (!cat) return;
    const title = document.title;
    document.title = cat.seoTitle || `${cat.title} | GrosGo`;
    const content = cat.seoDescription || cat.blurb;
    const existing = document.querySelector('meta[name="description"]');
    const previous = existing?.content;
    const meta = existing || document.createElement("meta");
    if (content) {
      meta.name = "description";
      meta.content = content;
      if (!existing) document.head.append(meta);
    }
    return () => {
      document.title = title;
      if (content && existing) existing.content = previous;
      else if (content) meta.remove();
    };
  }, [cat]);
  if(!cat)return <NotFound to="/collections" label="All collections"/>;
  const products=productsForCollection(cat);
  return <div className="wrap page-content">
    <div className="page-intro">
      <Link to="/collections" className="text-link"><ArrowLeft size={16} aria-hidden="true" /> All collections</Link>
      <h1>{cat.title}</h1>
      {cat.blurb && <p>{cat.blurb}</p>}
    </div>
    {products.length ? <ProductSection key={cat.slug} products={products} cart={cart} add={add} decrement={decrement} onAdd={onAdd} heading="Products"/>
      : <div className="empty-state"><h2>No products available in this collection</h2></div>}
  </div>;
}
