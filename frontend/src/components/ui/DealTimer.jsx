import { motion } from "motion/react";
import { Clock3 } from "lucide-react";
import useCountdown from "../../hooks/useCountdown.js";

export default function DealTimer({light=false}){
  const t=useCountdown(); const pad=n=>String(n).padStart(2,"0");
  return <div className={`deal-timer ${light?"light":""}`}><span className="deal-timer-label"><Clock3 size={15}/> Today's picks end in</span>{[["h","HRS"],["m","MIN"],["s","SEC"]].map(([k,l])=><span className="timer-box" key={k}><motion.b key={t[k]} initial={{y:-8,opacity:0}} animate={{y:0,opacity:1}} transition={{duration:.25}}>{pad(t[k])}</motion.b><small>{l}</small></span>)}</div>;
}
