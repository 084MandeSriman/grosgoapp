import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Apple, ArrowRight, Banknote, CreditCard, MapPin } from "lucide-react";
import BackButton from "../components/ui/BackButton.jsx";
import CheckoutSteps from "../components/ui/CheckoutSteps.jsx";
import { readCheckout, shippingOption } from "../data/checkout.js";
import { PRODUCTS } from "../data/products.js";
import { money } from "../utils/helpers.js";

const METHODS = [
  { id: "card", name: "Credit cards", description: "American Express, Visa, Mastercard", Icon: CreditCard },
  { id: "apple", name: "Apple Pay", Icon: Apple },
  { id: "cash", name: "Cash on delivery", Icon: Banknote },
];

const digits = (value, limit) => value.replace(/\D/g, "").slice(0, limit);

function formatExpiry(value) {
  const date = digits(value, 4);
  return date.length > 2 ? `${date.slice(0, 2)}/${date.slice(2)}` : date;
}

export default function PaymentPage({ cart, subtotal }) {
  const [delivery] = useState(readCheckout);
  const [method, setMethod] = useState("card");
  const [card, setCard] = useState({ number: "", name: "", expiry: "", cvv: "" });
  const navigate = useNavigate();
  const pickup = delivery.fulfillment === "pickup";
  const shipping = shippingOption(delivery.shipping);
  const fee = pickup ? 0 : shipping.fee;
  const total = subtotal + fee;
  const selectedMethod = METHODS.find((item) => item.id === method);
  const entries = PRODUCTS.filter((product) => cart[product.id] > 0);

  function confirm(event) {
    event.preventDefault();
    navigate("/success", {
      state: { receiptPreview: { subtotal, fee, total, items: cart, delivery, method: selectedMethod.name } },
    });
  }

  return (
    <div className="wrap page-content">
      <BackButton to="/checkout" label="Back to address" />
      <div className="page-intro compact-intro"><h1>Payment</h1></div>
      <CheckoutSteps current={2} />
      <div className="payment-layout">
        <form className="form-panel payment-panel" onSubmit={confirm} autoComplete="off">
          <div className="panel-heading"><div><h2>Choose payment method</h2><p>Checkout preview. Use sample card details only.</p></div></div>
          <div className="payment-methods" role="group" aria-label="Payment methods">
            {METHODS.map(({ id, name, description, Icon }) => (
              <button key={id} type="button" aria-pressed={method === id}
                className={`payment-method ${method === id ? "selected" : ""}`} onClick={() => setMethod(id)}>
                <span className="payment-method-icon"><Icon size={20} /></span>
                <span><b>{name}</b>{description && <small>{description}</small>}</span>
                <span className="radio-dot" aria-hidden="true">{method === id && <i />}</span>
              </button>
            ))}
          </div>
          {method === "card" && (
            <div className="method-fields">
              <label>Card number
                <input required inputMode="numeric" placeholder="4242 4242 4242 4242"
                  pattern="[0-9]{4} [0-9]{4} [0-9]{4} [0-9]{3,4}" title="Enter 15 or 16 digits"
                  value={card.number} onChange={(event) => setCard({ ...card, number: digits(event.target.value, 16).match(/.{1,4}/g)?.join(" ") || "" })} />
              </label>
              <label>Name on card
                <input required value={card.name} onChange={(event) => setCard({ ...card, name: event.target.value })} />
              </label>
              <div className="form-grid">
                <label>Expiry date
                  <input required inputMode="numeric" placeholder="MM/YY" pattern="(0[1-9]|1[0-2])/[0-9]{2}"
                    title="Enter a valid month and year in MM/YY format"
                    value={card.expiry} onChange={(event) => setCard({ ...card, expiry: formatExpiry(event.target.value) })} />
                </label>
                <label>CVV
                  <input required inputMode="numeric" placeholder="123" pattern="[0-9]{3,4}" title="Enter 3 or 4 digits"
                    value={card.cvv} onChange={(event) => setCard({ ...card, cvv: digits(event.target.value, 4) })} />
                </label>
              </div>
            </div>
          )}
          <button className="button button-dark full-button place-order" type="submit" disabled={!subtotal}>
            {method === "cash" ? "Confirm cash on delivery" : "Complete payment"} <ArrowRight size={16} />
          </button>
        </form>
        <aside className="payment-summary">
          <div className="panel-heading"><div><h2>Order summary</h2></div></div>
          <div className="payment-products">
            {entries.map((product) => (
              <div className="payment-product" key={product.id}>
                <img src={product.image} alt="" />
                <div><b>{product.name}</b><small>Qty {cart[product.id]}</small></div>
                <strong>{money(product.price * cart[product.id])}</strong>
              </div>
            ))}
          </div>
          <div className="summary-line"><span>Subtotal</span><b>{money(subtotal)}</b></div>
          <div className="summary-line"><span>{pickup ? "Pickup" : shipping.name}</span><b>{fee ? money(fee) : "Free"}</b></div>
          <div className="summary-total"><span>Total</span><b>{money(total)}</b></div>
          <div className="ship-to">
            <MapPin size={16} />
            <div>
              <b>{pickup ? "Pickup from shop" : "Delivery address"}</b>
              {!pickup && <p>{[delivery.address, delivery.city, delivery.postcode].filter(Boolean).join(", ")}</p>}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
