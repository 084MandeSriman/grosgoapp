import { useState } from "react";
import { ChevronRight, CirclePlus, MapPin, Package, Tag, Truck } from "lucide-react";
import {
  blankRate, Check, EditDialog, Field, gbp, NumberField, ProductPicker, RateFields, recordId, replaceRecord,
  SelectField, ShippingDialog, ShippingNameField, ShippingRatePreview, TextArea, TextField, TimeFields, toggleValue, weightOptions, ZoneFields,
} from "./ShippingFields.jsx";
import { Actions, confirmed, rateValidator, ShippingDestinationIcon } from "./ShippingProfile.jsx";

const blankLocal = () => ({ enabled: false, mode: "postcode", unit: "mi", neighbours: false, zones: [] });
const blankPickup = () => ({ enabled: false, processing: null, transferProcessing: null, sources: [], exclusions: [], instructions: "" });
const blankZone = () => ({ id: recordId(), name: "", postcodes: "", radius: "", minimum: 0, price: 0, instructions: "", rules: [] });
const packageBlank = () => ({ id: recordId(), name: "", type: "Box", length: "", width: "", height: "",
  dimensionUnit: "cm", weight: 0, unit: "kg", default: false });

function LocalFields({ local, setLocal, geocoding }) {
  const change = (key, value) => setLocal({ ...local, [key]: value });
  return <>
    <Check checked={local.enabled} onChange={(value) => change("enabled", value)}>Deliver orders directly from this location</Check>
    <SelectField draft={local} setDraft={setLocal} name="mode" label="Delivery area mode" options={[["postcode", "Postal codes"], ["radius", "Delivery radius"]]} />
    {local.mode === "radius" && <>
      <SelectField draft={local} setDraft={setLocal} name="unit" label="Radius unit" options={[["mi", "Miles"], ["km", "Kilometres"]]} />
      <Check checked={local.neighbours} onChange={(value) => change("neighbours", value)}>Include neighbouring regions in the same country</Check>
      <p>{geocoding ? "Address verification adapter configured. Distances are straight-line estimates." : "Address verification is not connected. Radius delivery will remain unavailable."}</p>
    </>}
    {local.zones.map((zone) => {
      const update = (value) => change("zones", replaceRecord(local.zones, value));
      return <section className="shipping-box shipping-stack" key={zone.id}>
        <TextField draft={zone} setDraft={update} name="name" label="Delivery zone name" required maxLength={128} />
        {local.mode === "postcode"
          ? <TextArea draft={zone} setDraft={update} name="postcodes" label="Postal codes (one per line or comma separated; use * after an area or outward code)" required maxLength={3000} rows={3} />
          : <NumberField draft={zone} setDraft={update} name="radius" label="Maximum delivery radius" min={0.01} max={local.unit === "mi" ? 100 : 160} />}
        <div className="shipping-grid">
          <NumberField draft={zone} setDraft={update} name="minimum" label="Minimum order price (£)" />
          <NumberField draft={zone} setDraft={update} name="price" label="Delivery price (£)" />
        </div>
        <TextArea draft={zone} setDraft={update} name="instructions" label="Delivery information" maxLength={1000} rows={3} />
        {zone.rules.map((rule, index) => {
          const setRule = (value) => update({ ...zone, rules: zone.rules.map((entry, position) => position === index ? value : entry) });
          return <div className="shipping-grid" key={rule.id ?? index}>
            <NumberField draft={rule} setDraft={setRule} name="min" label="Conditional minimum (£)" />
            <NumberField draft={rule} setDraft={setRule} name="price" label="Conditional price (£)" />
            <button className="ad-btn" type="button" onClick={() => update({ ...zone, rules: zone.rules.filter((_, position) => index !== position) })}>Remove rule</button>
          </div>;
        })}
        <div className="ad-settings-actions">
          <button className="ad-btn" type="button" disabled={zone.rules.length >= 3} onClick={() => update({ ...zone, rules: [...zone.rules, { id: recordId(), min: "", price: "" }] })}>Add pricing rule</button>
          <button className="ad-btn" type="button" onClick={() => confirmed("Remove this local delivery zone? Some postcodes may lose coverage.", () => change("zones", local.zones.filter(({ id }) => id !== zone.id)))}>Remove zone</button>
        </div>
        <small>The highest qualifying minimum sets this zone’s price. The last rule has no upper limit.</small>
      </section>;
    })}
    <button className="ad-btn" type="button" disabled={local.zones.length >= 10} onClick={() => change("zones", [...local.zones, blankZone()])}>Add zone</button>
  </>;
}

function PickupFields({ pickup, setPickup, location, locations, collections }) {
  const change = (key, value) => setPickup({ ...pickup, [key]: value });
  return <>
    <Check checked={pickup.enabled} onChange={(value) => change("enabled", value)}>Let customers pick up at this location</Check>
    <h4>Expected pickup processing time</h4>
    <TimeFields value={pickup.processing} onChange={(value) => change("processing", value)} />
    <TextArea draft={pickup} setDraft={setPickup} name="instructions" label="Ready-for-pickup instructions" rows={3} maxLength={1000} />
    <h4>Store-transfer sources</h4>
    {locations.filter(({ id }) => id !== location.id).map((source) => <Check key={source.id} checked={pickup.sources.includes(source.id)}
      onChange={() => change("sources", toggleValue(pickup.sources, source.id))}>{source.name}{!source.active || !source.online ? " · Ineligible" : ""}</Check>)}
    {pickup.sources.length > 0 && <><h4>Processing time when a transfer is needed</h4>
      <TimeFields value={pickup.transferProcessing} onChange={(value) => change("transferProcessing", value)} />
      <details><summary>Transfer-excluded collections ({pickup.exclusions.length})</summary>
        {collections.map((collection) => <Check key={collection.id} checked={pickup.exclusions.includes(Number(collection.id))}
          onChange={() => change("exclusions", toggleValue(pickup.exclusions, Number(collection.id)))}>{collection.title}</Check>)}
      </details></>}
    <div className="shipping-box"><b>Checkout preview</b><p>Pickup at {location.name} · Free</p>
      {pickup.processing && <p>Estimated ready in {pickup.processing.min}–{pickup.processing.max || pickup.processing.min} business days.</p>}
      {pickup.instructions && <p>{pickup.instructions}</p>}</div>
  </>;
}

export function LocationsEditor({ mode, draft, data, update, focusLocation }) {
  const [dialog, setDialog] = useState(() => draft.locations.find(({ id }) => id === focusLocation) ?? null);
  const heading = { local: "Local delivery", pickup: "Pickup in store" };
  return <>
    <h2>{heading[mode]}</h2>
    {draft.locations.map((location) => <section className="shipping-box shipping-row" key={location.id}>
      <div><b>{location.name}</b><small>{location.address || "Address unset"}</small>
        <small>{!location.active ? "Inactive" : !location.online ? "Online fulfillment disabled" : "Online fulfillment"}
          {location[mode]?.enabled ? " · Configured" : " · Disabled"}</small></div>
      <button className="ad-btn" onClick={() => setDialog(location)}>Configure</button>
    </section>)}
    {dialog && <EditDialog title={`${heading[mode]} · ${dialog.name}`} value={dialog} onClose={() => setDialog(null)} onDone={(value) => {
      update("locations", replaceRecord(draft.locations, value)); setDialog(null);
    }} validate={(value) => {
      if (mode === "local" && value.local?.enabled && !value.local.zones.length) throw Error("Add a delivery zone first.");
    }}>
      {(location, setLocation) => <>
        {(!location.active || !location.online) && <p>This location will remain ineligible until enabled for online fulfillment.</p>}
        {mode === "local" ? <LocalFields local={location.local ?? blankLocal()} setLocal={(local) => setLocation({ ...location, local })}
          geocoding={data.capabilities.geocoding} /> :
          <PickupFields pickup={location.pickup ?? blankPickup()} setPickup={(pickup) => setLocation({ ...location, pickup })}
            location={location} locations={draft.locations} collections={data.collections} />}
      </>}
    </EditDialog>}
  </>;
}

export function PackagesEditor({ draft, update }) {
  const [editing, setEditing] = useState(null);
  const [assignment, setAssignment] = useState(null);
  const makeDefault = (list, id) => list.map((row) => ({ ...row, default: row.id === id }));
  return <>
    <div className="ad-users-head"><h2>Packages</h2><button className="ad-btn" onClick={() => setEditing({ ...packageBlank(), default: !draft.packages.length })}>Add package</button></div>
    {!draft.packages.length && <p>No packages configured. Simulator weights exclude package tare until a default package is saved.</p>}
    {draft.packages.map((pack) => <div className="shipping-box shipping-row" key={pack.id}>
      <div><b>{pack.name}{pack.default ? " · Store default" : ""}</b><small>{pack.type} · {pack.length} × {pack.width} × {pack.height} {pack.dimensionUnit} · {pack.weight} {pack.unit} empty</small>
        <small>{Object.values(draft.variantPackages).filter((id) => id === pack.id).length} product package assignments</small></div>
      <Actions label={`Actions for ${pack.name}`}>
        <button className="ad-btn" onClick={() => setEditing(pack)}>Edit</button>
        <button className="ad-btn" onClick={() => setAssignment(pack)}>Assign products</button>
        {!pack.default && <>
          <button className="ad-btn" onClick={() => update("packages", makeDefault(draft.packages, pack.id))}>Set as default</button>
          <button className="ad-btn" onClick={() => confirmed("Delete this package and clear its product assignments?", () => {
            update({ packages: draft.packages.filter(({ id }) => id !== pack.id),
              variantPackages: Object.fromEntries(Object.entries(draft.variantPackages).filter(([, id]) => id !== pack.id)) });
          })}>Delete</button>
        </>}
      </Actions>
    </div>)}
    {editing && <EditDialog title="Package details" value={editing} onClose={() => setEditing(null)} onDone={(pack) => {
      const next = replaceRecord(draft.packages, pack);
      update("packages", pack.default ? makeDefault(next, pack.id) : next);
      setEditing(null);
    }} validate={(pack) => { if (!pack.default && !draft.packages.some((other) => other.id !== pack.id && other.default)) throw Error("Keep one default package."); }}>
      {(pack, setPack) => <>
        <TextField draft={pack} setDraft={setPack} name="name" label="Package name" maxLength={128} required />
        <SelectField draft={pack} setDraft={setPack} name="type" label="Package type" options={["Box", "Envelope", "Soft pack"]} />
        <div className="shipping-grid">
          {["length", "width", "height"].map((name) => <NumberField key={name} draft={pack} setDraft={setPack} name={name}
            label={name[0].toUpperCase() + name.slice(1)} min={pack.type === "Envelope" && name === "height" ? 0 : 0.01} max={10000} />)}
          <SelectField draft={pack} setDraft={setPack} name="dimensionUnit" label="Dimension unit" options={["cm", "in"]} />
          <NumberField draft={pack} setDraft={setPack} name="weight" label="Empty weight" max={10000} step="0.001" />
          <SelectField draft={pack} setDraft={setPack} name="unit" label="Weight unit" options={weightOptions} />
        </div>
        <Check checked={pack.default} onChange={(value) => setPack({ ...pack, default: value })}>Use as default package</Check>
      </>}
    </EditDialog>}
    {assignment && <ProductPicker selected={Object.entries(draft.variantPackages).filter(([, id]) => id === assignment.id).map(([id]) => Number(id))}
      onClose={() => setAssignment(null)} onDone={(ids) => {
        const next = Object.fromEntries(Object.entries(draft.variantPackages).filter(([, id]) => id !== assignment.id));
        for (const id of ids) next[id] = assignment.id;
        update("variantPackages", next);
        setAssignment(null);
      }} />}
  </>;
}

export function CalendarEditor({ calendar, update }) {
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return <section className="shipping-box shipping-stack">
    <h2>Delivery expectations</h2>
    <div className="shipping-grid">
      <NumberField draft={calendar} setDraft={update} name="min" label="Minimum processing days" step="1" max={365} />
      <NumberField draft={calendar} setDraft={update} name="max" label="Maximum processing days" step="1" max={365} min={Number(calendar.min)} />
      <TextField draft={calendar} setDraft={update} name="timeZone" label="Location timezone (IANA)" maxLength={80} required />
      <TextField draft={calendar} setDraft={update} name="cutoff" label="Daily cutoff time" type="time" required />
    </div>
    <h3>Business days</h3><div className="ad-settings-actions">{names.map((name, index) => <Check key={name} checked={calendar.days.includes(index)}
      onChange={() => update({ ...calendar, days: toggleValue(calendar.days, index) })}>{name}</Check>)}</div>
    <Field label="Blackout dates (YYYY-MM-DD, one per line)"><textarea rows={3} value={calendar.holidays.join("\n")}
      onChange={(event) => update({ ...calendar, holidays: event.target.value.split("\n") })} /></Field>
    <SelectField draft={calendar} setDraft={update} name="source" label="Calculated option transit source" options={[
      ["manual", "Use manually configured transit"], ["provider", "Use provider transit when supplied"],
    ]} />
    <p>Checkout shows estimated dates after processing and transit. Use the simulator to preview a real basket.</p>
  </section>;
}

export function ReferenceProfile({ reference, profiles, collections, config, data, onCreate }) {
  const [preview, setPreview] = useState(null);
  const [newRate, setNewRate] = useState(null);
  const close = () => setPreview(null);
  const { calculated, express } = reference;
  const previewTitles = { zone: "Shipping zone preview", rate: "Shipping option preview", express: "Express shipping option" };
  return <article className="shipping-profile-layout">
    <div className="ad-users-head">
      <div><h2>Manage shipping profile</h2><small>Reference profile. Create a custom profile to configure checkout rates.</small></div>
      <Actions label="Profile actions"><button type="button" className="ad-btn" onClick={() => onCreate()}>Create custom profile</button></Actions>
    </div>
    <section className="shipping-box shipping-profile-card">
      <ShippingNameField label="Profile name" value={reference.name} />
    </section>
    <section className="shipping-stack">
      <h3>Products</h3>
      <button type="button" className="shipping-box shipping-profile-card shipping-profile-row" onClick={() => setPreview("products")}>
        <Tag size={18} /><span>Browse catalog products</span><ChevronRight size={17} />
      </button>
    </section>
    <section className="shipping-stack">
      <h3>Fulfill from</h3>
      <div className="shipping-box shipping-profile-card shipping-profile-row">
        <MapPin size={18} /><span><strong>{reference.origin.name}</strong><small>{reference.origin.address}</small></span>
      </div>
    </section>
    <section className="shipping-stack">
      <h3>Ship to</h3>
      <div className="shipping-profile-zone">
        <div className="shipping-profile-row shipping-profile-zone-header">
          <ShippingDestinationIcon country="GB" /><span><strong>{reference.zone}</strong><small>{reference.destination}</small></span>
          <Actions label={"Actions for " + reference.zone}>
            <button type="button" className="ad-btn" onClick={() => setPreview("zone")}>View zone</button>
          </Actions>
        </div>
        <div className="shipping-profile-row shipping-profile-rate">
          <Truck size={18} /><span><strong>{express.name}</strong><small>{express.min}&ndash;{express.max} business days</small></span>
          <span className="shipping-price">{gbp(express.price)}</span>
          <Actions label={"Actions for " + express.name}>
            <button type="button" className="ad-btn" onClick={() => setPreview("express")}>View option</button>
          </Actions>
        </div>
        <div className="shipping-profile-row shipping-profile-rate">
          <span className="shipping-carrier-icon"><Package size={16} /></span>
          <details className="shipping-profile-service"><summary><strong>{calculated.provider}</strong>
            <small>1 service &middot; Handling fee {calculated.percent}% &middot; Calculated transit time</small>
          </summary><p>{calculated.service}</p></details>
          <span className="shipping-price">Calculated</span>
          <Actions label={"Actions for " + calculated.provider}>
            <button type="button" className="ad-btn" onClick={() => setPreview("rate")}>View option</button>
          </Actions>
        </div>
        <button type="button" className="ad-btn shipping-profile-rate-add" onClick={() => {
          setNewRate({ ...blankRate(), price: 0 });
          setPreview("add-rate");
        }}><CirclePlus size={17} aria-hidden="true" /> Add shipping option</button>
      </div>
    </section>
    <section className="shipping-stack">
      <h3>Not fulfilling from</h3>
      <div className="shipping-box shipping-profile-card shipping-profile-row">
        <MapPin size={18} /><span><strong>{reference.inactive.name}</strong><small>{reference.inactive.address}</small></span>
        <span className="shipping-price">Inactive</span>
      </div>
    </section>
    {preview === "products" && <ProductPicker catalog selected={[]} profiles={profiles} collections={collections} onClose={close} onDone={(items) => { close(); onCreate(items); }} />}
    {preview === "add-rate" && <EditDialog title="Add shipping option" variant="shipping-option-dialog" value={newRate}
      onClose={close} validate={rateValidator} onDone={(rate) => { setNewRate(rate); setPreview("add-zone"); }}>
      {(draft, setDraft) => <RateFields draft={draft} setDraft={setDraft} connected={data.capabilities.carrier && config.integrations.carrier} providers={data.capabilities.providers} />}
    </EditDialog>}
    {preview === "add-zone" && <EditDialog title="Choose destinations for the new shipping option" variant="shipping-zone-dialog"
      value={{ id: recordId(), name: reference.zone, destinations: [], rates: [newRate] }} onClose={close}
      validate={({ destinations }) => { if (!destinations.length) throw Error("Choose at least one destination."); }}
      onDone={(zone) => {
        const origin = config.locations.find(({ name, active, online }) => name === reference.origin.name && active && online);
        close();
        onCreate([], [{ id: recordId(), name: reference.origin.name, locations: origin ? [origin.id] : [], zones: [zone] }]);
      }}>
      {(draft, setDraft) => <ZoneFields draft={draft} setDraft={setDraft} countries={data.countries} subdivisions={data.subdivisions} markets={config.markets} />}
    </EditDialog>}
    {previewTitles[preview] && <ShippingDialog title={previewTitles[preview]} onClose={close} variant={preview === "zone" ? "shipping-zone-dialog" : "shipping-option-dialog"}>
      <div className="shipping-stack">
        {preview === "zone" && <>
          <ShippingNameField label="Zone name" value={reference.zone} />
          <section className="shipping-region-picker">
            <h4>Regions</h4>
            <div className="shipping-profile-row"><span aria-hidden="true">&#127468;&#127463;</span><span>{reference.destination}</span></div>
            <small>Exact region selections are unavailable in the reference.</small>
          </section>
        </>}
        {preview === "express" && <>
          <section className="shipping-box"><Field label="Name" value={express.name} readOnly /></section>
          <section className="shipping-box shipping-stack"><div className="shipping-rate-fields">
            <Field label="Rate type" value="Flat" readOnly />
            <Field label="Price" value={gbp(express.price)} readOnly />
            <Field label="Transit time" value={express.min + " to " + express.max + " business days"} readOnly />
          </div><h4>Example at checkout</h4>
          <ShippingRatePreview name={express.name} transit={express} price={gbp(express.price)} /></section>
        </>}
        {preview === "rate" && <>
          <Field label="Name" value={calculated.provider} readOnly />
          <div className="shipping-grid"><Field label="Rate type" value="Carrier or app calculated" readOnly /><Field label="Carrier or app" value={calculated.provider} readOnly /></div>
          <Field label="Shipping service" value={calculated.service} readOnly />
          <Check checked disabled>Automatically include new services when available</Check>
          <div className="shipping-grid"><Field label="Handling fee (%)" value={calculated.percent} readOnly /><Field label="Fixed handling fee (GBP)" value="0.00" readOnly /></div>
          <h4>Example at checkout</h4><div className="shipping-checkout-preview"><strong>{calculated.service}</strong><span className="shipping-price">Calculated</span></div>
        </>}
        <div className="ad-settings-actions"><button type="button" className="ad-btn" onClick={close}>Close</button></div>
      </div>
    </ShippingDialog>}
  </article>;
}
