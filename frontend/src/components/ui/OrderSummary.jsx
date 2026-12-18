import { ArrowRight, LockKeyhole } from "lucide-react";
import { money } from "../../utils/helpers.js";

export default function OrderSummary({ subtotal, delivery, quote, onContinue, submitForm, continueLabel = "Continue to delivery" }) {
  return (
    <aside className="summary-card">
      <h2>Order summary</h2>
      <div className="summary-line"><span>Subtotal</span><b>{money(subtotal)}</b></div>
      <div className="summary-line"><span>Delivery</span><b>{delivery == null ? (submitForm ? "Pending" : "Calculated at checkout") : delivery === 0 ? "FREE" : money(delivery)}</b></div>
      {!!quote?.discount && <div className="summary-line"><span>Discounts</span><b>−{money(quote.discount)}</b></div>}
      <div className="summary-total"><span>{delivery == null ? "Items total" : "Total"}</span><b>{money(quote?.total ?? subtotal)}</b></div>
      <button type={submitForm ? "submit" : "button"} form={submitForm} disabled={!subtotal}
        className="button button-dark full-button" onClick={onContinue}>
        {continueLabel} <ArrowRight size={16} />
      </button>
      <p className="secure-note"><LockKeyhole size={13} /> Secure checkout · No hidden fees</p>
    </aside>
  );
}
