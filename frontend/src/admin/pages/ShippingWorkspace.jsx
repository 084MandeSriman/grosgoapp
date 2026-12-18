import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { adminApi } from "../../api.js";
import { Check, EditDialog, Field, recordId, replaceRecord, TextField } from "./ShippingFields.jsx";
import ShippingProfile, { confirmed } from "./ShippingProfile.jsx";
import { CalendarEditor, LocationsEditor, PackagesEditor, ReferenceProfile } from "./ShippingDeliveryEditors.jsx";
import ShippingSimulator from "./ShippingSimulator.jsx";
import "./shipping.css";

const url = "/admin/settings/shipping";

function OverviewRow({ title, subtitle, action }) {
  return <button type="button" className="ad-payment-row" onClick={action}>
    <span><b>{title}</b>{subtitle && <small>{subtitle}</small>}</span><ChevronRight size={16} />
  </button>;
}

function ShippingHistory() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setResult(null);
    adminApi(`${url}/history?page=${page}`).then((data) => { if (active) setResult(data); })
      .catch((error) => { if (active) setResult({ error: error.message }); });
    return () => { active = false; };
  }, [page, retry]);
  return <section className="shipping-box shipping-stack"><h2>Shipping change history</h2>
    {!result ? <p role="status">Loading history…</p> : result.error ? <p role="alert">{result.error}
      <button className="ad-btn" onClick={() => setRetry((count) => count + 1)}>Retry</button></p> :
      result.changes.length ? result.changes.map((change) => <div className="shipping-row" key={change.version}>
        <b>Version {change.version}</b><span>{change.actor ?? "Former admin"}</span><time>{new Date(change.date).toLocaleString("en-GB", { timeZone: "Europe/London" })}</time>
      </div>) : <p>No saved changes yet.</p>}
    <div className="ad-settings-actions"><button className="ad-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page}</span><button className="ad-btn" disabled={!result?.hasNext} onClick={() => setPage(page + 1)}>Next</button></div>
  </section>;
}

export default function ShippingWorkspace({ legacyEditor }) {
  const navigate = useNavigate();
  const [entry] = useState(() => new URLSearchParams(window.location.search));
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [page, setPage] = useState(() => ["pickup", "local"].includes(entry.get("section")) ? entry.get("section") : "overview");
  const [creating, setCreating] = useState(false);
  const [referenceItems, setReferenceItems] = useState(null);
  const [referenceGroups, setReferenceGroups] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const dirty = Boolean(data) && JSON.stringify(draft) !== JSON.stringify(data.config);
  useEffect(() => {
    let active = true;
    setMessage(null);
    adminApi(url).then((result) => {
      if (active) { setData(result); setDraft(result.config); }
    }).catch((error) => { if (active) setMessage({ error: true, text: error.message }); });
    return () => { active = false; };
  }, [loadAttempt]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    const link = (event) => {
      const anchor = event.target.closest?.("a[href]");
      if (!anchor || anchor.target === "_blank" || anchor.pathname === url || event.metaKey || event.ctrlKey) return;
      if (!window.confirm("Leave shipping settings and discard unsaved changes?")) { event.preventDefault(); event.stopPropagation(); }
    };
    const currentUrl = window.location.href;
    const currentHistory = window.history.state;
    const back = (event) => {
      if (window.location.href === currentUrl || window.confirm("Leave shipping settings and discard unsaved changes?")) return;
      event.stopImmediatePropagation();
      window.history.pushState(currentHistory, "", currentUrl);
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("popstate", back, true);
    document.addEventListener("click", link, true);
    return () => { window.removeEventListener("beforeunload", warn); window.removeEventListener("popstate", back, true); document.removeEventListener("click", link, true); };
  }, [dirty]);
  function update(key, value) {
    setDraft((previous) => ({ ...previous, ...(typeof key === "object" ? key : { [key]: value }) }));
    setMessage(null);
  }
  async function save() {
    setBusy(true);
    setMessage(null);
    const config = { ...draft, calendar: { ...draft.calendar, holidays: draft.calendar.holidays.map((row) => row.trim()).filter(Boolean) },
      profiles: draft.profiles.map((profile) => ({ ...profile, groups: profile.groups.map((group) => ({
        ...group, zones: group.zones.map((zone) => ({ ...zone, rates: zone.rates.map((rate) => ({
          ...rate, carrier: rate.carrier && { ...rate.carrier, services: rate.carrier.services.map((service) => service.trim()).filter(Boolean) },
        })) })),
      })) })) };
    try {
      const result = await adminApi(url, { method: "PUT", body: { config, version: data.version } });
      setDraft(result.config);
      setData((previous) => ({ ...previous, ...result }));
      setMessage({ text: "Shipping settings saved." });
      adminApi(url).then((fresh) => {
        setData((previous) => previous.version === fresh.version ? { ...previous, productCounts: fresh.productCounts } : previous);
      }).catch(() => {});
    } catch (failure) { setMessage({ error: true, stale: failure.status === 409, text: failure.message }); }
    finally { setBusy(false); }
  }
  if (!data || !draft) return message ? <p role="alert">{message.text} <button className="ad-btn" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Retry</button></p>
    : <p role="status">Loading shipping settings…</p>;
  const profile = draft.profiles.find((entry) => page === `profile/${entry.id}`);
  const open = (section) => setPage(section);
  const back = () => open("overview");
  const countEnabled = (type) => draft.locations.filter((row) => row.active && row.online && row[type]?.enabled).length;
  return <div className="shipping-stack shipping-workspace">
    {(dirty || message) && <div className="shipping-save ad-settings-actions">
      <button className="ad-btn primary" disabled={busy || !dirty} onClick={save}>{busy ? "Saving…" : "Save shipping settings"}</button>
      <button className="ad-btn" disabled={busy || !dirty} onClick={() => confirmed("Discard all unsaved shipping changes?", () => {
        setDraft(data.config); setMessage(null); if (!data.config.profiles.some(({ id }) => page === `profile/${id}`) && profile) back();
      })}>Discard</button>
      {message && <span role={message.error ? "alert" : "status"}>{message.text}</span>}
      {message?.stale && <button className="ad-btn" onClick={() => confirmed("Discard your draft and reload the saved version?", () => setLoadAttempt((attempt) => attempt + 1))}>Reload saved settings</button>}
    </div>}
    <fieldset className="shipping-stack ad-payment-fields" disabled={busy}>
      {page !== "overview" && !profile && <div><button className="ad-btn" onClick={back}>← Shipping and delivery</button></div>}
      {page === "overview" && <>
        <h2>Shipping and delivery</h2>
        <section className="shipping-box shipping-stack">
          <div className="ad-users-head"><h3>Shipping profiles</h3><button className="ad-btn primary" onClick={() => setCreating(true)}>Create custom profile</button></div>
          <Check checked={draft.enabled} onChange={(enabled) => {
            if (!enabled || window.confirm("Use these profiles at checkout? Destinations without eligible rates will be blocked.")) update("enabled", enabled);
          }}>Use shipping profiles at checkout</Check>
          <p>{draft.enabled ? "Checkout uses profile rates and location eligibility." : "Checkout uses existing flat delivery settings until profiles are enabled."}</p>
          {draft.profiles.map((row) => {
            const groupCount = row.groups.filter((group) => group.locations.length).length;
            const zoneCount = row.groups.reduce((sum, group) => sum + group.zones.length, 0);
            const productCount = dirty && row.id !== "general" ? row.items.length : data.productCounts[row.id] ?? row.items.length;
            return <OverviewRow key={row.id} title={row.name + (row.id === "general" ? " · General profile" : "")}
              subtitle={`${productCount} products · ${groupCount} fulfillment groups · ${zoneCount} destination zones`} action={() => open(`profile/${row.id}`)} />;
          })}
          <OverviewRow title="Evri Only Groceries" subtitle="Reference profile · 453 shown in reference" action={() => open("reference")} />
        </section>
        <section className="shipping-box"><h3>Additional delivery methods</h3>
          <OverviewRow title="Local delivery" subtitle={`${countEnabled("local")} eligible enabled locations`} action={() => open("local")} />
          <OverviewRow title="Pickup in store" subtitle={`${countEnabled("pickup")} eligible enabled locations`} action={() => open("pickup")} />
          <OverviewRow title="Fulfillment locations" subtitle={`${draft.locations.filter((row) => row.active && row.online).length} locations fulfill online`}
            action={() => { if (!dirty || window.confirm("Leave shipping settings and discard unsaved changes?")) navigate("/admin/settings/locations"); }} />
        </section>
        <section className="shipping-box"><h3>Shipping settings</h3>
          <OverviewRow title="Packages" subtitle={`${draft.packages.length} saved · Default: ${draft.packages.find((row) => row.default)?.name ?? "None"}`} action={() => open("packages")} />
          <OverviewRow title="Delivery expectations" subtitle={`${draft.calendar.min}–${draft.calendar.max} business days processing`} action={() => open("calendar")} />
          <OverviewRow title="Integrations and markets" subtitle={data.capabilities.carrier ? "Carrier adapter configured" : "Carrier adapter not connected"} action={() => open("integrations")} />
          <OverviewRow title="Shipping simulator" subtitle="Preview eligibility and rates for a real basket" action={() => open("simulator")} />
          <OverviewRow title="Change history" subtitle={`Saved version ${data.version}`} action={() => open("history")} />
          {!draft.enabled && <OverviewRow title="Flat delivery settings" subtitle="Existing checkout delivery fee and time windows" action={() => open("legacy")} />}
        </section>
      </>}
      {profile && <ShippingProfile key={profile.id} profile={profile} config={draft} data={data} onBack={back}
        onChange={(row) => update("profiles", replaceRecord(draft.profiles, row))}
        onAssign={(items) => update("profiles", draft.profiles.map((row) => ({ ...row, items: row.id === profile.id ? items : row.items.filter((id) => !items.includes(id)) })))}
        onRemove={() => { update("profiles", draft.profiles.filter((row) => row.id !== profile.id)); back(); }} />}
      {["local", "pickup"].includes(page) && <LocationsEditor key={page} mode={page} draft={draft} data={data} update={update} focusLocation={entry.get("location")} />}
      {page === "packages" && <PackagesEditor draft={draft} update={update} />}
      {page === "calendar" && <CalendarEditor calendar={draft.calendar} update={(value) => update("calendar", value)} />}
      {page === "simulator" && <ShippingSimulator config={draft} data={data} />}
      {page === "history" && <ShippingHistory />}
      {page === "reference" && <ReferenceProfile reference={data.reference} profiles={draft.profiles} collections={data.collections} data={data} config={draft} onCreate={(items, groups = []) => { setReferenceItems(items ?? null); setReferenceGroups(groups); setCreating(true); }} />}
      {page === "legacy" && legacyEditor}
      {page === "integrations" && <section className="shipping-box shipping-stack">
        <h2>Integrations and markets</h2>
        <Field label="Enabled countries (comma-separated uppercase country codes)" value={draft.markets.join(",")}
          onChange={(event) => update("markets", event.target.value.split(","))} />
        <p>Only enabled countries are eligible for shipping and local delivery. A zone alone does not enable a market.</p>
        <Check checked={draft.integrations.carrier} onChange={(carrier) => update("integrations", { ...draft.integrations, carrier })}>Use carrier adapter</Check>
        <p>{data.capabilities.carrier ? "Server adapter configured" : "Carrier/app rates not connected"}</p>
        <Check checked={draft.integrations.geocoding} onChange={(geocoding) => update("integrations", { ...draft.integrations, geocoding })}>Verify radius delivery addresses</Check>
        <p>{data.capabilities.geocoding ? "Address verification adapter configured" : "Address verification not connected"}</p>
        <p>Label purchasing and carrier pickup points require separate integrations.</p>
      </section>}
    </fieldset>
    {creating && <EditDialog title="Create custom profile" value={{ id: recordId(), name: referenceItems ? data.reference.name : "", items: referenceItems ?? [], groups: referenceGroups }}
      onClose={() => { setCreating(false); setReferenceItems(null); setReferenceGroups([]); }} onDone={(row) => {
        update("profiles", [...draft.profiles.map((profile) => ({ ...profile, items: profile.items.filter((id) => !row.items.includes(id)) })), row]);
        open(`profile/${row.id}`); setCreating(false); setReferenceItems(null); setReferenceGroups([]);
      }}>
      {(row, setRow) => <TextField draft={row} setDraft={setRow} name="name" label="Profile name" maxLength={128} required />}
    </EditDialog>}
  </div>;
}
