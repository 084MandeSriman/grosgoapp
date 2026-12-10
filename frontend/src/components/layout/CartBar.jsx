import { AnimatePresence, motion } from "motion/react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { money } from "../../utils/helpers.js";

export default function CartBar({count,subtotal,visible}){
  const navigate=useNavigate();
  return <div className="cart-bar-wrap"><AnimatePresence>{visible&&count>0&&<motion.button key="bar" className="cart-bar" initial={{y:90,opacity:0}} animate={{y:0,opacity:1}} exit={{y:90,opacity:0}} transition={{type:"spring",stiffness:260,damping:24}} whileTap={{scale:.97}} onClick={()=>navigate("/cart")}><span className="cart-bar-icon"><ShoppingBag size={18}/></span><span className="cart-bar-text"><motion.b key={count} initial={{y:8,opacity:0}} animate={{y:0,opacity:1}}>{count} {count===1?"item":"items"}</motion.b><small>{money(subtotal)}</small></span><span className="cart-bar-cta">View basket <ArrowRight size={15}/></span></motion.button>}</AnimatePresence></div>;
}
