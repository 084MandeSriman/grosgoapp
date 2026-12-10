import { useParams } from "react-router-dom";
import ChipRail from "../components/ui/ChipRail.jsx";
import CollectionHero from "../components/ui/CollectionHero.jsx";
import DealTimer from "../components/ui/DealTimer.jsx";
import NotFound from "../components/ui/NotFound.jsx";
import ProductSection from "../components/ui/ProductSection.jsx";
import { DEALS } from "../data/catalog.js";
import { PRODUCTS } from "../data/products.js";

export default function DealPage({cart,add,decrement,onAdd}){
  const {slug}=useParams(); const d=DEALS.find(x=>x.slug===slug);
  if(!d)return <NotFound to="/deals" label="All deals"/>;
  const products=PRODUCTS.filter(d.pick);
  return <div className="wrap page-content collection-page">
    <CollectionHero backTo="/deals" backLabel="All deals" eyebrow={d.eyebrow} title={d.title} copy={d.copy} image={d.image} icon={d.icon} foods={d.foods} stats={[`${products.length} products`]}><DealTimer/></CollectionHero>
    <ProductSection key={d.slug} products={products} cart={cart} add={add} decrement={decrement} onAdd={onAdd} heading={d.title} eyebrow="IN THIS OFFER" badgeFor={()=>d.badge}/>
    <ChipRail title="More offers" items={DEALS.map(x=>({slug:x.slug,icon:x.icon,label:x.title}))} base="/deals" current={d.slug}/>
  </div>;
}
