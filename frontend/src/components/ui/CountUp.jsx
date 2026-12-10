import { useEffect, useRef, useState } from "react";
import { animate, useInView } from "motion/react";

export default function CountUp({to,prefix="",suffix="",decimals=0,duration=1.8}){
  const ref=useRef(null);
  const inView=useInView(ref,{once:true,amount:.6});
  const [val,setVal]=useState(0);
  useEffect(()=>{if(!inView)return;const c=animate(0,to,{duration,ease:"easeOut",onUpdate:v=>setVal(v)});return()=>c.stop()},[inView,to,duration]);
  return <span ref={ref}>{prefix}{val.toLocaleString("en-GB",{minimumFractionDigits:decimals,maximumFractionDigits:decimals})}{suffix}</span>;
}
