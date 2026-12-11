import { motion } from "motion/react";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import FloatingFoods from "../components/ui/FloatingFoods.jsx";
import Reveal from "../components/ui/Reveal.jsx";
import SectionTitle from "../components/ui/SectionTitle.jsx";
import { ABOUT_VALUES } from "../data/about.js";
import AboutFaq from "../sections/about/AboutFaq.jsx";
import { img, hideBroken, EASE } from "../utils/helpers.js";

export default function AboutPage(){
  return <div className="wrap page-content about-page">
    <section className="ab-hero">
      <FloatingFoods items={["🥕","🍅","🌶️","🥭","🍋","🥬"]}/>
      <div className="ab-hero-text">
        <motion.h1 initial={{opacity:0,y:26,filter:"blur(8px)"}} animate={{opacity:1,y:0,filter:"blur(0px)"}} transition={{duration:.8,ease:EASE}}>Good food has a way of bringing us <em>home.</em></motion.h1>
        <motion.p initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{delay:.25,duration:.6}}>GrosGo is built around the ingredients, flavours and little rituals that make a kitchen feel like your own.</motion.p>
        <motion.div className="ab-hero-btns" initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{delay:.4,duration:.6}}>
          <Link to="/best-sellers" className="button button-dark">Shop best sellers <ArrowRight size={16}/></Link>
          <Link to="/categories" className="button button-outline">Browse categories</Link>
        </motion.div>
      </div>
      <div className="ab-hero-art">
        <motion.div className="ab-photo" initial={{opacity:0,scale:.9,rotate:-3}} animate={{opacity:1,scale:1,rotate:0}} transition={{duration:.9,ease:EASE}}><img src={img("photo-1547592180-85f173990554",1200)} alt="A table full of fresh food" onError={hideBroken}/></motion.div>
      </div>
    </section>
    <section className="ab-story">
<Reveal><div className="ab-polaroids">{[{e:"🍅",c:"Fresh",t:["#fcf4dd","#f9b793"],k:"p1"},{e:"🌾",c:"Pantry",t:["#fbedc8","#f79967"],k:"p2"},{e:"🌶️",c:"Spiced",t:["#f9edcc","#9ec491"],k:"p3"}].map(p=><div key={p.k} className={`ab-polaroid ${p.k}`}><div className="ab-polaroid-art" style={{background:`linear-gradient(135deg,${p.t[0]},${p.t[1]})`}}><span>{p.e}</span></div><b>{p.c}</b></div>)}<span className="ab-spark s1">✨</span><span className="ab-spark s2">🍋</span><span className="ab-spark s3">🥕</span></div></Reveal>      <Reveal delay={.1}><div className="ab-story-text"><h2>Everything for a kitchen that feels like home</h2><p>We bring together the rice, dals, spices, oils and fresh produce that South Asian kitchens rely on, in one easy place.</p><p>Every aisle is organised so you can find what you need quickly, and every order is packed with care.</p><div className="ab-ticks">{["Pantry staples you can trust","Fresh produce picked with care","Simple, secure checkout"].map(t=><span key={t}><Check size={15}/>{t}</span>)}</div></div></Reveal>
    </section>

    <section className="ab-values-wrap">
      <SectionTitle title="Our promise to your kitchen"/>
      <div className="ab-values">{ABOUT_VALUES.map((v,i)=><Reveal key={v.title} delay={i*.1}><div className="ab-value"><span className="ab-value-icon" style={{background:`linear-gradient(135deg,${v.tint[0]},${v.tint[1]})`}}>{v.icon}</span><h3>{v.title}</h3><p>{v.copy}</p></div></Reveal>)}</div>
    </section>

    <AboutFaq/>

    <Reveal><section className="ab-cta"><FloatingFoods items={["🥕","🍅","🌶️","🥭"]}/><div><h2>Ready to fill your pantry?</h2></div><div className="ab-cta-btns"><Link to="/best-sellers" className="button button-dark">Start shopping <ArrowRight size={16}/></Link><Link to="/deals" className="button button-outline">See today’s deals</Link></div></section></Reveal>
  </div>;
}
