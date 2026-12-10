import { motion, useReducedMotion } from "motion/react";
import { EASE } from "../../utils/helpers.js";

export default function Reveal({children,className="",delay=0,once=false}){
  const reduced=useReducedMotion();
  return <motion.div className={className} initial={reduced?false:{opacity:0,y:30,filter:"blur(5px)"}} whileInView={{opacity:1,y:0,filter:"blur(0px)"}} viewport={{once,amount:.16}} transition={{duration:.72,delay,ease:EASE}}>{children}</motion.div>;
}
