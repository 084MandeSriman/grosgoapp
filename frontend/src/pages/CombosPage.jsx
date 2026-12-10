import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import Reveal from "../components/ui/Reveal.jsx";
import { COMBOS, bundleTotal, bundleCount } from "../data/catalog.js";
import { money, hideBroken } from "../utils/helpers.js";

export default function CombosPage(){
  return <div className="wrap page-content"><div className="page-intro"><span className="eyebrow">A LITTLE MORE THOUGHTFUL</span><h1>Combos & grocery bags</h1><p>Ready-made bundles for well-stocked cupboards and happy kitchens.</p></div><div className="combo-grid">{COMBOS.map((x,i)=><Reveal key={x.slug} delay={i*.07}><Link to={`/combos/${x.slug}`} className="combo-card"><div className="combo-photo"><img src={x.image} alt="" onError={hideBroken}/></div><div><span className="eyebrow">CURATED BUNDLE · {bundleCount(x)} ITEMS</span><h2>{x.name}</h2><p>{x.short}</p><div className="combo-bottom"><b>{money(bundleTotal(x))}</b><span className="round-arrow"><ArrowRight size={16}/></span></div></div></Link></Reveal>)}</div></div>;
}
