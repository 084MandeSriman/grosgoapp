import { useEffect, useState } from "react";

export default function useCountdown(){
  const calc=()=>{const n=new Date(),e=new Date(n);e.setHours(24,0,0,0);const s=Math.max(0,Math.floor((e-n)/1000));return {h:Math.floor(s/3600),m:Math.floor(s%3600/60),s:s%60}};
  const [t,setT]=useState(calc);
  useEffect(()=>{const id=setInterval(()=>setT(calc()),1000);return()=>clearInterval(id)},[]);
  return t;
}
