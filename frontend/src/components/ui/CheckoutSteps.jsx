import { Check } from "lucide-react";

export default function CheckoutSteps({current}){const steps=["Cart","Delivery","Payment","Order summary"];return <div className="checkout-steps">{steps.map((s,i)=><div className={`checkout-step ${i<current?"complete":i===current?"current":""}`} key={s}><span>{i<current?<Check size={15}/>:i+1}</span><b>{s}</b>{i<steps.length-1&&<i/>}</div>)}</div>}
