import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Columns3, MapPin, Store, Truck } from "lucide-react";
import { adminApi } from "../../api.js";
import { Check, EditDialog, Field, recordId, replaceRecord, TextField } from "./ShippingFields.jsx";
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

function ProviderStatus() {
  return <section className="shipping-box shipping-stack">
    <h3>Point of Sale</h3>
    <details><summary>Devices · No provider connected</summary><p>Registering and pairing devices requires a POS integration.</p></details>
    <details><summary>Subscription · None connected</summary><p>POS subscription details appear when a provider is connected.</p></details>
    <details><summary>POS editor · Unavailable</summary><p>A connected POS provider is needed to edit a register layout.</p></details>
  </section>;
}

function LocationsList({ data, save, busy }) {
  const { config } = data;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [ascending, setAscending] = useState(true);
  const [columns, setColumns] = useState({ pos: true, status: true });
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
          <Check checked={columns.pos} onChange={(pos) => setColumns({ ...columns, pos })}>POS subscription</Check>
          <Check checked={columns.status} onChange={(status) => setColumns({ ...columns, status })}>Status</Check>
        </details>
      </div>
      <div className="ad-users-table"><table><thead><tr>
        <th aria-sort={ascending ? "ascending" : "descending"}><button type="button" className="ad-location-sort" onClick={() => setAscending(!ascending)}>Location {ascending ? "↑" : "↓"}</button></th>
        {columns.pos && <th>POS subscription</th>}{columns.status && <th>Status</th>}
      </tr></thead><tbody>
        {rows.map((row) => <tr key={row.id}><td><Link to={`${base}/${row.id}`}><b>{row.name}</b></Link>
          <small>{row.address || "Address unset"}</small></td>
          {columns.pos && <td>None connected</td>}
          {columns.status && <td><Status active={row.active} /> {row.id === config.defaultLocation && <Status>Default</Status>}</td>}
        </tr>)}
        {!rows.length && <tr><td colSpan={1 + Number(columns.status) + Number(columns.pos)}>No matching locations.</td></tr>}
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
    <ProviderStatus />
  </div>;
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
    const locations = replaceRecord(config.locations, draft);
    const defaultLocation = config.defaultLocation ?? locations.find((row) => row.active && row.online)?.id ?? null;
    if (await save({ ...config, defaultLocation, locations }) && adding) navigate(`${base}/${draft.id}`, { replace: true });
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
            setDraft({ ...draft, active: !draft.active }))}>{draft.active ? "Deactivate location" : "Activate location"}</button>
      </Actions>}
    </div>
    <div className="ad-settings-actions"><h2>{adding ? "Add location" : draft.name}</h2>
      {!adding && <Status active={draft.active} />}{isDefault && <Status>Default</Status>}</div>
    <aside className="ad-location-note"><p>Review the tax settings for this store location.</p><Link to="/admin/settings/taxes" onClick={leave}>Taxes and duties</Link></aside>
    <form className="shipping-stack" onSubmit={submit}>
      <section className="shipping-box shipping-stack">
        <TextField draft={draft} setDraft={setDraft} name="name" label="Name" maxLength={128} required />
        {adding && <Check checked={draft.active} onChange={(active) => setDraft({ ...draft, active })}>Active location</Check>}
        <button type="button" className="ad-payment-row" aria-label="Edit location address" onClick={() => setAddressOpen(true)}>
          <span><b>Address</b><small>{draft.address || "Enter location address"}</small>
            {draft.addressFields?.phone && <small>{draft.addressFields.phone}</small>}</span><ChevronRight size={16} />
        </button>
        <div className="shipping-row"><div><b><Store size={16} /> Physical storefront</b><small>Show the address and contact phone on the GrosGo storefront.</small></div>
          <Check checked={draft.storefront ?? false} onChange={(storefront) => setDraft({ ...draft, storefront })}>Show storefront</Check></div>
      </section>
      <section className="shipping-box shipping-stack">
        <h3>Fulfillment</h3>
        <Check checked={draft.online} disabled={isDefault} onChange={(online) => setDraft({ ...draft, online })}>Use inventory at this location to fulfill online orders</Check>
        {isDefault && <aside className="ad-location-note">Choose another default location before turning off online fulfillment or deactivating this one.</aside>}
        {!["sutton", "shop"].includes(draft.id) && <p>This location has no direct inventory ledger. Pickup can use an eligible transfer source once configured.</p>}
        <Link className="ad-payment-row" to="/admin/settings/shipping" onClick={leave}><span><Truck size={16} /> Shipping</span>
          <Status active={shipping && config.enabled}>{shipping ? config.enabled ? "On" : "Configured" : "Off"}</Status><ChevronRight size={16} /></Link>
        {[["pickup", "Pickup in store"], ["local", "Local delivery"]].map(([section, label]) => {
          const enabled = online && draft[section]?.enabled;
          return <Link key={section} className="ad-payment-row" to={`/admin/settings/shipping?section=${section}&location=${draft.id}`} onClick={leave}>
            <span><MapPin size={16} /> {label}</span><Status active={enabled && config.enabled}>{enabled ? config.enabled ? "On" : "Configured" : "Off"}</Status><ChevronRight size={16} />
          </Link>;
        })}
        <div className="ad-payment-row"><span>Shipping to pickup points</span><small>Provider required</small></div>
      </section>
      <ProviderStatus />
      <div className="ad-settings-actions"><button className="ad-btn primary" disabled={busy || (!dirty && !adding)}>{busy ? "Saving…" : "Save location"}</button>
        <Link to={base} className="ad-btn" onClick={leave}>Cancel</Link></div>
    </form>
    {addressOpen && <EditDialog title="Location address" value={{ ...blankAddress, ...draft.addressFields, country: draft.country }}
      onClose={() => setAddressOpen(false)} onDone={({ country, ...addressFields }) => {
        const address = [addressFields.address1, addressFields.address2, addressFields.city, addressFields.region, addressFields.postcode, countryName(country)].filter(Boolean).join(", ");
        setDraft({ ...draft, country, addressFields, address });
        setAddressOpen(false);
      }}>
      {(address, setAddress) => <div className="shipping-grid">
        <TextField draft={address} setDraft={setAddress} name="country" label="Country code" pattern="[A-Z]{2}" required maxLength={2} />
        <TextField draft={address} setDraft={setAddress} name="address1" label="Address line 1" required maxLength={150} />
        <TextField draft={address} setDraft={setAddress} name="address2" label="Address line 2" maxLength={150} />
        <TextField draft={address} setDraft={setAddress} name="city" label="Town or city" required maxLength={80} />
        <TextField draft={address} setDraft={setAddress} name="region" label="County or region" maxLength={80} />
        <TextField draft={address} setDraft={setAddress} name="postcode" label="Postcode" required maxLength={24} />
        <TextField draft={address} setDraft={setAddress} name="phone" label="Phone" type="tel" maxLength={40} />
      </div>}
    </EditDialog>}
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
  async function save(config) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await adminApi(apiPath, { method: "PUT", body: { version: data.version, config } });
      setData((previous) => ({ ...previous, ...result }));
      onSave("locations", Object.fromEntries(result.config.locations.map(({ id, name }) => [id, name])));
      setRevision((value) => value + 1);
      setMessage({ text: "Location settings saved." });
      return true;
    } catch (error) { setMessage({ error: true, stale: error.status === 409, text: error.message }); return false; }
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
