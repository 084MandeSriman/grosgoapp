import { storefrontSettings, deliveryFee } from "../../data/storeSettings.js";
import { ArrowRight, LockKeyhole, Truck } from "lucide-react";
import { money } from "../../utils/helpers.js";

export default function OrderSummary({ subtotal, delivery, onContinue, submitForm, continueLabel = "Continue to delivery" }) {
  const profilesEnabled = storefrontSettings.shipping.profilesEnabled;
  return (
    <aside className="summary-card">
      <h2>Order summary</h2>
      <div className="summary-line"><span>Subtotal</span><b>{money(subtotal)}</b></div>
      <div className="summary-line"><span>Delivery</span><b>{profilesEnabled ? "Calculated at checkout" : delivery === 0 ? "FREE" : money(delivery)}</b></div>
      {!profilesEnabled && <div className="summary-note"><Truck size={15} />{deliveryFee(subtotal) === 0 ? "Free delivery unlocked" : "Free delivery from " + money(storefrontSettings.shipping.freeFrom)}</div>}
      <div className="summary-total"><span>{profilesEnabled ? "Items total" : "Total"}</span><b>{money(subtotal + (profilesEnabled ? 0 : delivery))}</b></div>
      <button type={submitForm ? "submit" : "button"} form={submitForm} disabled={!subtotal}
        className="button button-dark full-button" onClick={onContinue}>
        {continueLabel} <ArrowRight size={16} />
      </button>
      <p className="secure-note"><LockKeyhole size={13} /> Secure checkout · No hidden fees</p>
    </aside>
  );
}
