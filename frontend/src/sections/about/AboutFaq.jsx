import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router-dom";
import { ArrowRight, Plus } from "lucide-react";
import Reveal from "../../components/ui/Reveal.jsx";
import { ABOUT_FAQ } from "../../data/about.js";
import { EASE } from "../../utils/helpers.js";

export default function AboutFaq(){
  const [open,setOpen]=useState(0);
  return <Reveal><section className="ab-faq">
    <div className="ab-faq-intro"><span className="eyebrow">GOOD TO KNOW</span><h2>Questions, answered</h2><p>A few quick answers before you fill your basket.</p><Link to="/best-sellers" className="button button-dark">Start shopping <ArrowRight size={16}/></Link></div>
    <div className="ab-faq-list">{ABOUT_FAQ.map((f,i)=><div key={f.q} className={`ab-faq-item ${open===i?"open":""}`}>
      <button onClick={()=>setOpen(open===i?-1:i)} aria-expanded={open===i}><span>{f.q}</span><i><Plus size={16}/></i></button>
      <AnimatePresence initial={false}>{open===i&&<motion.div className="ab-faq-a" initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}} transition={{duration:.35,ease:EASE}}><p>{f.a}</p></motion.div>}</AnimatePresence>
    </div>)}</div>
  </section></Reveal>;
}
