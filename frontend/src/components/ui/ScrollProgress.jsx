import { motion, useScroll, useSpring } from "motion/react";

export default function ScrollProgress(){
  const {scrollYProgress}=useScroll();
  const scaleX=useSpring(scrollYProgress,{stiffness:120,damping:24,mass:.3});
  return <motion.div className="scroll-progress" style={{scaleX}}/>;
}
