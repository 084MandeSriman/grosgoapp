import { useRef } from "react";
import { motion } from "motion/react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { CAT_TINT } from "../../data/catalog.js";
import { hideBroken, EASE } from "../../utils/helpers.js";
import { isPhone, openCategory } from "./CategorySheet.jsx";

export default function CatTile({c,i,big,items}){
  const linkRef=useRef(null);
  const tint=CAT_TINT[c.slug]||["#fbf1d7","#b8d4af"];
  const move=e=>{const el=linkRef.current;if(!el)return;const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;el.style.setProperty("--rx",`${((.5-y)*7).toFixed(2)}deg`);el.style.setProperty("--ry",`${((x-.5)*9).toFixed(2)}deg`);el.style.setProperty("--mx",`${(x*100).toFixed(1)}%`);el.style.setProperty("--my",`${(y*100).toFixed(1)}%`)};
  const leave=()=>{const el=linkRef.current;if(!el)return;el.style.setProperty("--rx","0deg");el.style.setProperty("--ry","0deg")};
  return <motion.div className={`ct ${big?"big":""}`} initial={{opacity:0,y:44}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.15}} transition={{duration:.65,delay:(i%3)*.09,ease:EASE}}>
    <Link ref={linkRef} to={`/collections/${c.slug}`} className="ct-link" onClick={e=>{if(isPhone()){e.preventDefault();openCategory(c.slug)}}} style={{background:`linear-gradient(135deg,${tint[0]},${tint[1]})`}} onMouseMove={move} onMouseLeave={leave}>
      <span className="ct-emoji-bg">{c.icon}</span>
      <img src={c.image} alt="" onError={hideBroken}/>
      <span className="ct-shade"/><span className="ct-glare"/>
      <span className="ct-count">{items.length} items</span>
      <div className="ct-panel">
        <span className="ct-chip" style={{background:`linear-gradient(135deg,${tint[0]},${tint[1]})`}}>{c.icon}</span>
        <div className="ct-text"><h2>{c.title}</h2><p>{c.sub}</p><div className="ct-names">{items.slice(0,3).map(p=><i key={p.id}>{p.name}</i>)}</div></div>
        <span className="ct-go"><ArrowRight size={17}/></span>
      </div>
    </Link>
  </motion.div>;
}
