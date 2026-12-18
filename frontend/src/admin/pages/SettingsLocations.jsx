import { useEffect, useState } from "react";
import { getAlpha2Codes } from "i18n-iso-countries";
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from "libphonenumber-js";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Columns3, Info, MapPin, Store, Truck } from "lucide-react";
import { adminApi } from "../../api.js";
import { Check, Field, recordId, replaceRecord, SelectField, ShippingDialog, TextField } from "./ShippingFields.jsx";
import { Actions, confirmed } from "./ShippingProfile.jsx";

const base = "/admin/settings/locations";
const apiPath = "/admin/settings/shipping";
const names = new Intl.DisplayNames("en-GB", { type: "region" });
const countryName = (country) => names.of(country);
const blankAddress = { address1: "", address2: "", city: "", region: "", postcode: "", phone: "" };
const blankLocation = () => ({ id: recordId(), name: "", country: "GB", address: "", addressFields: blankAddress,
  active: true, online: false, storefront: false, local: null, pickup: null });

function Status({ active, children }) {
  return <span className={active ? "ad-users-active" : "ad-location-muted"}>{children ?? (active ? "Active" : "Inactive")}</span>;
}

function LocationsList({ data, save, busy }) {
  const { config } = data;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [ascending, setAscending] = useState(true);
  const [columns, setColumns] = useState({ status: true });
  const [defaultId, setDefaultId] = useState(config.defaultLocation ?? "");
  const rows = config.locations.filter((location) => (status === "all" || location.active === (status === "active")) &&
    `${location.name} ${location.address}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (ascending ? 1 : -1) * a.name.localeCompare(b.name));
  const candidates = config.locations.filter((location) => location.active && location.online);
  const selected = candidates.find(({ id }) => id === defaultId);
  const active = config.locations.filter((location) => location.active).length;
  return <div className="shipping-stack">
    <div className="ad-users-head"><h2>Locations</h2><Link className="ad-btn primary" to={base + "/add"}>Add location</Link></div>
    <section className="shipping-box shipping-stack">
      <div><h3>All locations</h3><p>{active} active · {config.locations.length} total</p></div>
      <div className="ad-location-toolbar">
        <Field label="Status"><select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </select></Field>
        <Field label="Search locations" type="search" placeholder="Name or address" value={search} onChange={(event) => setSearch(event.target.value)} />
        <details className="ad-location-columns"><summary><Columns3 size={16} /> Columns</summary>
          <Check checked={columns.status} onChange={(status) => setColumns({ ...columns, status })}>Status</Check>
        </details>
      </div>
      <div className="ad-users-table"><table><thead><tr>
        <th aria-sort={ascending ? "ascending" : "descending"}><button type="button" className="ad-location-sort" onClick={() => setAscending(!ascending)}>Location {ascending ? "↑" : "↓"}</button></th>
        {columns.status && <th>Status</th>}
      </tr></thead><tbody>
        {rows.map((row) => <tr key={row.id}><td><Link to={`${base}/${row.id}`}><b>{row.name}</b></Link>
          <small>{row.address || "Address unset"}</small></td>
          {columns.status && <td><Status active={row.active} /> {row.id === config.defaultLocation && <Status>Default</Status>}</td>}
        </tr>)}
        {!rows.length && <tr><td colSpan={1 + Number(columns.status)}>No matching locations.</td></tr>}
      </tbody></table></div>
    </section>
    <form className="shipping-box shipping-stack" onSubmit={(event) => {
      event.preventDefault();
      save({ ...config, defaultLocation: defaultId });
    }}>
      <h3>Default location</h3>
      <p>GrosGo prefers this location when allocating stock among eligible shipping locations.</p>
      {candidates.length ? <>
        <Field label="Default fulfillment location"><select value={defaultId} onChange={(event) => setDefaultId(event.target.value)}>
          {candidates.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></Field>
        {selected?.address && <small><MapPin size={15} /> {selected.address}</small>}
        <div><button className="ad-btn primary" disabled={busy || defaultId === config.defaultLocation}>Save default location</button></div>
      </> : <p>Enable online fulfillment at an active location to make it the default.</p>}
    </form>
  </div>;
}

const countryOptions = Object.keys(getAlpha2Codes()).map((code) => [code, countryName(code)])
  .sort((first, second) => first[1].localeCompare(second[1], "en-GB"));
const dialCodes = Object.fromEntries(getCountries().map((code) => [code, getCountryCallingCode(code)]));
const dialOptions = Object.entries(dialCodes)
  .map(([code, prefix]) => [code, countryName(code) + " (+" + prefix + ")"])
  .sort((first, second) => first[1].localeCompare(second[1], "en-GB"));
const geocoder = (import.meta.env.VITE_GEOCODER_URL || "https://photon.komoot.io").replace(/\/$/, "");

function LocationAddressDialog({ location, locations, busy, onClose, onSave }) {
  const [address, setAddress] = useState(() => ({ ...blankAddress, ...location.addressFields, country: location.country }));
  const [dial, setDial] = useState(() =>
    parsePhoneNumberFromString(location.addressFields?.phone ?? "")?.country ??
    (dialCodes[location.country] ? location.country : ""));
  const [searching, setSearching] = useState(false);
  const [lookup, setLookup] = useState(null);
  const query = address.address1.trim();
  const searchKey = address.country + ":" + query;
  const result = lookup?.key === searchKey ? lookup : null;
  const savedMatches = query.length >= 3 ? locations.filter((record) => record.country === address.country &&
    record.addressFields?.address1?.toLowerCase().includes(query.toLowerCase())).map(({ addressFields }) => ({
      address1: addressFields.address1, city: addressFields.city, postcode: addressFields.postcode, region: addressFields.region,
    })) : [];
  const matches = [...new Map([...(result?.matches ?? []), ...savedMatches].map((match) =>
    [[match.address1, match.city, match.postcode].join(", ").toLowerCase(), match])).values()].slice(0, 6);

  useEffect(() => {
    if (!searching || query.length < 3) return;
    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({ q: query, countrycode: address.country, limit: "8" });
      params.append("layer", "house");
      params.append("layer", "street");
      try {
        const response = await fetch(geocoder + "/api?" + params, {
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
        });
        if (!response.ok) throw new Error("Address search unavailable");
        const { features } = await response.json();
        const matches = features.map(({ properties }) => properties)
          .filter((place) => place.countrycode?.toUpperCase() === address.country)
          .map((place) => ({
            address1: place.street ? [place.housenumber, place.street].filter(Boolean).join(" ") : place.name,
            city: place.city || place.town || place.village || place.locality || "",
            postcode: place.postcode || "",
            region: place.state || place.county || "",
          })).filter((place) => place.address1);
        if (!request.signal.aborted) setLookup({ key: searchKey, matches });
      } catch {
        if (!request.signal.aborted) setLookup({ key: searchKey, error: true });
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [address.country, query, searchKey, searching]);
  const [error, setError] = useState("");
  const field = (name, label, autoComplete, maxLength, required = false, type = "text") =>
    <TextField draft={address} setDraft={setAddress} {...{ name, label, autoComplete, maxLength, required, type }} />;

  async function submit(event) {
    event.preventDefault();
    const { country, ...addressFields } = Object.fromEntries(Object.entries(address).map(([key, value]) => [key, value.trim()]));
    if (addressFields.phone && !addressFields.phone.startsWith("+") && dial) {
      const number = parsePhoneNumberFromString(addressFields.phone, { defaultCountry: dial, extract: false });
      if (!number?.isPossible()) {
        setError("Enter a valid phone number for the selected calling code.");
        return;
      }
      addressFields.phone = number.formatInternational();
    }
    setError("");
    try { await onSave(country, addressFields); }
    catch (failure) { setError(failure.message); }
  }

  return <ShippingDialog title="Edit location address" onClose={() => { if (!busy) onClose(); }}>
    <form className="shipping-stack location-address-form" onSubmit={submit}>
      <Field label="Country/region"><select autoComplete="country" value={address.country} onChange={(event) => {
        const country = event.target.value;
        setAddress({ ...address, country });
        if (!address.phone.startsWith("+")) setDial(dialCodes[country] ? country : "");
        setLookup(null);
        setSearching(false);
      }}>
        {countryOptions.map(([code, label]) =>
          <option key={code} value={code}>{label} ({code})</option>)}
        {!Object.hasOwn(getAlpha2Codes(), location.country) &&
          <option value={location.country}>{countryName(location.country)} ({location.country})</option>}
      </select></Field>
      <div onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSearching(false); }}>
        <Field label="Address" autoComplete="off" maxLength={150} required value={address.address1}
          onFocus={() => setSearching(true)} onChange={(event) => {
            setAddress({ ...address, address1: event.target.value });
            setSearching(true);
          }} />
        {searching && query.length >= 3 && <div className="location-address-suggestions">
          {matches.map((match) => {
            const label = [match.address1, match.city, match.postcode, countryName(address.country)].filter(Boolean).join(", ");
            return <button type="button" key={label} onClick={() => {
              setAddress({ ...address, ...match });
              setSearching(false);
            }}>{label}</button>;
          })}
          <small role="status">{!result ? "Searching for addresses..." : result.error
            ? "Address search is unavailable. You can enter the address manually."
            : matches.length ? "Map data ? OpenStreetMap contributors" : "No matches. You can enter the address manually."}</small>
        </div>}
      </div>
      {field("address2", "Apartment, suite, etc. (optional)", "address-line2", 150)}
      <div className="shipping-grid">
        {field("city", "City", "address-level2", 80, true)}
        {field("postcode", "Postcode", "postal-code", 24, true)}
      </div>
      <div className="shipping-grid location-address-phone">
        <SelectField draft={{ dial }} setDraft={({ dial: country }) => setDial(country)} name="dial" label="Calling code"
          options={[...dialOptions, ["", "Enter full number"]]} />
        {field("phone", "Phone", "tel", 40, false, "tel")}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="ad-settings-actions">
        <button type="button" className="ad-btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="ad-btn primary" disabled={busy}>{busy ? "Saving?" : "Save"}</button>
      </div>
    </form>
  </ShippingDialog>;
}

function LocationDetail({ record, data, save, busy, adding }) {
  const [draft, setDraft] = useState(() => record ?? blankLocation());
  const [addressOpen, setAddressOpen] = useState(false);
  const navigate = useNavigate();
  const { config } = data;
  const isDefault = draft.id === config.defaultLocation;
  const dirty = adding ? Boolean(draft.name || draft.address || draft.online || draft.storefront || !draft.active) : JSON.stringify(draft) !== JSON.stringify(record);
  useEffect(() => {
    if (!dirty) return;
    const unload = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const locations = replaceRecord(config.locations, draft);
    const defaultLocation = config.defaultLocation ?? locations.find((row) => row.active && row.online)?.id ?? null;
    if (await save({ ...config, defaultLocation, locations }) && adding) navigate(`${base}/${draft.id}`, { replace: true });
  }
  async function updateLocation(changes) {
    if (adding) {
      setDraft((previous) => ({ ...previous, ...changes }));
      return;
    }
    const locations = replaceRecord(config.locations, { ...record, ...changes });
    try {
      const saved = await save({ ...config, locations }, { keepEditorOpen: true });
      const updated = saved.config.locations.find(({ id }) => id === record.id);
      setDraft((previous) => ({ ...previous, ...Object.fromEntries(
        Object.keys(changes).map((key) => [key, updated[key]])
      ) }));
    } catch {
      // The settings page displays the save error.
    }
  }

  const online = draft.active && draft.online;
  const shipping = online && config.profiles.some((profile) => profile.groups.some((group) =>
    group.locations.includes(draft.id) && group.zones.some((zone) => zone.rates.length)));
  function leave(event) {
    if (dirty && !window.confirm("Leave this location without saving?")) event.preventDefault();
  }
  return <div className="shipping-stack">
    <div className="ad-users-head"><Link to={base} onClick={leave}>← Locations</Link>
      {!adding && <Actions label="Location actions">
        <button type="button" className="ad-btn" disabled={isDefault || busy}
          onClick={() => confirmed(draft.active ? "Deactivate this location? Shipping, local delivery and pickup will become unavailable here." : "Activate this location?", () =>
            updateLocation({ active: !draft.active }))}>{draft.active ? "Deactivate location" : "Activate location"}</button>
      </Actions>}
    </div>
    <div className="ad-settings-actions"><h2>{adding ? "Add location" : draft.name}</h2>
      {!adding && <Status active={draft.active} />}{isDefault && <Status>Default</Status>}</div>
    <aside className="ad-location-note"><p>Review the tax settings for this store location.</p><Link to="/admin/settings/taxes" onClick={leave}>Taxes and duties</Link></aside>
    <form className="shipping-stack" onSubmit={submit}>
      <section className="shipping-box location-details-card">
        <div className="location-details-name">
          <TextField draft={draft} setDraft={setDraft} name="name" label="Name" maxLength={128} disabled={busy} required />
          {!adding && draft.name !== record.name && <div>
            <button className="ad-btn" disabled={busy || !draft.name.trim()}>Update name</button>
          </div>}
          {adding && <Check checked={draft.active} onChange={(active) => setDraft({ ...draft, active })}>Active location</Check>}
        </div>
        <button type="button" className="location-details-row location-details-address" aria-label="Edit location address" onClick={() => setAddressOpen(true)}>
          <MapPin size={18} aria-hidden="true" />
          <span className="location-details-copy">
            <strong>Address</strong>
            <small>{draft.address || "Enter location address"}</small>
            {draft.addressFields?.phone && <small>{draft.addressFields.phone}</small>}
          </span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
        <div className="location-details-row">
          <Store size={18} aria-hidden="true" />
          <div className="location-details-copy">
            <strong>Physical storefront</strong>
            <small>Show the address and contact phone on the GrosGo storefront.</small>
          </div>
          <button type="button" role="switch" aria-label="Show storefront" aria-checked={Boolean(draft.storefront)}
            className={draft.storefront ? "ad-switch on" : "ad-switch"}
            disabled={busy} onClick={() => updateLocation({ storefront: !draft.storefront })}><i /></button>
        </div>
      </section>
      <section className="location-fulfillment">
        <div className="location-fulfillment-heading">
          <div>
            <h3>Fulfillment</h3>
            <p>Use inventory at this location to fulfill online orders</p>
          </div>
        </div>
        {!["sutton", "shop"].includes(draft.id) && <p>This location has no direct inventory ledger. Pickup can use an eligible transfer source once configured.</p>}
        <div className="location-fulfillment-panel">
          {isDefault && <aside className="location-fulfillment-notice">
            <Info size={18} aria-hidden="true" />
            <p>This is your default location. To change online fulfillment here, choose another default location first.</p>
          </aside>}
          <div className="shipping-box location-details-card location-fulfillment-methods">
            {[
              { label: "Shipping", Icon: Truck, available: shipping, to: "/admin/settings/shipping" },
              { label: "Pickup in store", Icon: Store, available: online && draft.pickup?.enabled, to: `/admin/settings/shipping?section=pickup&location=${draft.id}` },
              { label: "Local delivery", Icon: MapPin, available: online && draft.local?.enabled, to: `/admin/settings/shipping?section=local&location=${draft.id}` },
            ].map(({ label, Icon, available, to }) => <Link key={label} to={to} onClick={leave} className="location-details-row location-fulfillment-row">
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
              <Status active={available && config.enabled}>{available ? config.enabled ? "On" : "Configured" : "Off"}</Status>
              <ChevronRight size={17} aria-hidden="true" />
            </Link>)}
            <div className="location-details-row location-fulfillment-row">
              <MapPin size={18} aria-hidden="true" />
              <span>Shipping to pickup points</span>
              <Status>Off</Status>
            </div>
          </div>
        </div>
      </section>
      {adding && <div><button className="ad-btn primary" disabled={busy}>Save location</button></div>}
    </form>
    {addressOpen && <LocationAddressDialog location={draft} locations={config.locations} busy={busy}
      onClose={() => setAddressOpen(false)} onSave={async (country, addressFields) => {
        const address = [addressFields.address1, addressFields.address2, addressFields.city, addressFields.region, addressFields.postcode, countryName(country)].filter(Boolean).join(", ");
        let changes = { country, addressFields, address };
        if (!adding) {
          const locations = replaceRecord(config.locations, { ...record, ...changes });
          const saved = await save({ ...config, locations }, { keepEditorOpen: true });
          const updated = saved.config.locations.find(({ id }) => id === record.id);
          changes = { country: updated.country, addressFields: updated.addressFields, address: updated.address };
        }
        setDraft((previous) => ({ ...previous, ...changes }));
        setAddressOpen(false);
      }} />}
  </div>;
}

export default function SettingsLocations({ page, onSave }) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setMessage(null);
    adminApi(apiPath).then((state) => {
      if (active) { setData(state); setRevision((value) => value + 1); }
    }).catch((error) => { if (active) setMessage({ error: true, text: error.message }); });
    return () => { active = false; };
  }, [attempt]);
  async function save(config, { keepEditorOpen = false } = {}) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await adminApi(apiPath, { method: "PUT", body: { version: data.version, config } });
      setData((previous) => ({ ...previous, ...result }));
      onSave("locations", Object.fromEntries(result.config.locations.map(({ id, name }) => [id, name])));
      if (!keepEditorOpen) setRevision((value) => value + 1);
      setMessage({ text: "Location settings saved." });
      return result;
    } catch (error) {
      setMessage({ error: true, stale: error.status === 409, text: error.message });
      if (keepEditorOpen) throw error;
      return false;
    }
    finally { setBusy(false); }
  }
  const record = data?.config.locations.find(({ id }) => id === page);
  return <div className="shipping-stack">
    {message && <div role={message.error ? "alert" : "status"}>{message.text}
      {(message.stale || !data) && <button className="ad-btn" onClick={() => {
        if (!data || window.confirm("Discard your local changes and reload saved location settings?")) setAttempt((value) => value + 1);
      }}>Reload</button>}</div>}
    {!data ? !message && <p role="status">Loading locations…</p> : !page ? <LocationsList key={revision} data={data} save={save} busy={busy} />
      : record || page === "add" ? <LocationDetail key={`${page}-${revision}`} record={record} data={data} save={save} busy={busy} adding={page === "add"} />
        : <p>Location not found. <Link to={base}>Back to locations</Link></p>}
  </div>;
}
