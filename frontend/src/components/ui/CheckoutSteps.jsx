import { Check } from "lucide-react";

export default function CheckoutSteps({current}){const steps=["Cart","Address","Payment","Confirm"];return <div className="checkout-steps" role="group" aria-label="Delivery process">{steps.map((s,i)=><div className={`checkout-step ${i<current?"complete":i===current?"current":""}`} key={s} aria-current={i===current?"step":undefined}><span>{i<current?<Check size={15}/>:i+1}</span><b>{s}</b>{i<steps.length-1&&<i/>}</div>)}</div>}
