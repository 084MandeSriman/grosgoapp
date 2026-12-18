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
  return <div className="wrap page-content category-view">
    <style>{categoryStyles}</style>
    <header className="category-cover">
      <div>
        <Link to="/collections"><ArrowLeft size={16} aria-hidden="true" /> All collections</Link>
        <h1>{cat.title}</h1>
      </div>
      <div className="category-picture" aria-hidden="true">
        {cat.image && <img src={cat.image} alt="" onError={event => { event.currentTarget.hidden = true; }} />}
        <span>{cat.icon}</span>
      </div>
    </header>
    {products.length ? <ProductSection collectionSort key={cat.slug} products={products} cart={cart} add={add} decrement={decrement} onAdd={onAdd} heading="Products"/>
      : <div className="empty-state"><h2>No products available in this collection</h2></div>}
  </div>;
}

const categoryStyles = `
.page-content.category-view { padding-top:4px; }
.category-cover {
  display:grid; grid-template-columns:minmax(0,1fr) clamp(80px,23vw,96px);
  gap:10px; align-items:center;
}
.category-cover a {
  display:inline-flex; min-height:44px; align-items:center; gap:6px;
  color:#416236; font-size:13px; font-weight:700;
}
.category-cover h1 {
  font-size:clamp(24px,6.8vw,34px); font-weight:800; color:#263a1f; margin:0;
  line-height:1.09; letter-spacing:-.04em; overflow-wrap:anywhere;
}
.category-cover h1::after {
  content:""; display:block; width:40px; height:3px; margin-top:6px;
  border-radius:6px; background:#f08a24;
}
.category-picture {
  display:grid; place-items:center; aspect-ratio:1; width:100%; min-width:0;
  font-size:52px; mix-blend-mode:multiply;
}
.category-picture img {
  width:100%; height:100%; object-fit:contain; filter:brightness(1.1);
  mask-image:radial-gradient(ellipse closest-side,#000 80%,transparent 100%);
}
.category-picture img:not([hidden]) + span { display:none; }
.category-view .collection-products-head { margin:10px 0 0; align-items:center; gap:12px; }
.category-view .collection-products-head h2 { font-size:21px; letter-spacing:-.035em; }
.category-view .sort-search { flex-direction:row; gap:9px; min-width:0; }
.category-view .listing-search,.category-view .sort-select {
  border:1px solid #e4dcc3; background:white; border-radius:24px; height:48px;
  color:#3f6b3a; box-shadow:0 4px 12px #23422309;
}
.category-view .listing-search { min-width:0; max-width:none; padding:0 16px; gap:10px; }
.category-view .listing-search input { font-size:16px; min-width:0; color:#1f3a1d; }
.category-view .listing-search svg { width:19px; height:19px; flex:none; }
.category-view .sort-select select { font-size:14px; cursor:pointer; }
.category-view .sort-search label:focus-within { border-color:#3f6b3a; box-shadow:0 0 0 3px #3f6b3a22; }
.category-view .listing-count { margin:14px 0; font-size:13px; }
.category-view .collection-sort { display:none; }
@media(max-width:760px) {
  .category-view .collection-products-head h2 { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
  .category-view .collection-products-head .sort-search { max-width:none; }
  .category-view .sort-select { display:none; }
  .category-view .collection-sort { display:block; position:relative; flex:none; z-index:10; }
  .collection-sort summary {
    position:relative; display:grid; place-items:center; width:48px; height:48px;
    cursor:pointer; background:#3f6b3a; border-radius:50%; color:white; list-style:none;
  }
  .collection-sort summary::-webkit-details-marker { display:none; }
  .collection-sort summary[data-filtered=true]::after {
    content:""; position:absolute; top:5px; right:5px; width:9px; height:9px; border-radius:50%; background:#ffc158;
  }
  .collection-sort > div {
    position:absolute; right:0; top:calc(100% + 6px); width:min(210px, 100vw - 32px);
    background:white; padding:6px; border:1px solid #e4dcc3; border-radius:16px;
    box-shadow:0 10px 26px #263a1f30;
  }
  .collection-sort button {
    display:flex; align-items:center; justify-content:space-between; width:100%; min-height:44px;
    background:none; color:#263a1f; border:none; border-radius:10px; padding:0 12px; font-size:14px;
  }
  .collection-sort button[aria-pressed=true] { background:#e7f0df; font-weight:700; }
}
@media(min-width:761px) {
  .category-cover { grid-template-columns:max-content 112px; gap:28px; padding-top:6px; }
}
@media(prefers-reduced-motion:no-preference) {
  .category-picture { animation:category-arrive .55s cubic-bezier(.22,1.18,.36,1) backwards; }
  @keyframes category-arrive { from { opacity:0; transform:translateX(14px) rotate(6deg) scale(.92); } }
}
`;
