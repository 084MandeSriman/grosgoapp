import { Link } from "react-router-dom";
import Reveal from "./Reveal.jsx";

export default function ChipRail({title,items,base,current}){
  return <Reveal><div className="chip-rail-block"><h3>{title}</h3><div className="cat-chips">{items.map(x=><Link key={x.slug} to={`${base}/${x.slug}`} className={`cat-chip ${x.slug===current?"current":""}`}><span>{x.icon}</span>{x.label}</Link>)}</div></div></Reveal>;
}
