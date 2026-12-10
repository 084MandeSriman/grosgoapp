import { useState } from "react";
import { motion } from "motion/react";
import { Search } from "lucide-react";
import CatTile from "../components/ui/CatTile.jsx";
import FloatingFoods from "../components/ui/FloatingFoods.jsx";
import { CATEGORIES } from "../data/catalog.js";
import { PRODUCTS } from "../data/products.js";
import { EASE } from "../utils/helpers.js";

export default function CategoriesPage(){
  const [q,setQ]=useState("");
  const list=CATEGORIES.filter(c=>c.title.toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="wrap page-content cats-page">
    <section className="cats-hero">
      <FloatingFoods items={["🥕","🍅","🌶️","🥭","🍋","🥬"]}/>
      <div className="cats-hero-body">
        <motion.span className="eyebrow" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>EXPLORE THE PANTRY</motion.span>
        <motion.h1 initial={{opacity:0,y:24,filter:"blur(8px)"}} animate={{opacity:1,y:0,filter:"blur(0px)"}} transition={{duration:.8,ease:EASE}}>Shop by <em>category</em></motion.h1>
        <motion.p initial={{opacity:0}} animate={{opacity:1}} transition={{delay:.25}}>Pick an aisle and see everything we stock in it.</motion.p>
        <motion.label className="cats-search" initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{delay:.35}}><Search size={17}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search categories"/></motion.label>
        <motion.div className="cats-meta" initial={{opacity:0}} animate={{opacity:1}} transition={{delay:.5}}><span>{CATEGORIES.length} aisles</span><span>{PRODUCTS.length} products</span><span>Free delivery over £35</span></motion.div>
      </div>
    </section>
    {list.length?<div className="cats-bento">{list.map((c,i)=><CatTile key={c.slug} c={c} i={i} items={PRODUCTS.filter(p=>p.category===c.match)}/>)}</div>:<div className="empty-state"><span><Search size={28}/></span><h2>No category matches “{q}”.</h2><p>Try another word, like rice or spices.</p></div>}
  </div>;
}
