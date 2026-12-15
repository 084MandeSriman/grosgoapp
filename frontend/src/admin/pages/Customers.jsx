import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Building2, Download, Filter, Plus, Save, Search, Trash2, Upload, Users } from "lucide-react";
import { api } from "../../api.js";
import { Confirm, Empty, Field, Modal, Pagination, Spinner, fmtDate, money, useDebounced, useToast } from "../ui.jsx";
import "./customers.css";

const API = "/admin/customers";
const PATH = "/admin/customers";
const FILTERS = { q: "", status: "", email: "", company: "", tag: "", minOrders: "" };
const LANGUAGES = { en: "English", hi: "Hindi", ta: "Tamil", te: "Telugu", gu: "Gujarati", ml: "Malayalam",
  kn: "Kannada", bn: "Bengali", pa: "Punjabi", ur: "Urdu" };
const COLUMNS = [["email", "Email subscription"], ["location", "Location"], ["orders", "Orders"], ["spent", "Amount spent"],
  ["phone", "Phone"], ["company", "Company"], ["status", "Account"], ["joined", "Joined"]];

function Panel({ title, children }) {
  return <section className="ad-card customers-panel"><h2>{title}</h2>{children}</section>;
}

function CustomerEditor({ customer, companies, onClose, onSave }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const separator = customer?.name.indexOf(" ") ?? -1;
  const [name, setName] = useState({
    first: separator < 0 ? customer?.name ?? "" : customer.name.slice(0, separator),
    last: separator < 0 ? "" : customer.name.slice(separator + 1),
  });
  const [form, setForm] = useState({
    email: customer?.email ?? "", phone: customer?.phone ?? "", companyId: customer?.companyId ?? "",
    address: customer?.address || null, details: { language: "en", taxSetting: "collect", ...customer?.details },
  });
  const [emailConsent, setEmailConsent] = useState(customer?.subscribed ?? false);
  const [dialCode, setDialCode] = useState("+44");
  const [consentChanged, setConsentChanged] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const detail = (key, value) => setForm((current) => ({ ...current, details: { ...current.details, [key]: value } }));
  const input = (key) => ({ value: form.details[key] ?? "", onChange: (event) => detail(key, event.target.value) });

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const rawPhone = form.phone.trim();
      const phone = rawPhone && !/^(\+|00)/.test(rawPhone) ? dialCode + rawPhone.replace(/^0/, "") : rawPhone;
      const body = { ...form, phone, name: [name.first.trim(), name.last.trim()].filter(Boolean).join(" ") };
      if (consentChanged) body.emailConsent = emailConsent;
      await api(customer ? `${API}/${customer.id}` : API, { method: customer ? "PUT" : "POST", body });
      onSave(customer ? "Customer updated" : "Customer added");
    } catch (error) { setError(error.message); setBusy(false); }
  }

  return <form className="customer-editor" onSubmit={submit}>
    <div className="ad-page-head customer-heading"><div><button type="button" className="ad-btn ghost" onClick={onClose} disabled={busy}><ArrowLeft size={16} />Customers</button>
      <h1 ref={heading} tabIndex={-1}>{customer ? "Edit customer" : "New customer"}</h1></div>
      <button className="ad-btn primary" disabled={busy}><Save size={16} />{busy ? "Saving…" : "Save customer"}</button>
    </div>
    {error && <div className="ad-alert error" role="alert">{error}</div>}
    <div className="customer-editor-layout">
      <div className="customer-editor-main">
        <Panel title="Customer overview">
          <div className="ad-grid">
            <Field label="First name"><input required autoComplete="given-name" maxLength={120} value={name.first} onChange={(event) => setName({ ...name, first: event.target.value })} /></Field>
            <Field label="Last name"><input autoComplete="family-name" maxLength={120} value={name.last} onChange={(event) => setName({ ...name, last: event.target.value })} /></Field>
            <Field label="Preferred language" span><select {...input("language")}>{Object.entries(LANGUAGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
            <Field label="Email" span><input type="email" required maxLength={190} autoComplete="email" value={form.email}
              onChange={(event) => { update("email", event.target.value); setEmailConsent(false); setConsentChanged(false); }} /></Field>
            <div className="ad-field span customer-phone">
              <Field label="Dial code for local numbers"><select value={dialCode} onChange={(event) => {
                setDialCode(event.target.value);
                if (!/^(\+|00)/.test(form.phone.trim())) setForm((current) => ({
                  ...current, details: { ...current.details, smsConsent: false, whatsappConsent: false },
                }));
              }}>
                <option value="+44">United Kingdom (+44)</option><option value="+91">India (+91)</option>
                <option value="+353">Ireland (+353)</option><option value="+1">US or Canada (+1)</option>
              </select></Field>
              <Field label="Phone number"><input type="tel" autoComplete="tel" maxLength={40}
                value={form.phone} onChange={(event) => setForm((current) => ({
                  ...current, phone: event.target.value, details: { ...current.details, smsConsent: false, whatsappConsent: false },
                }))} /></Field>
            </div>
          </div>
          <fieldset className="customer-consent">
            <legend>Marketing consent</legend>
            <label><input type="checkbox" checked={emailConsent} onChange={(event) => { setEmailConsent(event.target.checked); setConsentChanged(true); }} />Customer agreed to marketing emails</label>
            <label><input type="checkbox" disabled={!form.phone.trim()} checked={!!form.details.smsConsent} onChange={(event) => detail("smsConsent", event.target.checked)} />Customer agreed to SMS marketing</label>
            <label><input type="checkbox" disabled={!form.phone.trim()} checked={!!form.details.whatsappConsent} onChange={(event) => detail("whatsappConsent", event.target.checked)} />Customer agreed to WhatsApp marketing</label>
          </fieldset>
        </Panel>
        <Panel title="Default address">
          {form.address ? <div className="ad-grid">
            {Object.entries({ label: "Address label", line: "Street address", city: "Town or city", postcode: "Postcode" }).map(([key, label]) =>
              <Field key={key} label={label} span={key === "line"}><input required={key !== "label"} value={form.address[key] ?? ""}
                onChange={(event) => update("address", { ...form.address, [key]: event.target.value })} /></Field>)}
            {!customer?.address && <button type="button" className="ad-btn ghost" onClick={() => update("address", null)}>Remove unsaved address</button>}
          </div> : <button type="button" className="ad-btn ghost" onClick={() => update("address", { label: "Home" })}><Plus size={16} />Add address</button>}
        </Panel>
        <Panel title="Tax details">
          <Field label="VAT number"><input maxLength={40} {...input("vatNumber")} /></Field>
          <Field label="Tax settings" hint="Stored on the customer profile. Checkout continues to use listed prices.">
            <select {...input("taxSetting")}><option value="collect">Collect tax</option><option value="exempt">Tax exempt</option></select>
          </Field>
        </Panel>
      </div>
      <aside className="customer-editor-main">
        <Panel title="Private notes"><Field label="Notes"><textarea maxLength={4000} rows={5} {...input("notes")} /></Field></Panel>
        <Panel title="Tags"><Field label="Customer tags"><input maxLength={500} placeholder="Separate tags with commas" {...input("tags")} /></Field></Panel>
        <Panel title="Company"><Field label="Company affiliation"><select value={form.companyId}
          onChange={(event) => update("companyId", event.target.value)}>
          <option value="">No company</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
        </select></Field></Panel>
      </aside>
    </div>
  </form>;
}

function CustomerFilters({ value, onChange, companies }) {
  return <div className="customer-filters">
    <Field label="Email subscription"><select value={value.email}
      onChange={(event) => onChange({ ...value, email: event.target.value })}>
      <option value="">All subscriptions</option><option value="subscribed">Subscribed</option><option value="not-subscribed">Not subscribed</option>
    </select></Field>
    <Field label="Account status"><select value={value.status} onChange={(event) => onChange({ ...value, status: event.target.value })}>
      <option value="">All accounts</option><option value="active">Active</option><option value="inactive">Deactivated</option>
    </select></Field>
    <Field label="Company"><select value={value.company} onChange={(event) => onChange({ ...value, company: event.target.value })}>
      <option value="">All companies</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
    </select></Field>
    <Field label="Tag contains"><input value={value.tag} onChange={(event) => onChange({ ...value, tag: event.target.value })} /></Field>
    <Field label="Minimum orders"><input type="number" min={0} step={1} value={value.minOrders}
      onChange={(event) => onChange({ ...value, minOrders: event.target.value })} /></Field>
  </div>;
}

function RecordEditor({ type, record, companies, onClose, onSave }) {
  const segment = type === "segments";
  const [form, setForm] = useState(() => ({ name: "", email: "", phone: "", location: "", ...record,
    filters: { ...FILTERS, ...record.filters } }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`${API}/${type}${record.id ? "/" + record.id : ""}`, { method: record.id ? "PUT" : "POST", body: form });
      onSave(segment ? "Segment saved" : "Company saved");
    } catch (error) { setError(error.message); setBusy(false); }
  }

  return <Modal wide title={`${record.id ? "Edit" : "Add"} ${segment ? "segment" : "company"}`}
    onClose={() => { if (!busy) onClose(); }} footer={<button type="submit" form="customer-record" className="ad-btn primary" disabled={busy}>Save</button>}>
    <form id="customer-record" className="ad-form customer-record" onSubmit={save}>
      <Field label={segment ? "Segment name" : "Company name"}>
        <input required maxLength={segment ? 120 : 160} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
      </Field>
      {segment ? <>
        <Field label="Search text"><input value={form.filters.q} onChange={(event) => setForm({ ...form, filters: { ...form.filters, q: event.target.value } })} /></Field>
        <CustomerFilters value={form.filters} companies={companies} onChange={(filters) => setForm({ ...form, filters })} />
      </> : Object.entries({ email: "Company email", phone: "Company phone", location: "Location" }).map(([key, label]) =>
        <Field key={key} label={label}><input type={key === "email" ? "email" : "text"} value={form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></Field>)}
      {error && <p className="ad-alert error" role="alert">{error}</p>}
    </form>
  </Modal>;
}

function ImportCustomers({ onClose, onSave }) {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pick(file) {
    setRows(null); setError("");
    if (!file) return;
    try {
      if (file.size > 190 * 1024) throw new Error("Choose a file under 190 KB.");
      const parsed = JSON.parse((await file.text()).replace(/^\uFEFF/, ""));
      const items = Array.isArray(parsed) ? parsed : parsed?.customers;
      if (!Array.isArray(items) || !items.length || items.length > 100) throw new Error("Choose a JSON file with 1 to 100 customers.");
      setRows(items);
    } catch (error) { setError(error instanceof SyntaxError ? "Choose a valid JSON file." : error.message); }
  }
  async function save() {
    setBusy(true); setError("");
    try {
      const result = await api(API + "/import", { method: "POST", body: { customers: rows } });
      onSave(`${result.imported} customers imported`);
    } catch (error) { setError(error.message); setBusy(false); }
  }
  return <Modal title="Import customers" onClose={() => { if (!busy) onClose(); }}
    footer={<button className="ad-btn primary" disabled={busy || !rows} onClick={save}>Import{rows ? ` ${rows.length}` : ""} customers</button>}>
    <p>Import a GrosGo JSON file with customer names and email addresses. Marketing consent is recorded separately.</p>
    <Field label="Customer file"><input type="file" accept=".json,application/json" disabled={busy} onChange={(event) => pick(event.target.files?.[0])} /></Field>
    {error && <p className="ad-alert error" role="alert">{error}</p>}
  </Modal>;
}

function cell(customer, key) {
  switch (key) {
    case "email": return <span className={`customer-badge ${customer.subscribed ? "green" : ""}`}>{customer.subscribed ? "Subscribed" : "Not subscribed"}</span>;
    case "location": return customer.location || "—";
    case "orders": return customer.orders;
    case "spent": return money(customer.spent);
    case "phone": return customer.phone || "—";
    case "company": return customer.company || "—";
    case "joined": return fmtDate(customer.createdAt);
    case "status": return customer.isActive ? "Active" : "Deactivated";
  }
}

export default function Customers() {
  const toast = useToast();
  const location = useLocation();
  const subpath = location.pathname.slice(PATH.length).replace(/^\/|\/$/g, "");
  const view = ["segments", "companies"].includes(subpath) ? subpath : "customers";
  const [companies, setCompanies] = useState([]);
  const [segments, setSegments] = useState([]);
  const [referenceError, setReferenceError] = useState("");
  const [filters, setFilters] = useState(FILTERS);
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState([]);
  const [columns, setColumns] = useState(COLUMNS.slice(0, 5).map(([key]) => key));
  const [form, setForm] = useState(null);
  const [record, setRecord] = useState(null);
  const [remove, setRemove] = useState(null);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusChange, setStatusChange] = useState(null);
  const search = useDebounced(filters.q);
  const tag = useDebounced(filters.tag);
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    let active = true;
    setReferenceError("");
    Promise.all([api(API + "/companies"), api(API + "/segments")])
      .then(([companies, segments]) => { if (active) { setCompanies(companies.items); setSegments(segments.items); } })
      .catch((error) => { if (active) setReferenceError(error.message); });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const company = params.get("company");
    const segment = segments.find((row) => String(row.id) === params.get("segment"));
    if (company || segment) {
      setFilters({ ...FILTERS, ...segment?.filters, ...(company && { company }) });
      setPage(1);
      setSelected([]);
    }
  }, [location.search, segments]);

  useEffect(() => {
    if (view !== "customers") return;
    let active = true;
    setError("");
    setLoading(true);
    const params = new URLSearchParams({ ...filters, q: search, tag, sort, page });
    api(`${API}?${params}`).then((result) => { if (active) setData(result); })
      .catch((error) => { if (active) setError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [view, filters.status, filters.email, filters.company, filters.minOrders, search, tag, sort, page, revision]);

  function changeFilters(next) {
    setFilters(next); setPage(1); setSelected([]);
  }

  function finished(message) {
    setForm(null); setRecord(null); setImporting(false); refresh(); toast(message);
  }

  const rows = data?.items ?? [];
  const selectedRows = rows.filter((customer) => selected.includes(customer.id));
  const shown = COLUMNS.filter(([key]) => columns.includes(key));

  async function changeStatus() {
    setBusy(true);
    try {
      await api(API + "/status", { method: "PATCH", body: statusChange });
      setSelected([]); setStatusChange(null); refresh(); toast("Account status updated");
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  async function deleteRecord() {
    setBusy(true);
    try {
      await api(`${API}/${view}/${remove.id}`, { method: "DELETE" });
      setRemove(null); refresh(); toast("Record deleted");
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  async function exportCustomers() {
    setBusy(true);
    try {
      let customers = selectedRows;
      if (!customers.length) {
        const params = new URLSearchParams({ ...filters, q: search, tag, sort, pageSize: 100 });
        const first = await api(`${API}?${params}`);
        customers = [...first.items];
        for (let index = 2; index <= Math.ceil(first.total / 100); index++) {
          params.set("page", index);
          customers.push(...(await api(`${API}?${params}`)).items);
        }
      }
      const file = new Blob([JSON.stringify({ customers }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "grosgo-customers.json"; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  if (form) return <CustomerEditor customer={form.id ? form : null} companies={companies} onClose={() => setForm(null)} onSave={finished} />;

  return <div className="customers-workspace">
    <header className="ad-page-head customer-heading"><div><Users size={22} /><h1>{view === "segments" ? "Segments" : view === "companies" ? "Companies" : "Customers"}</h1></div>
      <div className="customer-actions">
        {view === "customers" ? <>
          <button className="ad-btn ghost" onClick={() => setImporting(true)}><Upload size={16} />Import</button>
          <button className="ad-btn ghost" disabled={busy || loading || !data?.total} onClick={exportCustomers}><Download size={16} />Export</button>
          <button className="ad-btn primary" onClick={() => setForm({})}><Plus size={16} />Add customer</button>
        </> : <button className="ad-btn primary" onClick={() => setRecord({})}><Plus size={16} />{view === "segments" ? "Add segment" : "Add company"}</button>}
      </div>
    </header>
    {referenceError && <div className="ad-alert error" role="alert">{referenceError} <button className="ad-btn ghost" onClick={refresh}>Retry</button></div>}
    {view === "customers" ? <>
      <details className="ad-card customer-filter-card">
        <summary><Filter size={16} />Segment filters</summary>
        <div className="customer-filter-body">
          <Field label="Saved segment"><select value="" onChange={(event) => {
            const segment = segments.find((row) => String(row.id) === event.target.value);
            if (segment) changeFilters({ ...FILTERS, ...segment.filters });
          }}>
            <option value="">Apply saved segment</option>{segments.map((segment) => <option key={segment.id} value={segment.id}>{segment.name}</option>)}
          </select></Field>
          <CustomerFilters value={filters} onChange={changeFilters} companies={companies} />
          <div className="customer-actions"><button className="ad-btn ghost" onClick={() => changeFilters(FILTERS)}>Clear filters</button>
            <button className="ad-btn ghost" onClick={() => setRecord({ filters })}>Save as segment</button></div>
        </div>
      </details>
      <section className="ad-card customer-table-card">
        <div className="ad-toolbar">
          <label className="ad-search"><Search size={16} /><input type="search" value={filters.q} placeholder="Search customers"
            aria-label="Search customers" onChange={(event) => changeFilters({ ...filters, q: event.target.value })} /></label>
          <select aria-label="Sort customers" value={sort} onChange={(event) => {setSort(event.target.value);setPage(1);setSelected([]);}}>
            <option value="newest">Newest first</option><option value="name">Name A–Z</option><option value="orders">Most orders</option><option value="spent">Highest spend</option>
          </select>
          <details className="products-column-menu"><summary className="ad-btn ghost">Columns</summary>
            <div>{COLUMNS.map(([key, label]) => <label key={key}><input type="checkbox" checked={columns.includes(key)}
              onChange={(event) => setColumns((current) => event.target.checked ? [...current, key] : current.filter((column) => column !== key))} />{label}</label>)}</div>
          </details>
        </div>
        {!!selectedRows.length && <div className="products-bulk"><b>{selectedRows.length} selected</b>
          <button className="ad-btn ghost" disabled={busy || loading} onClick={() => setStatusChange({ids: selectedRows.map(({id}) => id), isActive: true})}>Activate</button>
          <button className="ad-btn ghost" disabled={busy || loading} onClick={() => setStatusChange({ids: selectedRows.map(({id}) => id), isActive: false})}>Deactivate</button>
        </div>}
        {error ? <div className="ad-alert error" role="alert">{error} <button className="ad-btn ghost" onClick={refresh}>Retry</button></div>
          : !data ? <Spinner /> : !rows.length ? <Empty icon={<Users size={28} />} title="No matching customers" />
          : <div className={`ad-table-wrap ${loading ? "busy" : ""}`}><table className="ad-table customer-table">
            <thead><tr><th scope="col"><input type="checkbox" checked={selectedRows.length === rows.length} aria-label="Select all customers on this page"
              onChange={(event) => setSelected(event.target.checked ? rows.map(({id}) => id) : [])} /></th>
              <th scope="col">Customer name</th>{shown.map(([key, label]) => <th key={key} scope="col">{label}</th>)}</tr></thead>
            <tbody>{rows.map((customer) => <tr key={customer.id}>
              <td><input type="checkbox" aria-label={`Select ${customer.name}`} checked={selected.includes(customer.id)}
                onChange={(event) => setSelected((current) => event.target.checked ? [...current, customer.id] : current.filter((id) => id !== customer.id))} /></td>
              <td><button className="products-name" onClick={() => setForm(customer)}>{customer.name}</button><small className="customer-address-email">{customer.email}</small></td>
              {shown.map(([key]) => <td key={key}>{cell(customer, key)}</td>)}
            </tr>)}</tbody>
          </table></div>}
        {data && !error && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={(value) => { setSelected([]); setPage(value); }} />}
      </section>
    </> : <section className="ad-card">
      {(view === "segments" ? segments : companies).length ? <div className="ad-table-wrap"><table className="ad-table customer-table">
        <thead><tr><th scope="col">Name</th><th scope="col">{view === "segments" ? "Filters" : "Location"}</th>
          {view === "companies" && <th scope="col">Customers</th>}<th scope="col">Actions</th></tr></thead>
        <tbody>{(view === "segments" ? segments : companies).map((row) => <tr key={row.id}>
          <td><button className="products-name" onClick={() => setRecord(row)}>{row.name}</button>{view === "companies" && <small className="customer-address-email">{row.email || row.phone}</small>}</td>
          <td>{view === "segments" ? `${Object.values(row.filters).filter(Boolean).length} applied` : row.location || "—"}</td>
          {view === "companies" && <td>{row.customers}</td>}
          <td className="actions"><Link className="ad-btn ghost" to={`${PATH}?${view === "segments" ? "segment" : "company"}=${row.id}`}>View customers</Link>
            <button className="ad-icon-btn danger" aria-label={`Delete ${row.name}`} onClick={() => setRemove(row)}><Trash2 size={16} /></button></td>
        </tr>)}</tbody>
      </table></div> : <Empty icon={view === "segments" ? <Filter size={28} /> : <Building2 size={28} />}
        title={view === "segments" ? "No saved segments" : "No companies yet"} />}
    </section>}
    {record && <RecordEditor type={view === "customers" ? "segments" : view} record={record} companies={companies} onClose={() => setRecord(null)} onSave={finished} />}
    {importing && <ImportCustomers onClose={() => setImporting(false)} onSave={finished} />}
    {remove && <Confirm title={view === "companies" ? "Delete company?" : "Delete segment?"} message={view === "companies"
      ? `“${remove.name}” will be removed and its customers will become unaffiliated.` : `“${remove.name}” will be removed from saved segments.`}
      busy={busy} onConfirm={deleteRecord} onClose={() => { if (!busy) setRemove(null); }} />}
    {statusChange && <Confirm title={statusChange.isActive ? "Activate accounts?" : "Deactivate accounts?"}
      message={statusChange.isActive ? "Selected customers will be able to sign in with their credentials." : "Selected customers will be signed out and unable to sign in."}
      confirmLabel={statusChange.isActive ? "Activate" : "Deactivate"} busy={busy} onConfirm={changeStatus}
      onClose={() => { if (!busy) setStatusChange(null); }} />}
  </div>;
}
