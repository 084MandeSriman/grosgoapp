import { useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, ChevronRight, CreditCard, WalletCards } from "lucide-react";
import { adminApi, assetUrl } from "../../api.js";
import { ImageUploader, Modal } from "../ui.jsx";

const base = "/admin/settings/payments";
export const paymentPages = {
  methods: "Payment methods", rates: "Payment rates", payouts: "Payouts",
  chargebacks: "Chargeback monitoring", capture: "Payment capture",
  customizations: "Payment method customizations", "gift-cards": "Gift card expiration",
};

function Field({ label, ...props }) {
  return <label className="ad-field"><span className="ad-label">{label}</span><input {...props} /></label>;
}

function Toggle({ children, checked, onChange }) {
  return <label className="ad-settings-toggle"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{children}</label>;
}

function Row({ to, children, status }) {
  return <Link className="ad-payment-row" to={`${base}/${to}`}><span>{children}</span><small>{status}</small><ChevronRight size={16} /></Link>;
}

function ManualEditor({ method, onClose, onChange, onRemove }) {
  const [draft, setDraft] = useState(method);
  const change = (key, value) => setDraft((previous) => ({ ...previous, [key]: value }));
  return <Modal title={method.name ? "Edit manual payment method" : "Add manual payment method"} onClose={onClose}>
    <form className="ad-users-stack" onSubmit={(event) => { event.preventDefault(); onChange(draft); }}>
      <Field label="Method name" required maxLength={80} value={draft.name} onChange={(event) => change("name", event.target.value)} placeholder="Bank transfer" />
      <label className="ad-field"><span className="ad-label">Additional details shown at checkout</span><textarea rows={2} maxLength={300} value={draft.details} onChange={(event) => change("details", event.target.value)} /></label>
      <label className="ad-field"><span className="ad-label">Payment instructions shown after ordering</span><textarea rows={4} required={draft.enabled} maxLength={2000} value={draft.instructions} onChange={(event) => change("instructions", event.target.value)} /></label>
      <Toggle checked={draft.enabled} onChange={(value) => change("enabled", value)}>Offer this method at checkout</Toggle>
      <div className="ad-settings-actions"><button className="ad-btn primary">Apply changes</button>
        {onRemove && <button type="button" className="ad-btn" onClick={onRemove}>Remove method</button>}
      </div>
    </form>
  </Modal>;
}

function WalletEditor({ value, onClose, onChange }) {
  const [draft, setDraft] = useState(value);
  const [uploads, setUploads] = useState({});
  const change = (key, value) => setDraft((previous) => ({ ...previous, [key]: value }));
  return <Modal title="Apple Wallet pass design" onClose={onClose} wide>
    <form onSubmit={(event) => { event.preventDefault(); onChange(draft); }} className="ad-users-stack">
      <p>Save a design draft. Issuing passes requires a gift card system and Apple Wallet integration.</p>
      <div className="ad-payment-wallet">
        <div className="ad-users-stack">
          <Field label="Apple Pass header" maxLength={80} value={draft.header} onChange={(event) => change("header", event.target.value)} />
          {Object.entries({ cardColor: "Card colour", textColor: "Regular text colour", secondaryColor: "Secondary text colour" }).map(([key, label]) =>
            <Field key={key} label={label} type="color" value={draft[key]} onChange={(event) => change(key, event.target.value)} />)}
          {Object.entries({ logo: "Custom logo · 90 × 90 px", banner: "Custom banner · 1125 × 432 px" }).map(([key, label]) =>
            <div key={key}><h4>{label}</h4><ImageUploader value={draft[key]} onChange={(value) => change(key, value)}
              onBusyChange={(value) => setUploads((previous) => ({ ...previous, [key]: value }))} /></div>)}
        </div>
        <div className="ad-payment-pass" style={{ background: draft.cardColor, color: draft.textColor }}>
          <div>{draft.logo && <img src={assetUrl(draft.logo)} alt="" />}<strong>{draft.header || "Gift card"}</strong></div>
          {draft.banner && <img className="ad-payment-banner" src={assetUrl(draft.banner)} alt="" />}
          <small style={{ color: draft.secondaryColor }}>Gift card design preview</small>
        </div>
      </div>
      <div className="ad-settings-actions"><button className="ad-btn primary" disabled={Object.values(uploads).some(Boolean)}>Apply design</button></div>
    </form>
  </Modal>;
}

export default function SettingsPayments({ page, value, stripeReady, onSave }) {
  const [draft, setDraft] = useState(value);
  const [modal, setModal] = useState(null);
  const [channel, setChannel] = useState("online");
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(value);
  const change = (key, value) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setMessage(null);
  };
  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await adminApi("/admin/settings/payments", { method: "PUT", body: draft });
      onSave("payments", response.value);
      setDraft(response.value);
      setMessage({ text: "Payment settings saved." });
    } catch (failure) { setMessage({ error: true, text: failure.message }); }
    finally { setBusy(false); }
  }
  function addManual() {
    const id = "offline-" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    setModal({ id, name: "", details: "", instructions: "", enabled: false });
  }
  const updateDemo = (id, fields) => change("demoMethods", draft.demoMethods.map((method) => method.id === id ? { ...method, ...fields } : method));
  const move = (index, direction) => {
    const reordered = [...draft.demoMethods];
    [reordered[index], reordered[index + direction]] = [reordered[index + direction], reordered[index]];
    change("demoMethods", reordered);
  };
  const updatePayout = (fields) => change("payout", { ...draft.payout, ...fields });
  return <div className="ad-users-stack ad-payments-settings">
    {page && <Link to={base}>← Payments</Link>}
    <div className="ad-users-head"><h2>{paymentPages[page] || "Payments"}</h2>
      <a className="ad-btn" href="/checkout" target="_blank" rel="noreferrer">View checkout</a>
    </div>
    <fieldset disabled={busy} className="ad-payment-fields">
      {!page && <>
        <section className="ad-users-box">
          <div className="ad-users-head"><h3><CreditCard size={18} /> Online payments</h3><Link className="ad-btn" to={base + "/methods"}>Manage</Link></div>
          <p>Checkout demo {value.demoEnabled ? "enabled" : "disabled"} · No live provider connected</p>
          <Row to="methods" status={`${value.demoEnabled ? value.demoMethods.filter(({ enabled }) => enabled).length : 0} demo methods enabled`}>Payment methods</Row>
          <Row to="payouts" status="No account connected">Payouts</Row>
          <Row to="chargebacks" status="No provider data">Chargeback monitoring</Row>
        </section>
        <section className="ad-users-box">
          <h3><WalletCards size={18} /> More ways to pay</h3>
          <h4>Stripe test checkout</h4>
          <Toggle checked={draft.stripeEnabled} onChange={(enabled) => change("stripeEnabled", enabled)}>Enable Stripe test checkout</Toggle>
          <p>{stripeReady ? "Test credentials and return URL are configured." : "Set the server-side Stripe test key, webhook signing secret, and storefront URL."}</p>
          <Row to="methods" status={value.demoEnabled && value.demoMethods.some(({ id, enabled }) => id === "paypal" && enabled) ? "Demo enabled" : "Inactive"}>PayPal</Row>
        </section>
        <section className="ad-users-box">
          <div className="ad-users-head"><h3><Banknote size={18} /> Manual payment methods</h3>
            <button className="ad-btn" onClick={addManual} disabled={draft.manualMethods.length >= 20}>Add method</button></div>
          <p>Offer payment outside checkout, such as cash on delivery or bank transfer.</p>
          {draft.manualMethods.map((method) => <button type="button" className="ad-payment-row" key={method.id} onClick={() => setModal(method)}>
            <span>{method.name}</span><small>{method.enabled ? "Active" : "Inactive"}</small><ChevronRight size={16} />
          </button>)}
          {!draft.manualMethods.length && <p>No manual payment methods configured.</p>}
        </section>
        <section className="ad-users-box"><h3>Payment configuration</h3>
          <Row to="capture">Payment capture method</Row>
          <Row to="customizations">Payment method customizations</Row>
          <Row to="gift-cards">Gift card expiration</Row>
          <button type="button" className="ad-payment-row" onClick={() => setModal("wallet")}><span>Apple Wallet passes</span><small>Design draft</small><ChevronRight size={16} /></button>
        </section>
      </>}
      {page === "methods" && <>
        <section className="ad-users-box"><h3>Demo checkout</h3>
          <Toggle checked={draft.demoEnabled} onChange={(enabled) => change("demoEnabled", enabled)}>Enable demo payment methods</Toggle>
          <p>Demo methods simulate order placement without collecting card or wallet details.</p>
        </section>
        <section className="ad-users-box">
          <div className="ad-settings-actions">
            <button className="ad-btn" aria-pressed={channel === "online"} onClick={() => setChannel("online")}>Online</button>
            <button className="ad-btn" aria-pressed={channel === "in-person"} onClick={() => setChannel("in-person")}>In person</button>
            <Link className="ad-btn" to={base + "/rates"}>View payment rates</Link>
          </div>
          {channel === "online" ? <>
            <h3>Available demo methods</h3>
            {draft.demoMethods.map((method) => <Toggle key={method.id} checked={method.enabled} onChange={(enabled) => updateDemo(method.id, { enabled })}>{method.name}</Toggle>)}
            <p>Live card networks, wallets, instalments and local methods require a payment provider.</p>
          </> : <p>Tap to Pay and card terminals require a point-of-sale integration.</p>}
        </section>
      </>}
      {page === "customizations" && <section className="ad-users-box ad-users-stack">
        <h3>Demo method labels and display order</h3>
        {draft.demoMethods.map((method, index) => <div key={method.id} className="ad-users-stack">
          <Field label={`Display name for ${method.id}`} value={method.name} maxLength={80} onChange={(event) => updateDemo(method.id, { name: event.target.value })} />
          <div className="ad-settings-actions"><button className="ad-btn" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
            <button className="ad-btn" disabled={index === draft.demoMethods.length - 1} onClick={() => move(index, 1)}>Move down</button></div>
        </div>)}
      </section>}
      {page === "payouts" && <>
        <section className="ad-users-box"><h3>Bank accounts</h3><p>No payout account connected.</p></section>
        <section className="ad-users-box"><h3>Payout schedule preferences</h3><p>Saved as a draft for a future provider connection.</p>
          <label className="ad-field"><span className="ad-label">Frequency</span><select value={draft.payout.frequency} onChange={(event) => updatePayout({ frequency: event.target.value })}>
            <option value="business-day">Business day</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
          </select></label>
          <Field label="Statement name" maxLength={80} value={draft.payout.statementName} onChange={(event) => updatePayout({ statementName: event.target.value })} />
          <Toggle checked={draft.payout.email} onChange={(email) => updatePayout({ email })}>Email confirmation preference</Toggle>
        </section>
      </>}
      {page === "gift-cards" && <section className="ad-users-box">
        <h3>Expiration preference</h3><p>Saved as a draft for a future gift card system. Leave blank for no expiration.</p>
        <Field label="Months after issue" type="number" min={1} max={60} step={1} value={draft.giftCardMonths} onChange={(event) => change("giftCardMonths", event.target.value)} />
      </section>}
      {page === "rates" && <section className="ad-users-box"><h3>Online and in-person rates</h3><p>Provider rates will be available when a payment provider is connected.</p></section>}
      {page === "chargebacks" && <section className="ad-users-box"><h3>Disputes</h3><p>Chargeback monitoring requires a payment provider connection.</p></section>}
      {page === "capture" && <section className="ad-users-box"><h3>Current capture method</h3><p>Manual payments are collected outside checkout and recorded from the order. Online capture requires a payment provider.</p></section>}
    </fieldset>
    {dirty && <div className="ad-settings-actions"><button className="ad-btn primary" disabled={busy} onClick={!modal ? save : undefined}>{busy ? "Saving…" : "Save settings"}</button>
      <button className="ad-btn" disabled={busy} onClick={() => { setDraft(value); setMessage(null); }}>Discard changes</button></div>}
    {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
    {modal === "wallet" && <WalletEditor value={draft.wallet} onClose={() => setModal(null)}
      onChange={(wallet) => { change("wallet", wallet); setModal(null); }} />}
    {modal && modal !== "wallet" && <ManualEditor method={modal} onClose={() => setModal(null)} onChange={(method) => {
      const exists = draft.manualMethods.some(({ id }) => id === method.id);
      change("manualMethods", exists ? draft.manualMethods.map((entry) => entry.id === method.id ? method : entry) : [...draft.manualMethods, method]);
      setModal(null);
    }} onRemove={draft.manualMethods.some(({ id }) => id === modal.id) ? () => {
      change("manualMethods", draft.manualMethods.filter(({ id }) => id !== modal.id));
      setModal(null);
    } : undefined} />}
  </div>;
}
