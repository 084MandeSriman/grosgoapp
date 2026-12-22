import { useState } from "react";
import { Building2, Pencil, ChevronDown, MapPin, Store } from "lucide-react";
import { adminApi } from "../../api.js";

import { parsePhoneNumberFromString } from "libphonenumber-js";
import { countryOptions, dialOptions, dialCodes } from "./addressSearch.js";

import AddressInput from "./AddressInput.jsx";
import StoreAddressDialog from "./StoreAddressDialog.jsx";

const businessTypes = ["Private Corporation", "Public Corporation", "Sole Trader", "Partnership", "Limited Liability Partnership", "Nonprofit", "Other"];
const addressFields = [
  ["Address1", "Address line 1", 150], ["Address2", "Address line 2", 150],
  ["City", "Town or city", 80], ["Region", "County or region", 80],
  ["Postcode", "Postcode", 20], ["Country", "Country", 80],
];

function Details({ icon: Icon, title, summary, children }) {
  return <details className={Icon === Building2 ? "ad-general-details ad-business" : "ad-general-details"}>
    <summary><Icon size={19} /><span><strong>{title}</strong>{summary && <small>{summary}</small>}</span><ChevronDown size={17} /></summary>
    <div className="ad-general-grid">{children}</div>
  </details>;
}

export default function GeneralSettings({ value, onSave }) {
  const [draft, setDraft] = useState(value);
  const [editingAddress, setEditingAddress] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const country = draft.businessCountry || "United Kingdom";
  const dial = draft.businessPhoneCountry || "GB";
  const countryCode = countryOptions.find(([code, name]) => country === name || country === code)?.[0];
  function update(changes) {
    setDraft({ ...draft, ...changes });
    setResult(null);
  }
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
    const phone = parsePhoneNumberFromString(draft.businessPhone, { defaultCountry: dial, extract: false });
    if (!phone?.isPossible() || phone.ext || phone.countryCallingCode !== dialCodes[dial]) {
      event.currentTarget.querySelector(".ad-business").open = true;
      setResult({ error: true, text: "Enter a valid business phone number matching the selected dial code." });
      return;
    }
    const body = { ...draft, businessCountry: country, businessPhoneCountry: dial, businessPhone: phone.number };
    setSaving(true);
    setResult(null);
    try {
      const response = await adminApi("/admin/settings/general", { method: "PUT", body });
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
  return <>
  <form className="ad-general-form" onSubmit={save} onInvalidCapture={(event) => {
    const details = event.target.closest("details");
    if (details) details.open = true;
  }}>
    <fieldset disabled={saving}>
      <div className="ad-general-heading"><Store size={23} /><strong>{value.name}</strong></div>
      <section>
        <h3>Business details</h3>
        <p>Legal entity and registered business address for this store.</p>
        <Details icon={Building2} title={draft.businessName || "Legal business details"} summary={summary(draft.businessType, address("business"))}>
          <div className="ad-field span">
            <label className="ad-label" htmlFor="business-type">What type of business do you have?</label>
            <div className="ad-business-row">
              <select aria-label="Business country" required value={country} onChange={e => update({ businessCountry: e.target.value, businessRegion: "" })}>
                {!countryOptions.some(([, name]) => name === country) && <option>{country}</option>}
                {countryOptions.map(([code, name]) => <option key={code} value={name}>{String.fromCodePoint(...Array.from(code, c => c.charCodeAt(0) + 127397))} {name}</option>)}
              </select>
              <select id="business-type" required value={draft.businessType} onChange={e => update({ businessType: e.target.value })}>
                <option value="">Select business type</option>
                {draft.businessType && !businessTypes.includes(draft.businessType) && <option>{draft.businessType}</option>}
                {businessTypes.map(type => <option key={type}>{type}</option>)}
              </select>
            </div>
          </div>
          {field("businessName", "Registered legal business name", 120, { required: true, autoComplete: "organization" })}
          {field("businessNickname", "Nickname", 120, { required: true })}
          <AddressInput id="business-address" label="Business address" value={draft.businessAddress1} countryCode={countryCode}
            onChange={businessAddress1 => update({ businessAddress1 })}
            onSelect={place => update({ businessAddress1: place.address1, businessCity: place.city, businessPostcode: place.postcode, businessRegion: place.region })} />
          {field("businessAddress2", "Apartment, suite, etc (optional)", 150)}
          <div className="ad-business-row">
            {field("businessCity", "City", 80, { required: true })}
            {field("businessPostcode", "Postcode", 20, { required: true })}
          </div>
          <div className="ad-field span">
            <label className="ad-label" htmlFor="business-phone">Phone number</label>
            <div className="ad-business-row">
              <select aria-label="Phone country code" required value={dial} onChange={e => update({ businessPhoneCountry: e.target.value })}>
                {dialOptions.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
              <input id="business-phone" type="tel" required maxLength={40} value={draft.businessPhone}
                onChange={e => update({ businessPhone: e.target.value })} />
            </div>
          </div>
        </Details>
      </section>
      <section>
        <h3>Store contact details</h3>
        <Details icon={Store} title={draft.name || "Store contact"} summary={summary(draft.supportEmail, draft.phone)}>
          {field("name", "Store name", 80, { required: true })}
          {field("supportEmail", "Store contact email", 190, { required: true, type: "email" })}
          {field("phone", "Store phone number", 40, { type: "tel" })}
        </Details>
        <button type="button" className="ad-general-details ad-store-trigger" onClick={() => setEditingAddress(true)}>
          <MapPin size={19} /><span><strong>Store address</strong><small>{address("store") || "Add store address"}</small></span><Pencil size={16} />
        </button>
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
  </form>
  {editingAddress && <StoreAddressDialog value={value} onClose={() => setEditingAddress(false)}
    onBusiness={() => {
      setEditingAddress(false);
      const details = document.querySelector(".ad-general-details.ad-business");
      details.open = true;
      requestAnimationFrame(() => details.querySelector("select").focus());
    }}
    onSaved={saved => {
      setDraft(current => ({ ...saved, ...Object.fromEntries(Object.entries(current).filter(([key, val]) => val !== value[key])) }));
      onSave("general", saved);
      setEditingAddress(false);
      setResult({ text: "Store address saved." });
    }} />}
  </>;
}
