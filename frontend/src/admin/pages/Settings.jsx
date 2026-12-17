import { useEffect, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Navigate, NavLink, useParams } from "react-router-dom";
import { adminApi } from "../../api.js";
import "./settings.css";
import GeneralSettings from "./GeneralSettings.jsx";
import SettingsUsers from "./SettingsUsers.jsx";
import SettingsPayments, { paymentPages } from "./SettingsPayments.jsx";
import ShippingWorkspace from "./ShippingWorkspace.jsx";
import SettingsLocations from "./SettingsLocations.jsx";

const sections = [
  ["general", "General"],
  ["users", "Users"], ["payments", "Payments"], ["capital", "Capital"],
  ["checkout", "Checkout", [["note", "Delivery instructions for customers", "textarea"]]],
  ["accounts", "Customer accounts", [["registration", "Allow customers to create accounts", "checkbox"]]],
  ["shipping", "Shipping and delivery", [["fee", "Delivery fee (£)", "number"], ["freeFrom", "Free delivery from (£)", "number"], ["deliverySlots", "Delivery windows (one per line)", "lines"]]],
  ["taxes", "Taxes and duties"],
  ["locations", "Locations"],
  ["domains", "Domains"], ["events", "Customer events"],
  ["notifications", "Notifications"], ["metafields", "Metafields and metaobjects"], ["languages", "Languages"],
  ["privacy", "Customer privacy", [["analytics", "Collect storefront analytics events", "checkbox"]]],
  ["policies", "Policies", [["privacy", "Privacy policy", "textarea"], ["terms", "Terms of service", "textarea"], ["returns", "Returns policy", "textarea"]]],
];

function SettingEditor({ section, fields, value, onSave }) {
  const [draft, setDraft] = useState(() => Object.fromEntries(fields.map(([key, , type]) =>
    [key, type === "lines" ? value[key].join("\n") : value[key]])));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const change = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setMessage(null);
  };
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const body = { ...draft };
      if (section === "shipping") body.deliverySlots = draft.deliverySlots.split("\n").map((line) => line.trim()).filter(Boolean);
      const result = await adminApi(`/admin/settings/${section}`, { method: "PUT", body });
      onSave(section, result.value);
      setMessage({ text: "Settings saved." });
    } catch (error) {
      setMessage({ error: true, text: error.message });
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={save} className="ad-settings-form">
    {fields.map(([key, label, type = "text"]) => {
      if (type === "checkbox") return <label className="ad-settings-toggle" key={key}>
        <input type="checkbox" checked={draft[key]} onChange={(event) => change(key, event.target.checked)} />{label}
      </label>;
      return <label className="ad-field" key={key}><span className="ad-label">{label}</span>
        {type === "textarea" || type === "lines"
          ? <textarea rows={section === "policies" ? 6 : 4} value={draft[key]} onChange={(event) => change(key, event.target.value)} maxLength={section === "checkout" ? 300 : 12000} />
          : <input required type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? "0.01" : undefined}
            value={draft[key]} onChange={(event) => change(key, event.target.value)} />}
      </label>;
    })}
    <div className="ad-settings-actions"><button className="ad-btn primary" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
      {message && <span role={message.error ? "alert" : "status"}>{message.text}</span>}
    </div>
  </form>;
}

function NotificationStatus({ info }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    adminApi("/admin/settings/notifications").then((result) => { if (active) setReport(result); })
      .catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [attempt]);
  return <>
    <dl className="ad-settings-details">
      <dt>Password reset email</dt><dd>{info.brevoEmailConfigured ? "Brevo configured" : info.resetEmailConfigured ? "Configured" : "Not configured"}</dd>
      <dt>Order emails</dt><dd>{!info.brevoEmailConfigured ? "Brevo sender or credentials missing" : report?.enabled.email ? "Enabled" : "Disabled"}</dd>
      <dt>Order SMS</dt><dd>{!info.brevoSmsConfigured ? "Set the raw Brevo API key and BREVO_SMS_SENDER on the backend" : report?.enabled.sms ? "Enabled" : "Disabled"}</dd>
    </dl>
    <div className="ad-users-head"><h3>Recent order messages</h3><button className="ad-btn" onClick={() => setAttempt((value) => value + 1)}>Refresh</button></div>
    {error ? <p role="alert">{error}</p> : !report ? <p role="status">Loading messages…</p> : !report.changes.length ? <p>No order messages queued yet. Stripe confirmations appear after payment is verified.</p> :
      <div className="ad-users-table"><table><thead><tr><th>Order</th><th>Event</th><th>Channel</th><th>Status</th><th>Attempts</th></tr></thead><tbody>
        {report.changes.map((row) => <tr key={row.id}><td>{row.number}</td><td>{row.event.replaceAll("_", " ")}</td><td>{row.channel}</td><td>{row.state}</td><td>{row.attempts}</td></tr>)}
      </tbody></table></div>}
  </>;
}

function Configuration({ section, data }) {
  const info = data.integrations;
  const details = {
    capital: ["Financing", "No financing provider connected"],
    taxes: ["Checkout tax engine", "No tax service connected"],
    domains: ["Allowed storefront origins", info.origins.join(", ") || "None configured"],
    languages: ["Storefront language", info.language],
  };
  if (section === "notifications") return <NotificationStatus info={info} />;
  if (section === "events") return <p>Storefront events are {data.settings.privacy.analytics ? "enabled" : "disabled"}. <NavLink to="/admin/analytics">Open analytics</NavLink></p>;
  if (section === "metafields") return <p>Manage existing product fields in <NavLink to="/admin/products">Products</NavLink> and customer fields in <NavLink to="/admin/customers">Customers</NavLink>.</p>;
  const [label, value] = details[section];
  return <dl className="ad-settings-details"><dt>{label}</dt><dd>{value}</dd></dl>;
}

export default function SettingsPage() {
  const [section, userPage = "", ...extra] = (useParams()["*"] ?? "").split("/");
  const current = sections.find(([key]) => key === section);
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    adminApi("/admin/settings").then((result) => { if (active) setData(result); })
      .catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [attempt]);
  if (!current || extra.length || (!["users", "payments", "locations"].includes(section) && userPage)) return <Navigate to="/admin/settings/general" replace />;
  if (section === "users" && !/^(?:|add|import|roles|security|\d+)$/.test(userPage)) return <Navigate to="/admin/settings/users" replace />;
  if (section === "payments" && userPage && !Object.hasOwn(paymentPages, userPage)) return <Navigate to="/admin/settings/payments" replace />;
  const [, title, fields] = current;
  const filtered = sections.filter(([, label]) => label.toLowerCase().includes(search.trim().toLowerCase()));
  const update = (key, value) => setData((previous) => ({ ...previous, settings: { ...previous.settings, [key]: value } }));
  return <div className="ad-settings">
    <aside className="ad-card ad-settings-nav">
      <h1>Settings</h1>
      <label className="ad-settings-search"><Search size={17} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search settings" placeholder="Search settings" /></label>
      <nav aria-label="Settings sections">
        {filtered.map(([key, label]) => <div key={key}>
          <NavLink to={`/admin/settings/${key}`} end={!["users", "payments", "locations"].includes(key)}>{label}<ChevronRight size={15} /></NavLink>
          {key === "users" && section === "users" && <div className="ad-users-subnav">
            <NavLink to="/admin/settings/users/roles">Roles</NavLink>
            <NavLink to="/admin/settings/users/security">Security</NavLink>
          </div>}
        </div>)}
        {filtered.length === 0 && <p>No matching settings.</p>}
      </nav>
    </aside>
    <section className="ad-card ad-settings-panel">
      {!["users", "payments", "shipping", "locations"].includes(section) && <h2>{title}</h2>}
      {error ? <div role="alert"><p>{error}</p><button className="ad-btn" onClick={() => setAttempt((number) => number + 1)}>Try again</button></div>
        : !data ? <p role="status">Loading settings…</p>
          : section === "general" ? <GeneralSettings value={data.settings.general} onSave={update} />
            : section === "users" ? <SettingsUsers key={userPage} page={userPage} locations={data.settings.locations} />
              : section === "payments" ? <SettingsPayments page={userPage} value={data.settings.payments} stripeReady={data.integrations.stripeTestReady} onSave={update} />
                : section === "locations" ? <SettingsLocations page={userPage} onSave={update} />
                : section === "shipping" ? <ShippingWorkspace legacyEditor={<SettingEditor
                  section={section} fields={fields} value={data.settings.shipping} onSave={update} />} />
            : fields ? <SettingEditor key={section} section={section} fields={fields} value={data.settings[section]} onSave={update} />
            : <Configuration section={section} data={data} />}
    </section>
  </div>;
}
