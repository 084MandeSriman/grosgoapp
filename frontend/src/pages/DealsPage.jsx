import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import DealTimer from "../components/ui/DealTimer.jsx";
import Reveal from "../components/ui/Reveal.jsx";
import { DEALS } from "../data/catalog.js";
import { PRODUCTS } from "../data/products.js";
import { hideBroken } from "../utils/helpers.js";

export default function DealsPage(){
  return <div className="wrap page-content"><div className="page-intro"><span className="eyebrow">GOOD THINGS, BETTER VALUE</span><h1>Deals & offers</h1><p>Little treats and pantry essentials at prices worth coming back for.</p></div><DealTimer light/><div className="deal-grid">{DEALS.map((d,i)=>{const n=PRODUCTS.filter(d.pick).length;return <Reveal key={d.slug} delay={i*.07}><Link to={`/deals/${d.slug}`} className={`deal-card ${d.tone}`}><img src={d.image} alt="" onError={hideBroken}/><div><span>GROSGO SPECIAL</span><h2>{d.title}</h2><p>{d.sub} · {n} products</p><b>Explore offers <ArrowRight size={15}/></b></div></Link></Reveal>})}</div></div>;
}
