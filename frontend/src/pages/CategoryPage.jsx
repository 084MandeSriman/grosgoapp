import { useParams } from "react-router-dom";
import ChipRail from "../components/ui/ChipRail.jsx";
import CollectionHero from "../components/ui/CollectionHero.jsx";
import NotFound from "../components/ui/NotFound.jsx";
import ProductSection from "../components/ui/ProductSection.jsx";
import { CATEGORIES } from "../data/catalog.js";
import { PRODUCTS } from "../data/products.js";

export default function CategoryPage({cart,add,decrement,onAdd}){
  const {slug}=useParams(); const cat=CATEGORIES.find(c=>c.slug===slug);
  if(!cat)return <NotFound to="/categories" label="All categories"/>;
  const products=PRODUCTS.filter(p=>p.category===cat.match);
  return <div className="wrap page-content collection-page">
    <CollectionHero backTo="/categories" backLabel="All categories" eyebrow={cat.sub.toUpperCase()} title={cat.title} copy={cat.blurb} image={cat.image} icon={cat.icon} foods={cat.foods} stats={[`${products.length} products`,"Freshly stocked"]}/>
    <ProductSection key={cat.slug} products={products} cart={cart} add={add} decrement={decrement} onAdd={onAdd} heading={`Shop ${cat.title}`} eyebrow="IN THIS CATEGORY"/>
    <ChipRail title="Keep exploring" items={CATEGORIES.map(c=>({slug:c.slug,icon:c.icon,label:c.title}))} base="/categories" current={cat.slug}/>
  </div>;
}
