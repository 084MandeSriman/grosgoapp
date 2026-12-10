import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";

export default function ParallaxImg({src,alt=""}){
  const ref=useRef(null);
  const {scrollYProgress}=useScroll({target:ref,offset:["start end","end start"]});
  const y=useTransform(scrollYProgress,[0,1],["-8%","8%"]);
  return <div ref={ref} className="parallax-box"><motion.img src={src} alt={alt} style={{y,scale:1.15}}/></div>;
}
