import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { adminApi } from "../../api.js";
import AddressInput from "./AddressInput.jsx";
import { countryOptions } from "./addressSearch.js";

export default function StoreAddressDialog({ value, onClose, onBusiness, onSaved }) {
  const dialog = useRef(null);
  const [fields, setFields] = useState(() => ({
    storeAddress1: value.storeAddress1, storeAddress2: value.storeAddress2,
    storeCity: value.storeCity, storePostcode: value.storePostcode,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const country = value.businessCountry || value.storeCountry || "United Kingdom";
  const code = countryOptions.find(([id, name]) => country === id || name === country)?.[0];
  const flag = code ? String.fromCodePoint(...Array.from(code, c => c.charCodeAt(0) + 127397)) : "";
  const changed = Object.keys(fields).some(key => fields[key] !== value[key]) || !value.storeAddressPublished;
  const complete = [fields.storeAddress1, fields.storeCity, fields.storePostcode].every(v => v.trim());
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  function update(changes) {
    setFields(current => ({ ...current, ...changes }));
    setError("");
  }
  function field(key, label, maxLength) {
    return <label className="ad-field">{label}
      <input value={fields[key]} required={key !== "storeAddress2"} maxLength={maxLength}
        onChange={e => update({ [key]: e.target.value })} />
    </label>;
  }
  async function save(event) {
    event.preventDefault();
    if (!changed || !complete || busy) return;
    setBusy(true);
    try {
      const response = await adminApi("/admin/settings/general/store-address", { method: "PUT", body: fields });
      onSaved(response.value);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return <dialog ref={dialog} className="ad-store-dialog ad-business" aria-labelledby="store-dialog-title"
    onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        <header><h2 id="store-dialog-title">Edit store address</h2>
          <button type="button" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </header>
        <p>Your customers can see this information.</p>
        <div>
          <label className="ad-field">Company name
            <input disabled value={value.businessName || value.storeAddressName || value.name} />
          </label>
          <p>Change company name in <button type="button" onClick={onBusiness}>business details</button></p>
        </div>
        <div>
          <label className="ad-field">Country/region
            <select disabled><option>{flag} {country}</option></select>
          </label>
          <p>Change country in <button type="button" onClick={onBusiness}>business details</button></p>
        </div>
        <AddressInput id="store-address" label="Address" value={fields.storeAddress1} countryCode={code}
          onChange={storeAddress1 => update({ storeAddress1 })}
          onSelect={place => update({ storeAddress1: place.address1, storeCity: place.city, storePostcode: place.postcode })} />
        {field("storeAddress2", "Apartment, suite, etc", 150)}
        <div className="ad-business-row">
          {field("storeCity", "City", 80)}
          {field("storePostcode", "Postcode", 20)}
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={!changed || !complete || busy}>{busy ? "Saving..." : "Save"}</button>
        </footer>
      </fieldset>
    </form>
  </dialog>;
}
