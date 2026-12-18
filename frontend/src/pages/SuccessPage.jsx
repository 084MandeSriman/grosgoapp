import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Clock3, CreditCard, Headphones, MapPin, PackageCheck, ReceiptText, Store, Truck } from "lucide-react";
import { storefrontSettings } from "../data/storeSettings.js";
import { money } from "../utils/helpers.js";
import "../success-anim.css";

function readOrder() {
  try {
    const order = JSON.parse(sessionStorage.getItem("grosgo-order"));
    return order?.number ? order : null;
  } catch {
    return null;
  }
}

function Receipt({ order }) {
  const { payment, shipping } = order;
  const count = Object.values(order.items ?? {}).reduce((sum, qty) => sum + Number(qty), 0);
  const paid = payment?.status === "received";
  const stripe = order.method === "stripe";
  const totalLabel = stripe ? (paid ? "Test payment confirmed" : "Test payment pending")
    : payment ? (paid ? "Total paid" : "Total due") : "Order total (demo)";

  return (
    <section className="gg-receipt" aria-labelledby="receipt-title">
      <h2 id="receipt-title"><ReceiptText size={20} />Order summary
        {count > 0 && <small>{count} {count === 1 ? "item" : "items"}</small>}
      </h2>
      <dl>
        <div><dt>Items subtotal</dt><dd>{money(order.subtotal)}</dd></div>
        <div>
          <dt>{shipping?.kind === "pickup" ? "Pickup" : "Delivery"}</dt>
          <dd>{order.fee ? money(order.fee) : <span className="gg-free">Free</span>}</dd>
        </div>
        {order.discounts?.map((discount, index) => (
          <div key={index}><dt>{discount.title}</dt><dd>−{money(discount.amount)}</dd></div>
        ))}
        <div className="gg-receipt-total"><dt>{totalLabel}</dt><dd>{money(order.total)}</dd></div>
      </dl>
      <div className="gg-payment-note">
        <CreditCard size={18} aria-hidden="true" />
        <div>{payment?.name || (stripe ? "Stripe test payment" : "Demo order. No payment was taken.")}
          {payment?.instructions && <p>{payment.instructions}</p>}
        </div>
      </div>
    </section>
  );
}

function Fulfilment({ order }) {
  const { shipping, delivery } = order;
  const pickup = shipping?.kind === "pickup";
  const digital = shipping?.kind === "digital";
  const Icon = pickup ? Store : digital ? PackageCheck : Truck;
  const address = pickup ? shipping.address : [
    delivery?.address, [delivery?.city, delivery?.postcode].filter(Boolean).join(" ")
  ].filter(Boolean).join(", ");
  const timing = shipping?.estimate
    ? [shipping.estimate.earliest, shipping.estimate.latest].filter(Boolean).join(" to ")
    : !shipping && delivery?.slot;

  return (
    <section className="gg-fulfilment" aria-labelledby="fulfilment-title">
      <h2 id="fulfilment-title"><Icon size={21} />{shipping?.name || (pickup ? "Pickup location" : "Delivery details")}</h2>
      {shipping?.details && <p>{shipping.details}</p>}
      {timing && <p><Clock3 size={17} />Estimated {timing}</p>}
      {!digital && address && <div className="gg-destination">
        <MapPin size={18} />
        <div><strong>{pickup ? "Collect from" : "Deliver to"}</strong>
          {!pickup && delivery?.name && <span>{delivery.name}</span>}
          <span>{address}</span>
        </div>
      </div>}
    </section>
  );
}

export default function SuccessPage() {
  const [order] = useState(readOrder);
  if (!order) return (
    <div className="gg-confirm gg-confirm-empty">
      <PackageCheck size={42} />
      <h1>Looking for your order?</h1>
      <p>Open tracking to check your latest order.</p>
      <Link className="gg-track" to="/tracking">View latest order <ArrowRight size={18} /></Link>
      <Link className="gg-shop" to="/">Continue shopping</Link>
    </div>
  );

  return (
    <div className="gg-confirm">
      <div className="gg-confirm-head">
        <div className="gg-confirm-art" aria-hidden="true">
          <img src="/auth-basket.webp" alt="" />
          <span><Check size={24} strokeWidth={3.2} /></span>
          <i /><i /><i /><i />
        </div>
        <h1>Order confirmed<span>!</span></h1>
        <p>Thank you for shopping with GrosGo.</p>
        <div className="gg-reference">Order <strong>{order.number}</strong></div>
      </div>
      <Link className="gg-track" to={`/tracking?order=${encodeURIComponent(order.number)}`}>
        <MapPin size={19} /> Track your order <ArrowRight size={19} />
      </Link>
      <div className="gg-confirm-details">
        <Receipt order={order} />
        <Fulfilment order={order} />
      </div>
      <Link className="gg-shop" to="/">Continue shopping <ArrowRight size={17} /></Link>
      <a className="gg-support" href={"mailto:" + storefrontSettings.general.supportEmail}><Headphones size={17} />Contact customer support</a>
    </div>
  );
}

