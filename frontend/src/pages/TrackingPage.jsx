import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Check, Heart, PackageCheck, Truck } from "lucide-react";
import { api } from "../api.js";

const deliverySteps = [
  ["Order confirmed", "Your order is with the GrosGo team.", Check],
  ["Being prepared", "Our team is picking your groceries.", PackageCheck],
  ["Out for delivery", "Your order is on its way.", Truck],
  ["Delivered", "Your order has arrived.", Heart],
];

export default function TrackingPage() {
  const [params] = useSearchParams();
  const number = params.get("order");
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    setResult(null);
    api(number ? `/orders/${encodeURIComponent(number)}` : "/orders")
      .then((data) => { if (active) setResult({ order: number ? data.order : data.orders[0] }); })
      .catch((error) => { if (active) setResult({ error: error.message }); });
    return () => { active = false; };
  }, [number]);
  const order = result?.order;
  const shipping = order?.shipping;
  const pickupSteps = [
    ["Order placed", "We received your pickup order.", Check],
    ...(shipping?.transfer ? [["Transfer required", "We are moving stock to your pickup location.", Truck]] : []),
    ["Ready for pickup", "Collect your order from the pickup location.", PackageCheck],
    ["Picked up", "Your order has been collected.", Heart],
  ];
  const pickup = shipping?.kind === "pickup";
  const steps = pickup ? pickupSteps : shipping?.kind === "digital" ? deliverySteps.slice(0, 1) : deliverySteps;
  const active = pickup ? ["placed", ...(shipping.transfer ? ["transfer_required"] : []), "ready", "picked_up"].indexOf(shipping.pickupStatus)
    : order?.statusIndex ?? 0;
  return <div className="wrap page-content tracking-page">
    <div className="page-intro"><h1>Your order’s journey.</h1></div>
    {!result ? <p role="status">Loading order…</p> : result.error ? <p role="alert">{result.error}</p> :
      !order ? <p>You have no orders to track yet.</p> : order.status === "cancelled" ? <p>This order was cancelled.</p> :
        order.method === "stripe" && order.payment?.status !== "received" ? <p>
          Awaiting Stripe test payment. <Link to={`/stripe-return?order=${encodeURIComponent(order.number)}`}>View checkout</Link>
        </p> :
        <div className="tracking-card">
          <div className="tracking-top"><div>
            <span className="eyebrow">{pickup ? "PICKUP" : shipping?.kind === "digital" ? "ORDER" : "DELIVERY"}</span>
            <h2>{shipping?.name || order.delivery.slot || order.number}</h2>
            {shipping?.estimate && <p>Estimated {shipping.estimate.earliest} to {shipping.estimate.latest}</p>}
            {pickup && <p>{shipping.address}</p>}
            {shipping?.details && <p style={{ whiteSpace: "pre-wrap" }}>{shipping.details}</p>}
          </div></div>
          <div className="tracking-timeline">{steps.map(([title, copy, Icon], index) => <div key={title} className={`tracking-step ${index <= active ? "done" : ""}`}>
            <span className="tracking-node"><Icon size={17} /></span><div><b>{title}</b><p>{copy}</p></div>
            {index === active && index < steps.length - 1 && <span className="now-badge">IN PROGRESS</span>}
          </div>)}</div>
        </div>}
    <div className="center-action"><Link to="/" className="text-link">Continue shopping <ArrowRight size={16} /></Link></div>
  </div>;
}
