import { motion } from "motion/react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import FloatingFoods from "./FloatingFoods.jsx";
import { hideBroken, EASE } from "../../utils/helpers.js";

export default function CollectionHero({backTo,backLabel,eyebrow,title,copy,image,icon,foods,stats=[],children}){
  return <section className="collection-hero">
    <motion.img className="collection-hero-img" src={image} alt="" onError={hideBroken} initial={{scale:1.2,opacity:0}} animate={{scale:1,opacity:1}} transition={{duration:1.3,ease:EASE}}/>
    <div className="collection-hero-shade"/>
    <FloatingFoods items={foods}/>
    <div className="collection-hero-body">
      <Link to={backTo} className="collection-back"><ArrowLeft size={15}/> {backLabel}</Link>
      <motion.span className="collection-icon" initial={{scale:0,rotate:-50}} animate={{scale:1,rotate:0}} transition={{type:"spring",stiffness:220,damping:13,delay:.2}}>{icon}</motion.span>
      {eyebrow && <motion.span className="eyebrow" initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:.25,duration:.5}}>{eyebrow}</motion.span>}
      <motion.h1 initial={{opacity:0,y:26,filter:"blur(8px)"}} animate={{opacity:1,y:0,filter:"blur(0px)"}} transition={{delay:.3,duration:.8,ease:EASE}}>{title}</motion.h1>
      {copy && <motion.p initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{delay:.42,duration:.7,ease:EASE}}>{copy}</motion.p>}
      {stats.length>0&&<motion.div className="collection-stats" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:.52,duration:.6}}>{stats.map(s=><span key={s}>{s}</span>)}</motion.div>}
      {children}
    </div>
  </section>;
}
