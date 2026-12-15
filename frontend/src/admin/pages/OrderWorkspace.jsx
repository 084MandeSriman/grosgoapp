import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ClipboardList, Package, Plus, Printer, ReceiptText, Search, ShoppingCart, Truck } from "lucide-react";
import { api } from "../../api.js";
import { Empty, Field, Modal, Spinner, StatusBadge, fmtDate, money, useToast } from "../ui.jsx";
import Orders from "./Orders.jsx";
import "./order-workspace.css";

const BASE = "/admin/orders";
const API = "/admin/order-workspace";
const VIEWS = [
  { key: "", title: "Orders", Icon: ReceiptText },
  { key: "drafts", title: "Drafts", Icon: ClipboardList },
  { key: "shipping-labels", title: "Shipping labels", Icon: Package },
  { key: "abandoned-checkouts", title: "Abandoned checkouts", Icon: ShoppingCart },
];
const METRICS = [
  ["orders", "Total orders"], ["awaitingFulfilment", "Awaiting fulfilment"],
  ["outForDelivery", "Out for delivery"], ["delivered", "Delivered"],
];

function useWorkspaceData(path, revision) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!path) return;
    let active = true;
    setError("");
    api(API + path).then((result) => { if (active) setData(result); })
      .catch((error) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [path, revision]);
  return { data, error };
}

function WorkspaceTable({ columns, rows, error, onRetry, empty, controls }) {
  return <section className="ad-card">
    {controls}
    {error ? <div className="ad-alert error" role="alert">{error} <button className="ad-btn ghost" onClick={onRetry}>Retry</button></div>
      : !rows ? <Spinner />
      : !rows.length ? <Empty icon={<ReceiptText size={28} />} title={empty} />
      : <div className="ad-table-wrap"><table className="ad-table">
        <thead><tr>{columns.map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
        <tbody>{rows.map(({ key, cells }) => <tr key={key}>{cells.map((cell, index) => <td key={columns[index]}>{cell}</td>)}</tr>)}</tbody>
      </table></div>}
    {rows?.length > 0 && <div className="orders-result-count">{rows.length} {rows.length === 1 ? "result" : "results"}</div>}
  </section>;
}

function SearchBar({ query, onSearch, placeholder, children }) {
  return <div className="ad-toolbar">
    <label className="ad-search"><Search size={16} /><input type="search" value={query} onChange={(event) => onSearch(event.target.value)}
      placeholder={placeholder} aria-label={placeholder} /></label>
    {children}
  </div>;
}

function DraftEditor({ draft, onClose, onSaved }) {
  const { data: options, error: optionsError } = useWorkspaceData("/draft-options", 0);
  const [userId, setUserId] = useState(String(draft.user_id || ""));
  const [delivery, setDelivery] = useState(draft.details?.delivery || {});
  const [items, setItems] = useState(draft.details?.items || {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();
  const path = draft.id ? `${API}/drafts/${draft.id}` : `${API}/drafts`;
  const chosen = options?.customers.find((customer) => String(customer.id) === userId);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(path, { method: draft.id ? "PUT" : "POST",
        body: { userId, delivery, items: Object.fromEntries(Object.entries(items).map(([id, qty]) => [id, Number(qty)])) } });
      toast(draft.id ? "Draft saved" : "Draft created");
      onSaved();
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  async function convert() {
    setBusy(true);
    setError("");
    try {
      const { orderId } = await api(path + "/convert", { method: "POST" });
      toast("Order created from the saved draft");
      onSaved();
      navigate(`${BASE}?order=${orderId}`);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api(path, { method: "DELETE" });
      toast("Draft deleted");
      onSaved();
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  return <Modal wide title={draft.id ? `Draft #D${draft.id}` : "New draft"} onClose={() => { if (!busy) onClose(); }}
    footer={<>
      {draft.id && !deleting && <button type="button" className="ad-btn danger" disabled={busy} onClick={() => setDeleting(true)}>Delete draft</button>}
      {deleting && <button type="button" className="ad-btn danger" disabled={busy} onClick={remove}>Confirm deletion</button>}
      {draft.id && !deleting && <button type="button" className="ad-btn ghost" disabled={busy} onClick={convert}>Create order from saved draft</button>}
      <button type="submit" form="orders-draft-form" className="ad-btn primary" disabled={busy || !options || deleting}>Save draft</button>
    </>}>
    {optionsError ? <p role="alert">{optionsError}</p> : !options ? <Spinner /> : (
      <form id="orders-draft-form" className="ad-form orders-draft" onSubmit={save}>
        <Field label="Customer">
          <select required value={userId} onChange={(event) => setUserId(event.target.value)}>
            <option value="">Select an existing customer</option>
            {userId && !chosen && <option value={userId} disabled>Inactive customer</option>}
            {options.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name} · {customer.email}</option>)}
          </select>
        </Field>
        <div className="ad-grid">
          {Object.entries({ name: "Recipient name", address: "Street address", city: "Town or city", postcode: "Postcode", phone: "Phone", slot: "Delivery slot" }).map(([key, label]) => (
            <Field key={key} label={label}><input value={delivery[key] || ""} onChange={(event) => setDelivery({ ...delivery, [key]: event.target.value })} /></Field>
          ))}
        </div>
        <Field label="Add product">
          <select value="" onChange={(event) => { if (event.target.value) setItems({ ...items, [event.target.value]: 1 }); }}>
            <option value="">Select a product</option>
            {options.products.filter((product) => !(product.id in items)).map((product) => <option key={product.id} value={product.id}>{product.name} · {money(product.price)}</option>)}
          </select>
        </Field>
        {Object.entries(items).map(([id, qty]) => {
          const name = options.products.find((product) => String(product.id) === id)?.name || `Unavailable product #${id}`;
          return <div key={id} className="orders-draft-item">
            <span>{name}</span>
            <input aria-label={`Quantity for ${name}`} type="number" min="1" max="99" step="1" required value={qty}
              onChange={(event) => setItems({ ...items, [id]: event.target.value })} />
            <button type="button" className="ad-btn ghost" onClick={() => { const next = { ...items }; delete next[id]; setItems(next); }}>Remove</button>
          </div>;
        })}
        <p className="ad-muted">Creating an order uses current prices and stock. Save edits before creating the order.</p>
      </form>
    )}
    {error && <div className="ad-alert error" role="alert">{error}</div>}
  </Modal>;
}

function Drafts({ editing, setEditing, revision, refresh }) {
  const { data, error } = useWorkspaceData("/drafts", revision);
  const [query, setQuery] = useState("");
  const rows = data?.items.filter((row) => `#D${row.id} ${row.customer} ${row.email}`.toLowerCase().includes(query.trim().toLowerCase()))
    .map((row) => ({ key: row.id, cells: [
      row.order_id ? <NavLink className="orders-record-link" to={`${BASE}?order=${row.order_id}`}>#D{row.id}</NavLink>
        : <button className="orders-record-link" onClick={() => setEditing(row)}>#D{row.id}</button>,
      row.customer, fmtDate(row.updated_at), <span className="orders-pill">{row.orderNumber ? `Converted · ${row.orderNumber}` : "Open"}</span>, money(row.total),
    ] }));
  return <>
    <WorkspaceTable columns={["Draft", "Customer", "Updated", "Status", "Total"]} rows={rows} error={error} onRetry={refresh}
      empty={query ? "No matching drafts" : "No drafts yet"} controls={<SearchBar query={query} onSearch={setQuery} placeholder="Find a draft or customer" />} />
    {editing && <DraftEditor draft={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
  </>;
}

function ShippingLabels({ revision, refresh }) {
  const { data, error } = useWorkspaceData("/labels", revision);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [label, setLabel] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const rows = data?.items.filter((row) => (!filter || (filter === "printed") === Boolean(row.printed_at)) &&
    `${row.number} ${row.delivery_name} ${row.delivery_postcode}`.toLowerCase().includes(query.trim().toLowerCase()))
    .map((row) => ({ key: row.order_id, cells: [
      <button className="orders-record-link" onClick={() => setLabel(row)}>{row.number}</button>,
      row.delivery_name, row.delivery_postcode, fmtDate(row.created_at), <StatusBadge status={row.status} />,
      <span className="orders-pill">{row.printed_at ? "Printed" : "Ready to print"}</span>,
      <button className="ad-btn ghost" onClick={() => setLabel(row)}><Printer size={15} />View label</button>,
    ] }));

  async function markPrinted() {
    setBusy(true);
    try {
      await api(`${API}/labels/${label.order_id}/printed`, { method: "PATCH" });
      setLabel(null);
      refresh();
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  return <>
    <WorkspaceTable columns={["Order", "Recipient", "Postcode", "Created", "Delivery status", "Label status", "Print"]}
      rows={rows} error={error} onRetry={refresh} empty={query || filter ? "No matching labels" : "Create a label from an order to see it here"}
      controls={<SearchBar query={query} onSearch={setQuery} placeholder="Find an order, recipient or postcode">
        <select aria-label="Label status" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">All labels</option><option value="ready">Ready to print</option><option value="printed">Printed</option>
        </select>
      </SearchBar>} />
    {label && <Modal title="Delivery address label" onClose={() => { if (!busy) setLabel(null); }} footer={<>
      <button className="ad-btn ghost" disabled={busy || label.printed_at != null} onClick={markPrinted}>Mark as printed</button>
      <button className="ad-btn primary" onClick={() => window.print()}><Printer size={16} />Print</button>
    </>}>
      <div className="orders-print-label">
        <small>GrosGo · {label.number}</small>
        <strong>{label.delivery_name}</strong>
        <span>{label.delivery_address}</span>
        <span>{label.delivery_city} {label.delivery_postcode}</span>
      </div>
    </Modal>}
  </>;
}

function AbandonedCheckouts({ revision, refresh }) {
  const { data, error } = useWorkspaceData("/abandoned", revision);
  const [query, setQuery] = useState("");
  const rows = data?.items.filter((row) => `${row.customer} ${row.email} ${row.checkoutKey}`.toLowerCase().includes(query.trim().toLowerCase()))
    .map((row) => ({ key: `${row.email}:${row.checkoutKey}`, cells: [
      fmtDate(row.lastSeen), row.customer, row.email, row.itemCount, money(row.total),
    ] }));
  return <WorkspaceTable columns={["Last activity", "Customer", "Email", "Items", "Estimated total"]} rows={rows} error={error}
    onRetry={refresh} empty={query ? "No matching checkouts" : "No abandoned checkouts recorded"}
    controls={<SearchBar query={query} onSearch={setQuery} placeholder="Find a customer or checkout" />} />;
}

export default function OrderWorkspace() {
  const location = useLocation();
  const key = location.pathname.slice(BASE.length).replace(/^\/|\/$/g, "");
  const view = VIEWS.find((item) => item.key === key) || VIEWS[0];
  const [editing, setEditing] = useState(null);
  useEffect(() => {
    setEditing(key === "drafts" && new URLSearchParams(location.search).has("new") ? {} : null);
  }, [key, location.search]);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);
  const summary = useWorkspaceData(view.key ? null : "/summary", revision);
  const orderId = new URLSearchParams(location.search).get("order");
  const Icon = view.Icon;

  return <div className="orders-workspace">
    <header className="ad-page-head orders-heading">
      <div><span className="orders-heading-icon"><Icon size={21} /></span><h1>{view.title}</h1></div>
      {view.key === "drafts" && <button className="ad-btn primary" onClick={() => setEditing({})}><Plus size={17} />New draft</button>}
      {!view.key && <NavLink className="ad-btn primary" to={`${BASE}/drafts?new=1`}><Plus size={17} />New order draft</NavLink>}
    </header>
    <nav className="orders-workspace-nav" aria-label="Orders workspace">
      {VIEWS.map(({ key, title, Icon }) => <NavLink key={key} end to={key ? `${BASE}/${key}` : BASE}><Icon size={17} />{title}</NavLink>)}
    </nav>
    {!view.key && <>
      {summary.data && <dl className="orders-metrics">{METRICS.map(([key, title]) => <div key={key}><dt>{title}</dt><dd>{summary.data[key]}</dd></div>)}</dl>}
      {summary.error && <p className="ad-alert error" role="alert">{summary.error}</p>}
      <Orders key={location.search} orderId={orderId} onChanged={refresh} />
    </>}
    {view.key === "drafts" && <Drafts editing={editing} setEditing={setEditing} revision={revision} refresh={refresh} />}
    {view.key === "shipping-labels" && <ShippingLabels revision={revision} refresh={refresh} />}
    {view.key === "abandoned-checkouts" && <>
      <p className="orders-view-note">Checkouts appear after an hour without activity if the customer did not place the order.</p>
      <AbandonedCheckouts revision={revision} refresh={refresh} />
    </>}
  </div>;
}
