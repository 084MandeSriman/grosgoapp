import { useState } from "react";
import { adminApi } from "../../api.js";
import { Check, Field, gbp, NumberField, ProductPicker, SelectField, TextField } from "./ShippingFields.jsx";

export default function ShippingSimulator({ config, data }) {
  const [items, setItems] = useState({});
  const [destination, setDestination] = useState({ country: "GB", region: "", postcode: "", city: "", address: "", phone: "" });
  const [inputs, setInputs] = useState({ amount: "", packageId: "", lat: "", lon: "" });
  const [useCoordinates, setUseCoordinates] = useState(false);
  const [picking, setPicking] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function simulate(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(await adminApi("/admin/settings/shipping/simulate", { method: "POST", body: {
        config, items: Object.fromEntries(Object.entries(items).map(([id, qty]) => [id, Number(qty)])),
        destination, amount: inputs.amount, packageId: inputs.packageId,
        coordinates: useCoordinates ? { lat: Number(inputs.lat), lon: Number(inputs.lon) } : undefined,
      } }));
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <>
    <h2>Shipping simulator</h2><p>Calculate options using the current draft without saving or placing an order.</p>
    <form className="shipping-stack" onSubmit={simulate}>
      <section className="shipping-box shipping-stack">
        <div className="ad-users-head"><h3>Cart</h3><button type="button" className="ad-btn" onClick={() => setPicking(true)}>Select products</button></div>
        {!Object.keys(items).length && <p>No products selected.</p>}
        {Object.entries(items).map(([id, qty]) => <div key={id} className="shipping-row">
          <Field label={`Quantity for ${result?.inventory.find((row) => String(row.id) === id)?.name ?? `product #${id}`}`}
            type="number" step="1" min="1" max="99" required value={qty} onChange={(event) => setItems({ ...items, [id]: event.target.value })} />
          <button className="ad-btn" type="button" onClick={() => setItems(Object.fromEntries(Object.entries(items).filter(([key]) => key !== id)))}>Remove</button>
        </div>)}
        <NumberField draft={inputs} setDraft={setInputs} name="amount" label="Override order amount (£, optional)" required={false} />
        <SelectField draft={inputs} setDraft={setInputs} name="packageId" label="Package" options={[
          ["", "Automatic package"], ...config.packages.map(({ id, name }) => [id, name]),
        ]} />
      </section>
      <section className="shipping-box shipping-stack">
        <h3>Destination</h3>
        <div className="shipping-grid">
          <TextField draft={destination} setDraft={setDestination} name="country" label="Country code" pattern="[A-Z]{2}" maxLength={2} required />
          {data.subdivisions[destination.country] ? <SelectField draft={destination} setDraft={setDestination} name="region" label="Subdivision"
            options={[["", "Not specified"], ...Object.entries(data.subdivisions[destination.country])]} /> :
            <TextField draft={destination} setDraft={setDestination} name="region" label="Subdivision code" maxLength={45} />}
          <TextField draft={destination} setDraft={setDestination} name="postcode" label="Postal code" maxLength={20} />
          <TextField draft={destination} setDraft={setDestination} name="city" label="Town or city" />
          <TextField draft={destination} setDraft={setDestination} name="address" label="Address" />
          <TextField draft={destination} setDraft={setDestination} name="phone" label="Contact phone (local delivery)" type="tel" />
        </div>
        <Check checked={useCoordinates} onChange={setUseCoordinates}>Use test destination coordinates</Check>
        {useCoordinates && <div className="shipping-grid">
          <NumberField draft={inputs} setDraft={setInputs} name="lat" label="Latitude" min={-90} max={90} step="any" />
          <NumberField draft={inputs} setDraft={setInputs} name="lon" label="Longitude" min={-180} max={180} step="any" />
        </div>}
      </section>
      <div><button className="ad-btn primary" disabled={busy || !Object.keys(items).length}>{busy ? "Calculating…" : "Calculate delivery options"}</button></div>
      {error && <p role="alert">{error}</p>}
    </form>
    {result && <section className="shipping-box shipping-stack" aria-live="polite">
      <h3>Delivery options</h3><p>Rate basis {gbp(result.amount / 100)} before discounts{result.simulated ? " · Test destination coordinates" : ""}</p>
      {!result.methods.length && <p>No eligible methods.</p>}
      {result.methods.map((method) => <details className="shipping-zone" key={method.id}>
        <summary><b>{method.name}</b><span> · {method.kind} · {gbp(method.price / 100)}</span></summary>
        {method.estimate && <p>Estimated {method.estimate.earliest} to {method.estimate.latest}</p>}
        {method.transfer && <p>Store transfer required.</p>}
        {method.details && <p>{method.details}</p>}
        {method.components?.map((component) => <div key={JSON.stringify(component.id)} className="shipping-row">
          <div><b>{component.profile} / {component.group} / {component.zone}</b>
            <small>{component.weight == null ? "Weight unavailable" : `${component.weight} g including ${component.tare} g package tare`}
              {component.package && ` · ${component.package}`}</small>
            {component.tier && <small>Tier {component.tier.min} to {component.tier.max ?? "unbounded"} {component.tier.unit || "GBP"}</small>}
            {component.estimate && <small>Processing {component.estimate.processing.min}–{component.estimate.processing.max} business days · Transit {component.transit.min}–{component.transit.max} business days</small>}
            {component.freeQualified && <small>Free-shipping threshold met</small>}
            {component.provider && <small>{component.provider} · {gbp(component.providerPence / 100)} base · {component.percent}% + {gbp(component.fixed / 100)}</small>}
            {component.backup && <small>Backup rate used</small>}</div>
          <b>{gbp(component.price / 100)}</b>
        </div>)}
      </details>)}
      <h3>Weight and inventory</h3>
      {result.inventory.map((item) => <div className="shipping-row" key={item.id}><b>{item.name}</b>
        <small>{result.weightBreakdown.find(({ id }) => id === item.id)?.grams ?? "Unknown"} g per physical unit · {Object.entries(item.inventory).map(([location, stock]) => `${location}: ${stock}`).join(" · ")}</small></div>)}
      {result.reasons.length > 0 && <><h3>Eligibility notes</h3><ul>{result.reasons.map((message) => <li key={message}>{message}</li>)}</ul></>}
    </section>}
    {picking && <ProductPicker selected={Object.keys(items).map(Number)} onClose={() => setPicking(false)} onDone={(ids) => {
      setItems(Object.fromEntries(ids.map((id) => [id, items[id] ?? 1])));
      setPicking(false);
    }} />}
  </>;
}
