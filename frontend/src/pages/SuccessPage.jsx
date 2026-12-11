import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Check, MapPin, ShoppingBag } from "lucide-react";
import CheckoutSteps from "../components/ui/CheckoutSteps.jsx";
import { PRODUCTS } from "../data/products.js";
import { money } from "../utils/helpers.js";
import "../success-anim.css";

function readOrder() {
  try { return JSON.parse(sessionStorage.getItem("grosgo-order") || "null"); }
  catch { return null; }
}

function BillReceipt({ order, pickup }) {
  const items = Object.entries(order.items || {}).filter(([, quantity]) => quantity > 0);

  return (
    <section className="receipt-printer" aria-labelledby="receipt-title">
      <div className="receipt-slot" aria-hidden="true" />
      <div className="receipt-output">
        <div className="bill-receipt">
          <header>
            <img src="/logo/logo-header.png" alt="GrosGo" />
            <h2 id="receipt-title">Order receipt</h2>
            {order.number && <p>Order {order.number}</p>}
          </header>
          {items.length > 0 && (
            <ul className="receipt-items">
              {items.map(([id, quantity]) => (
                <li key={id}>
                  <span>{PRODUCTS.find((product) => String(product.id) === id)?.name || `Item #${id}`}</span>
                  <b>Qty {quantity}</b>
                </li>
              ))}
            </ul>
          )}
          <dl className="receipt-totals">
            <div><dt>Subtotal</dt><dd>{money(order.subtotal || 0)}</dd></div>
            <div><dt>{pickup ? "Pickup" : "Delivery"}</dt><dd>{order.fee ? money(order.fee) : "Free"}</dd></div>
            <div className="receipt-total"><dt>Order total</dt><dd>{money(order.total || 0)}</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}

export default function SuccessPage() {
  const { state } = useLocation();
  const demo = Boolean(state?.receiptPreview);
  const order = state?.receiptPreview || readOrder();

  if (!order) {
    return (
      <main className="wrap page-content order-success">
        <h1>No receipt available</h1>
        <Link to="/cart" className="button button-dark">Back to cart</Link>
      </main>
    );
  }

  const { delivery = {} } = order;
  const pickup = delivery.fulfillment === "pickup";
  const address = [delivery.address, [delivery.city, delivery.postcode].filter(Boolean).join(" ")].filter(Boolean);

  return (
    <main className="wrap page-content order-success">
      <header className="order-success-heading">
        <span className="order-success-check" aria-hidden="true"><Check size={30} strokeWidth={2.5} /></span>
        <h1>{demo ? "Order complete" : "Order confirmed"}</h1>
        <p>{demo ? "Demo checkout. No order was placed or payment taken." : "Thank you for shopping with GrosGo."}</p>
      </header>

      <CheckoutSteps current={3} />

      <div className="order-success-grid">
        <BillReceipt order={order} pickup={pickup} />
        <aside className="order-success-details" aria-label="Order details">
          <div className="order-success-detail">
            {pickup ? <ShoppingBag size={20} aria-hidden="true" /> : <MapPin size={20} aria-hidden="true" />}
            <div>
              <h2>{pickup ? "Pickup" : "Delivery address"}</h2>
              {pickup ? <p>Collect from the shop</p> : (
                <>
                  {delivery.name && <p><strong>{delivery.name}</strong></p>}
                  {address.map((line, index) => <p key={index}>{line}</p>)}
                  {delivery.slot && <p className="order-success-window">{delivery.slot}</p>}
                </>
              )}
            </div>
          </div>
          {demo && order.method && (
            <div className="order-success-payment"><h2>Payment method</h2><p>{order.method}</p></div>
          )}
          <Link to="/" className="button button-dark full-button">Continue shopping <ArrowRight size={16} /></Link>
          {!demo && <Link to="/tracking" className="button button-outline full-button">Track your order</Link>}
        </aside>
      </div>
    </main>
  );
}
