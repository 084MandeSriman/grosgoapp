import { useState } from "react";
import { ChevronRight, CirclePlus, Ellipsis, MapPin, Package, Tag, Truck } from "lucide-react";
import {
  blankRate, Check, EditDialog, Field, gbp, ProductPicker, RateFields, recordId, replaceRecord,
  ShippingNameField, TextField, toggleValue, ZoneFields,
} from "./ShippingFields.jsx";

export function Actions({ label, children }) {
  return <details className="shipping-actions"><summary aria-label={label}><Ellipsis size={20} /></summary><div>{children}</div></details>;
}

export function ShippingDestinationIcon({ country }) {
  if (country !== "GB") return <MapPin size={19} aria-hidden="true" />;
  return <svg className="shipping-destination-flag" viewBox="0 0 60 36" aria-hidden="true">
    <rect width="60" height="36" fill="#12326a" />
    <path d="M0 0l60 36M60 0L0 36" stroke="#fff" strokeWidth="8" />
    <path d="M0 0l60 36M60 0L0 36" stroke="#bc2641" strokeWidth="3" />
    <path d="M30 0v36M0 18h60" stroke="#fff" strokeWidth="12" />
    <path d="M30 0v36M0 18h60" stroke="#bc2641" strokeWidth="7" />
  </svg>;
}

export function confirmed(message, action) {
  if (window.confirm(message)) action();
}

function locationLabel(location) {
  return !location.active ? "Inactive" : !location.online ? "Online fulfillment disabled" : "Online fulfillment";
}

function LocationPicker({ group, locations, onClose, onDone }) {
  const [query, setQuery] = useState("");
  return <EditDialog title="Manage location group" value={group} onClose={onClose} onDone={onDone}>
    {(draft, setDraft) => <>
      <TextField draft={draft} setDraft={setDraft} name="name" label="Group name" required maxLength={128} />
      <Field label="Search locations" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      {locations.filter((location) => `${location.name} ${location.address}`.toLowerCase().includes(query.toLowerCase())).map((location) =>
        <div className="shipping-box" key={location.id}>
          <Check checked={draft.locations.includes(location.id)}
            onChange={() => setDraft({ ...draft, locations: toggleValue(draft.locations, location.id) })}>
            {location.name} · {locationLabel(location)}
          </Check>
          {location.address && <small>{location.address}</small>}
        </div>)}
      <p>Locations selected here move out of their previous group in this profile. Zones and rates stay in their original groups.</p>
    </>}
  </EditDialog>;
}

const zoneValidator = (group) => (draft) => {
  if (!draft.destinations.length) throw Error("Choose at least one destination.");
  const existing = group.zones.filter(({ id }) => id !== draft.id).flatMap(({ destinations }) => destinations);
  if (draft.destinations.some((candidate) => existing.some((entry) => entry.country === candidate.country &&
    (!entry.regions || !candidate.regions || candidate.regions.some((region) => entry.regions.includes(region)))))) {
    throw Error("This destination overlaps another zone in the group.");
  }
};

export function rateValidator(draft) {
  if (draft.transit?.max !== "" && draft.transit && Number(draft.transit.max) < Number(draft.transit.min)) throw Error("Transit maximum must be at least the minimum.");
  if (draft.type === "carrier" && !draft.carrier?.provider.trim()) throw Error("Choose a carrier or app provider.");
  if (!["weight", "amount"].includes(draft.type)) {
    if (draft.type === "flat" && Number(draft.price) === 0 && draft.free !== null) throw Error("This rate is already free.");
    return;
  }
  if (!draft.ranges.length) throw Error("Add at least one range.");
  const units = { g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125 };
  const ranges = draft.ranges.map((row) => {
    const normal = (value) => Math.round(Number(value) * (draft.type === "weight" ? units[row.unit] : 100));
    return { min: normal(row.min), max: row.max === null || row.max === "" ? Infinity : normal(row.max) };
  }).sort((a, b) => a.min - b.min);
  if (ranges.some((row, index) => row.max <= row.min || (ranges[index + 1] && row.max > ranges[index + 1].min))) {
    throw Error("Ranges overlap or end before they begin. Maximums are exclusive.");
  }
  if (draft.free !== null && draft.ranges.every((row) => Number(row.price) === 0)) throw Error("All tiers are already free.");
}

export default function ShippingProfile({ profile, config, data, onChange, onAssign, onRemove, onBack }) {
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const group = profile.groups.find(({ id }) => id === dialog?.group);
  const zone = group?.zones.find(({ id }) => id === dialog?.zone);
  const changeGroup = (next) => onChange({ ...profile, groups: replaceRecord(profile.groups.map((row) => ({
    ...row, locations: row.id === next.id ? row.locations : row.locations.filter((location) => !next.locations.includes(location)),
  })), next) });
  const changeZone = (next) => changeGroup({ ...group, zones: replaceRecord(group.zones, next) });
  const changeRate = (next) => changeZone({ ...zone, rates: replaceRecord(zone.rates, next) });
  const byId = new Map(config.locations.map((entry) => [entry.id, entry]));
  const missing = config.locations.filter((location) => !profile.groups.some((group) => group.locations.includes(location.id)));
  const connected = data.capabilities.carrier && config.integrations.carrier;
  return <article className="shipping-profile-layout">
    <div className="ad-users-head"><button className="ad-btn" onClick={onBack}>← Shipping and delivery</button>
      {profile.id !== "general" && <Actions label="Profile actions">
        <button type="button" className="ad-btn" onClick={() => confirmed("Delete this profile and return its products to General? Its zones and rates will be removed on save.", onRemove)}>Delete custom profile</button>
      </Actions>}
    </div>
    <h2>Manage shipping profile</h2>
    <section className="shipping-box shipping-profile-card">
      <ShippingNameField label="Profile name" value={profile.name} onChange={(event) => onChange({ ...profile, name: event.target.value })} />
    </section>
    <section className="shipping-stack">
      <h3>Products</h3>
      {profile.id === "general" ? <p>Products without a custom shipping profile.</p> :
        <button type="button" className="shipping-box shipping-profile-card shipping-profile-row" onClick={() => setDialog({ type: "products" })}>
          <Tag size={18} /><span>{profile.items.length} product assignments · {profile.items.length} default variants</span><ChevronRight size={16} />
        </button>}
    </section>
    <section className="shipping-stack">
      <div className="ad-users-head"><h3>Fulfill from</h3><button className="ad-btn" onClick={() => setDialog({ type: "group", value: {
        id: recordId(), name: "New location group", locations: [], zones: [],
      } })}>＋ Location</button></div>
      {!profile.groups.length && <p>No fulfillment groups configured. This profile currently offers no shipping rates.</p>}
      {profile.groups.map((entry) => <section className="shipping-stack shipping-profile-group" key={entry.id}>
        <div className="ad-users-head"><h4>{entry.name}</h4><Actions label="Location group actions">
          <button className="ad-btn" onClick={() => setDialog({ type: "group", value: entry })}>Manage group and move locations</button>
          <button className="ad-btn" onClick={() => confirmed("Remove this group and its zones? Underlying inventory locations will be kept.", () => {
            onChange({ ...profile, groups: profile.groups.filter(({ id }) => id !== entry.id) });
          })}>Remove group</button>
        </Actions></div>
        {entry.locations.map((id) => {
          const location = byId.get(id);
          return <div className="shipping-box shipping-profile-card shipping-profile-row" key={id}><MapPin size={18} /><div><b>{location.name}</b><small>{location.address || "Address unset"} · {locationLabel(location)}</small></div>
            <Actions label={`Actions for ${location.name}`}>
              <button className="ad-btn" onClick={() => confirmed("Stop shipping from this location in this group? Orders may lose coverage.", () =>
                changeGroup({ ...entry, locations: entry.locations.filter((value) => value !== id) }))}>Stop shipping</button>
            </Actions></div>;
        })}
        <h4>Ship to</h4>
        {(!entry.locations.some((id) => byId.get(id)?.active && byId.get(id)?.online) || !entry.zones.some(({ rates }) => rates.some((rate) => rate.type !== "carrier" || connected || rate.carrier?.backup != null))) &&
          <p role="status">This group has no currently usable shipping options.</p>}
        {entry.zones.map((destination) => <section className="shipping-profile-zone" key={destination.id}>
          <div className="shipping-profile-row shipping-profile-zone-header"><ShippingDestinationIcon country={destination.destinations.length === 1 ? destination.destinations[0].country : undefined} /><div><b>{destination.name}</b><small>{destination.destinations.map(({ country, regions }) =>
            `${data.countries[country] ?? country}${regions ? ` (${regions.length} subdivisions)` : ""}`).join(", ")}</small></div>
            <Actions label={`Actions for ${destination.name}`}>
              <button className="ad-btn" onClick={() => setDialog({ type: "zone", value: destination, group: entry.id })}>Edit zone</button>
              <button className="ad-btn" onClick={() => confirmed("Delete this zone and all its shipping options?", () =>
                changeGroup({ ...entry, zones: entry.zones.filter(({ id }) => id !== destination.id) }))}>Delete zone</button>
            </Actions>
          </div>
          {destination.rates.map((rate) => <div className="shipping-profile-row shipping-profile-rate" key={rate.id}>
            {rate.type === "carrier" ? <span className="shipping-carrier-icon"><Package size={16} /></span> : <Truck size={18} />}<div><b>{rate.name}</b><small>{rate.transit ? `${rate.transit.min}–${rate.transit.max || rate.transit.min} business days` : "Transit time unset"}
              {rate.carrier && ` · ${rate.carrier.provider} · ${rate.carrier.percent}% handling · ${connected ? "Adapter configured" : "Not connected"}`}</small>
              {rate.carrier?.services.length > 0 && <details><summary>Selected services</summary>{rate.carrier.services.join(", ")}</details>}</div>
            <span className="shipping-price">{rate.type === "flat" ? Number(rate.price) === 0 ? "Free" : gbp(rate.price) : rate.type === "carrier" ? "Calculated" : "Tiered"}</span>
            <Actions label={`Actions for ${rate.name}`}>
              <button className="ad-btn" onClick={() => setDialog({ type: "rate", value: rate, zone: destination.id, group: entry.id })}>Edit option</button>
              <button className="ad-btn" onClick={() => confirmed("Remove this shipping option? Checkout coverage may change.", () =>
                changeGroup({ ...entry, zones: replaceRecord(entry.zones, { ...destination, rates: destination.rates.filter(({ id }) => id !== rate.id) }) }))}>Remove option</button>
            </Actions>
          </div>)}
          <button className="ad-btn shipping-profile-rate-add" onClick={() => setDialog({ type: "rate", value: blankRate(), zone: destination.id, group: entry.id })}><CirclePlus size={17} aria-hidden="true" /> Add shipping option</button>
        </section>)}
        <button className="ad-btn shipping-profile-add" onClick={() => setDialog({ type: "zone", value: { id: recordId(), name: "", destinations: [], rates: [] }, group: entry.id })}>＋ Zone</button>
      </section>)}
    </section>
    <section className="shipping-stack">
      <h3>Not fulfilling from</h3>
      {!missing.length && <p>All locations are assigned to this profile.</p>}
      {missing.map((location) => <div className="shipping-box shipping-profile-card shipping-profile-row" key={location.id}>
        <MapPin size={18} /><div><b>{location.name}</b><small>{location.address || "Address unset"} · {locationLabel(location)}</small></div>
        <button className="ad-btn" disabled={!location.active || !location.online} onClick={() => setDialog({ type: "group", value: {
          id: recordId(), name: location.name, locations: [location.id], zones: [],
        } })}>Start shipping</button>
      </div>)}
      {missing.some((location) => !location.active || !location.online) && <p>Enable the location and online fulfillment in Locations before starting shipping.</p>}
    </section>
    {dialog?.type === "products" && <ProductPicker selected={profile.items} profiles={config.profiles} collections={data.collections} profileId={profile.id} onClose={close}
      onDone={(ids) => { onAssign(ids); close(); }} />}
    {dialog?.type === "group" && <LocationPicker group={dialog.value} locations={config.locations} onClose={close}
      onDone={(value) => { changeGroup(value); close(); }} />}
    {dialog?.type === "zone" && <EditDialog title="Shipping zone" variant="shipping-zone-dialog" value={dialog.value} onClose={close} validate={zoneValidator(group)}
      onDone={(value) => { changeZone(value); close(); }}>
      {(draft, setDraft) => <ZoneFields draft={draft} setDraft={setDraft} {...data} markets={config.markets} />}
    </EditDialog>}
    {dialog?.type === "rate" && <EditDialog title={zone.rates.some(({ id }) => id === dialog.value.id) ? "Edit shipping option" : "Add shipping option"} variant="shipping-option-dialog" value={dialog.value} onClose={close} validate={rateValidator}
      onDone={(value) => { changeRate(value); close(); }}>
      {(draft, setDraft) => <RateFields draft={draft} setDraft={setDraft} connected={connected} providers={data.capabilities.providers} />}
    </EditDialog>}
  </article>;
}
