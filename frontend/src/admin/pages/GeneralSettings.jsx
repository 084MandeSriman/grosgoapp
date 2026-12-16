import { useState } from "react";
import { Building2, ChevronDown, MapPin, Store } from "lucide-react";
import { adminApi } from "../../api.js";

const addressFields = [
  ["Address1", "Address line 1", 150], ["Address2", "Address line 2", 150],
  ["City", "Town or city", 80], ["Region", "County or region", 80],
  ["Postcode", "Postcode", 20], ["Country", "Country", 80],
];

function Details({ icon: Icon, title, summary, children }) {
  return <details className="ad-general-details">
    <summary><Icon size={19} /><span><strong>{title}</strong>{summary && <small>{summary}</small>}</span><ChevronDown size={17} /></summary>
    <div className="ad-general-grid">{children}</div>
  </details>;
}

export default function GeneralSettings({ value, onSave }) {
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const dirty = Object.keys(draft).some((key) => draft[key] !== value[key]);
  const address = (prefix) => addressFields.map(([key]) => draft[prefix + key]).filter(Boolean).join(", ");
  const summary = (...parts) => parts.filter(Boolean).join(" · ");

  function field(key, label, maxLength, options = {}) {
    return <label className="ad-field" key={key}><span className="ad-label">{label}</span>
      <input {...options} maxLength={maxLength} value={draft[key]} onChange={(event) => {
        setDraft({ ...draft, [key]: event.target.value });
        setResult(null);
      }} />
    </label>;
  }

  async function save(event) {
    event.preventDefault();
    if (draft.orderPrefix.length + draft.orderSuffix.length > 14) {
      setResult({ error: true, text: "The prefix and suffix can use up to 14 characters combined." });
      return;
    }
    setSaving(true);
    setResult(null);
    try {
      const response = await adminApi("/admin/settings/general", { method: "PUT", body: draft });
      setDraft(response.value);
      onSave("general", response.value);
      setResult({ text: "General settings saved." });
    } catch (error) {
      setResult({ error: true, text: error.message });
    } finally {
      setSaving(false);
    }
  }

  const orderExamples = [100001, 100002, 100003].map((number) => `${draft.orderPrefix}${number}${draft.orderSuffix}`);
  return <form className="ad-general-form" onSubmit={save} onInvalidCapture={(event) => {
    const details = event.target.closest("details");
    if (details) details.open = true;
  }}>
    <fieldset disabled={saving}>
      <div className="ad-general-heading"><Store size={23} /><strong>{value.name}</strong></div>
      <section>
        <h3>Business details</h3>
        <p>Legal entity and registered business address for this store.</p>
        <Details icon={Building2} title={draft.businessName || "Legal business details"} summary={summary(draft.businessType, address("business"))}>
          {field("businessName", "Legal business name", 120)}
          {field("businessType", "Business type", 80, { placeholder: "Private corporation" })}
          {addressFields.map(([key, label, length]) => field("business" + key, label, length))}
        </Details>
      </section>
      <section>
        <h3>Store contact details</h3>
        <Details icon={Store} title={draft.name || "Store contact"} summary={summary(draft.supportEmail, draft.phone)}>
          {field("name", "Store name", 80, { required: true })}
          {field("supportEmail", "Store contact email", 190, { required: true, type: "email" })}
          {field("phone", "Store phone number", 40, { type: "tel" })}
        </Details>
        <Details icon={MapPin} title="Store address" summary={[draft.storeAddressName, address("store")].filter(Boolean).join(", ")}>
          {field("storeAddressName", "Name at this address", 120)}
          {addressFields.map(([key, label, length]) => field("store" + key, label, length))}
        </Details>
      </section>
      <section>
        <h3>Order ID format</h3>
        <p>Choose how new order numbers appear in the admin and customer order pages.</p>
        <div className="ad-general-order">
          <div className="ad-general-grid">
            {field("orderPrefix", "Prefix", 14, { pattern: "[a-zA-Z0-9#_\\-]*" })}
            {field("orderSuffix", "Suffix", 14, { pattern: "[a-zA-Z0-9#_\\-]*" })}
          </div>
          <p>Preview <output>{orderExamples.join(", ")}</output></p>
        </div>
      </section>
      <div className="ad-settings-actions">
        <button className="ad-btn primary" disabled={!dirty || saving}>{saving ? "Saving…" : "Save settings"}</button>
        {result && <span role={result.error ? "alert" : "status"}>{result.text}</span>}
      </div>
    </fieldset>
  </form>;
}
