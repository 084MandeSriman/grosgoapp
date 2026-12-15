import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Copy, Download, History, Package, Percent, Plus, Search, Tag, Trash2, Truck } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../api.js";
import { Confirm, Empty, Field, Modal, Spinner, Switch, fmtDate, money, useToast } from "../ui.jsx";
import "./discounts.css";

const API = "/admin/discounts";
const TYPES = {
  product: ["Amount off products", "Reduce prices for eligible products or collections", Tag],
  buy_get: ["Buy X get Y", "Reward customers for buying qualifying items", Package],
  order: ["Amount off order", "Apply a discount to the order subtotal", Percent],
  shipping: ["Free shipping", "Waive the eligible delivery fee", Truck],
};
const defaultTarget = { scope: "all", ids: [] };

function localDate(value = new Date()) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function newDiscount(kind, copy) {
  if (copy) return { ...copy, id: null, title: copy.title + " copy", code: "", enabled: false,
    startsAt: localDate(), endsAt: "", used: 0 };
  return { kind, title: "", method: "code", code: "", enabled: true, startsAt: localDate(), endsAt: "", used: 0,
    config: { target: defaultTarget, reward: defaultTarget, rewardQty: 1, customers: [], combines: [],
      valueType: "percent", value: "", minimum: { type: kind === "buy_get" ? "quantity" : "none", value: "" } } };
}

function Card({ title, children }) {
  return <section className="ad-card discount-card"><h2>{title}</h2>{children}</section>;
}

function Badge({ status }) {
  return <span className={`discount-status ${status.toLowerCase()}`}>{status}</span>;
}

function Picker({ title, options, selected, onClose, onSave }) {
  const [query, setQuery] = useState("");
  const [values, setValues] = useState(selected);
  const filtered = options.filter((option) => option.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <Modal wide title={title} onClose={onClose}
    footer={<><span className="ad-chip">{values.length} selected</span><button className="ad-btn ghost" onClick={onClose}>Cancel</button>
      <button className="ad-btn primary" onClick={() => onSave(values)}>Apply selection</button></>}>
    <label className="ad-search"><Search size={15} /><input aria-label={title} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" /></label>
    <div className="discount-picker-items">
      {!filtered.length && <p className="ad-muted">No matches.</p>}
      {filtered.map((option) => {
        const id = String(option.id);
        return <label key={id}><input type="checkbox" checked={values.includes(id)} disabled={!values.includes(id) && values.length >= 200}
          onChange={(event) => setValues((current) => event.target.checked ? [...current, id] : current.filter((value) => value !== id))} />{option.name}</label>;
      })}
    </div>
  </Modal>;
}

function Target({ label, value = defaultTarget, onChange, onPick }) {
  return <Field label={label}><select value={value.scope} onChange={(event) => onChange({ scope: event.target.value, ids: [] })}>
    <option value="all">All products</option><option value="products">Specific products</option><option value="collections">Specific collections</option>
  </select>{value.scope !== "all" && <button type="button" className="ad-btn ghost" onClick={onPick}>
    <Plus size={15} />Choose {value.scope}{value.ids.length ? ` · ${value.ids.length} selected` : ""}
  </button>}</Field>;
}

function Minimum({ buyGet, value, onChange }) {
  return <>
    <Field label={buyGet ? "Qualifying requirement" : "Requirement"}>
      <select value={value.type} onChange={(event) => onChange({ type: event.target.value, value: "" })}>
        {!buyGet && <option value="none">No minimum</option>}<option value="quantity">Minimum quantity</option><option value="spend">Minimum purchase amount</option>
      </select>
    </Field>
    {value.type !== "none" && <Field label={value.type === "quantity" ? "Quantity" : "Minimum spend (£)"}>
      <input type="number" required min={value.type === "quantity" ? 1 : .01} step={value.type === "quantity" ? 1 : .01}
        value={value.value ?? ""} onChange={(event) => onChange({ ...value, value: event.target.value })} />
    </Field>}
  </>;
}

function Editor({ initial, options, onClose, onSaved, onDuplicate, onActivity, onDelete, onToggle }) {
  const heading = useRef(null);
  const [form, setForm] = useState(initial);
  const [pick, setPick] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copyState, setCopyState] = useState("");
  useEffect(() => { heading.current?.focus(); }, []);
  const config = form.config;
  const buyGet = form.kind === "buy_get";
  const shipping = form.kind === "shipping";
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateConfig = (key, value) => setForm((current) => ({ ...current, config: { ...current.config, [key]: value } }));
  const input = (key) => ({ value: form[key] ?? "", onChange: (event) => update(key, event.target.value) });
  const detail = (key) => ({ value: config[key] ?? "", onChange: (event) => updateConfig(key, event.target.value) });
  const [specificCustomers, setSpecificCustomers] = useState(!!config.customers?.length);
  const combinationClass = buyGet ? "product" : form.kind;
  const combinationOptions = [["product", "Product discounts"], ["order", "Order discounts"], ["shipping", "Shipping discounts"]]
    .filter(([key]) => key !== combinationClass);

  async function save(event) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      await api(form.id ? `${API}/${form.id}` : API, { method: form.id ? "PUT" : "POST",
        body: { ...form, startsAt: new Date(form.startsAt).toISOString(), endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
          config: { ...config, eligibility: specificCustomers ? "selected" : "all" } } });
      onSaved(form.id ? "Discount updated" : "Discount created");
    } catch (error) { setError(error.message); setBusy(false); }
  }

  async function copyCode() {
    try { await navigator.clipboard.writeText(form.code); setCopyState("Copied"); }
    catch { setCopyState("Select and copy the code from its field."); }
  }

  const selectTarget = (key) => setPick({ type: config[key].scope, key, selected: config[key].ids,
    save: (ids) => updateConfig(key, { ...config[key], ids }) });

  return <>
    <form className="discount-editor" onSubmit={save}>
      <header className="ad-page-head discount-heading">
        <div><button type="button" className="ad-btn ghost" disabled={busy} onClick={onClose}><ArrowLeft size={16} />Discounts</button>
          <h1 ref={heading} tabIndex={-1}>{form.id ? "Edit discount" : "Create discount"}</h1>
          {form.id && <Badge status={form.status} />}</div>
        <div className="discount-actions">
          {form.id && <button type="button" className="ad-btn ghost" disabled={busy} onClick={() => onDuplicate(initial)}><Copy size={15} />Duplicate</button>}
          <button className="ad-btn primary" disabled={busy}>{busy ? "Saving…" : "Save discount"}</button>
        </div>
      </header>
      {error && <div className="ad-alert error" role="alert">{error}</div>}
      <div className="discount-editor-layout">
        <div className="discount-editor-main">
          <Card title={TYPES[form.kind][0]}>
            <Field label="Discount title"><input required maxLength={160} {...input("title")} /></Field>
            <Field label="Method"><select {...input("method")}><option value="code">Discount code</option><option value="automatic">Automatic discount</option></select></Field>
            {form.method === "code" && <>
              <Field label="Discount code" hint="Customers enter this code at checkout.">
                <input required minLength={2} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9_\-]{1,39}" {...input("code")} />
              </Field>
              <button type="button" className="ad-btn ghost" onClick={() => update("code",
                "GG-" + globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase())}>Generate code</button>
            </>}
          </Card>
          {buyGet && <Card title="Customer buys">
            <Minimum buyGet value={config.minimum} onChange={(value) => updateConfig("minimum", value)} />
            <Target label="Qualifying items" value={config.target} onChange={(value) => updateConfig("target", value)} onPick={() => selectTarget("target")} />
          </Card>}
          {!shipping && <Card title={buyGet ? "Customer gets" : "Discount value"}>
            {buyGet && <>
              <p className="ad-muted">Customers add both qualifying and reward items to their basket.</p>
              <Field label="Reward quantity"><input type="number" required min={1} max={99} step={1} {...detail("rewardQty")} /></Field>
              <Target label="Reward items" value={config.reward} onChange={(value) => updateConfig("reward", value)} onPick={() => selectTarget("reward")} />
            </>}
            <div className="ad-grid">
              <Field label="Value type"><select {...detail("valueType")}><option value="percent">Percentage</option>
                <option value="fixed">Fixed amount{buyGet ? " off each" : form.kind === "product" ? " off each" : ""}</option>
                {buyGet && <option value="free">Free</option>}
              </select></Field>
              {config.valueType !== "free" && <Field label={config.valueType === "percent" ? "Percentage (%)" : "Amount (£)"}>
                <input required type="number" min=".01" max={config.valueType === "percent" ? 100 : 1000000} step=".01" {...detail("value")} />
              </Field>}
            </div>
            {form.kind === "product" && <Target label="Applies to" value={config.target} onChange={(value) => updateConfig("target", value)} onPick={() => selectTarget("target")} />}
            {form.kind === "product" && config.valueType === "fixed" && <label className="discount-check">
              <input type="checkbox" checked={!!config.fixedOnce} onChange={(event) => updateConfig("fixedOnce", event.target.checked)} />Apply the fixed amount once per order
            </label>}
            {buyGet && <Field label="Maximum applications per order" hint="Leave blank for unlimited qualifying sets.">
              <input type="number" min={1} max={10000} step={1} {...detail("maxPerOrder")} />
            </Field>}
          </Card>}
          {shipping && <Card title="Delivery">
            <p>Applies to GrosGo online store delivery in the United Kingdom.</p>
            <Field label="Maximum eligible shipping fee (£)" hint="Leave blank to cover any GrosGo delivery fee.">
              <input type="number" min=".01" step=".01" {...detail("maxFee")} />
            </Field>
          </Card>}
          <Card title="Eligibility">
            <Field label="Eligible customers"><select value={specificCustomers ? "selected" : "all"} onChange={(event) => setSpecificCustomers(event.target.value === "selected")}>
              <option value="all">All customers</option><option value="selected">Specific customers</option>
            </select></Field>
            {specificCustomers && <button type="button" className="ad-btn ghost" onClick={() => setPick({
              type: "customers", selected: config.customers ?? [], save: (ids) => updateConfig("customers", ids),
            })}><Plus size={15} />Choose customers · {config.customers?.length ?? 0} selected</button>}
          </Card>
          {!buyGet && <Card title="Minimum purchase"><Minimum value={config.minimum} onChange={(value) => updateConfig("minimum", value)} /></Card>}
          <Card title="Usage limits">
            <Field label="Total uses" hint="Leave blank for unlimited uses. Uses are counted on placed orders.">
              <input type="number" min={1} max={1000000} step={1} {...detail("limit")} />
            </Field>
            <label className="discount-check"><input type="checkbox" checked={!!config.once} onChange={(event) => updateConfig("once", event.target.checked)} />One use per customer account</label>
          </Card>
          <Card title="Combinations">
            <p className="ad-muted">Both discounts must allow the combination. One discount can apply per type.</p>
            {combinationOptions.map(([key, label]) => <label className="discount-check" key={key}>
              <input type="checkbox" checked={config.combines.includes(key)} onChange={(event) => updateConfig("combines",
                event.target.checked ? [...config.combines, key] : config.combines.filter((value) => value !== key))} />{label}
            </label>)}
          </Card>
          <Card title="Schedule">
            <div className="ad-grid">
              <Field label="Starts"><input type="datetime-local" required {...input("startsAt")} /></Field>
              <Field label="Ends (optional)"><input type="datetime-local" min={form.startsAt} {...input("endsAt")} /></Field>
            </div>
            <p className="ad-muted">Times are shown in your browser time zone.</p>
          </Card>
        </div>
        <aside className="discount-editor-main">
          <Card title="Summary">
            <strong>{form.title || "Untitled discount"}</strong>
            <p>{TYPES[form.kind][0]} · {form.method === "code" ? "Code" : "Automatic"}</p>
            {form.method === "code" && form.code && <button type="button" className="ad-btn ghost" onClick={copyCode}><Copy size={15} />{form.code}</button>}
            {copyState && <small role="status">{copyState}</small>}
            <p>{specificCustomers ? `${config.customers?.length ?? 0} customers selected` : "All customers"} · Online store</p>
            <p>{form.used} {form.used === 1 ? "use" : "uses"}</p>
            <div className="ad-switch-row ad-field"><b>Enabled</b><Switch checked={form.enabled} label="Discount enabled" onChange={(value) => update("enabled", value)} /></div>
          </Card>
          <Card title="Organisation">
            <Field label="Tags"><input maxLength={500} placeholder="Separate tags with commas" {...detail("tags")} /></Field>
          </Card>
          {form.id && <Card title="Actions">
            <button type="button" className="ad-btn ghost" onClick={() => onToggle(initial)}>{initial.enabled ? "Disable saved discount" : "Enable saved discount"}</button>
            <button type="button" className="ad-btn ghost" onClick={() => onActivity(form.id)}><History size={16} />View activity</button>
            <button type="button" className="ad-btn danger" onClick={() => onDelete(form)}><Trash2 size={16} />Archive discount</button>
          </Card>}
        </aside>
      </div>
    </form>
    {pick && <Picker title={`Select ${pick.type}`} options={options[pick.type]} selected={pick.selected}
      onClose={() => setPick(null)} onSave={(ids) => { pick.save(ids); setPick(null); }} />}
  </>;
}

function Activity({ id, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api(`${API}/${id}/activity`).then((result) => { if (active) setData(result); })
      .catch((error) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [id]);
  return <Modal wide title="Discount activity" onClose={onClose}>{error ? <p role="alert">{error}</p> : !data ? <Spinner /> : <>
    <h3>Redemptions</h3>
    {!data.redemptions.length ? <p>No redemptions yet.</p> : <ul>{data.redemptions.map((row) => <li key={row.orderId}>
      <Link to={`/admin/orders?order=${row.orderId}`}>{row.number}</Link> · {money(row.amount)} · {fmtDate(row.createdAt)}
    </li>)}</ul>}
    <h3>Changes</h3>
    <ul>{data.changes.map((row, index) => <li key={index}>{row.action} by {row.actor} · {fmtDate(row.createdAt)}</li>)}</ul>
  </>}</Modal>;
}

const toEditor = (row) => ({ ...row, startsAt: localDate(row.startsAt), endsAt: row.endsAt ? localDate(row.endsAt) : "" });

export default function Discounts() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [options, setOptions] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [selected, setSelected] = useState([]);
  const [choosing, setChoosing] = useState(false);
  const [editor, setEditor] = useState(null);
  const [activity, setActivity] = useState(null);
  const [archive, setArchive] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => setRevision((n) => n + 1);

  useEffect(() => {
    let active = true;
    setError("");
    Promise.all([api(API), api(API + "/options")]).then(([list, options]) => { if (active) { setRows(list.items); setOptions(options); } })
      .catch((error) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [revision]);

  const visible = (rows ?? []).filter((row) => (!status || row.status === status) && (!method || row.method === method) &&
    `${row.title} ${row.code || ""} ${row.config.tags || ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const chosen = visible.filter((row) => selected.includes(row.id));

  async function toggle(ids, enabled) {
    setBusy(true);
    try {
      await api(API + "/status", { method: "PATCH", body: { ids, enabled } });
      toast(enabled ? "Discounts enabled" : "Discounts disabled");
      setEditor(null); setSelected([]); refresh();
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`${API}/${archive.id}`, { method: "DELETE" });
      toast("Discount archived");
      setArchive(null); setEditor(null); refresh();
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  function exportRows() {
    const list = chosen.length ? chosen : visible;
    const output = [["Title", "Code", "Status", "Method", "Type", "Uses", "Starts UTC", "Ends UTC"],
      ...list.map((row) => [row.title,row.code,row.status,row.method,TYPES[row.kind][0],row.used,row.startsAt,row.endsAt])]
      .map((row) => row.map((value) => {
        const string = String(value ?? "");
        return '"' + (/^[\s]*[=+@-]|^[\t\r\n]/.test(string) ? "'" + string : string).replaceAll('"', '""') + '"';
      }).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([output], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "grosgo-discounts.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <>
    {editor ? <Editor key={editor.id ?? "new"} initial={editor} options={options} onClose={() => setEditor(null)}
      onSaved={(message) => { toast(message); setEditor(null); refresh(); }} onDuplicate={(row) => setEditor(newDiscount(row.kind, row))}
      onToggle={(row) => { if (!busy) toggle([row.id], !row.enabled); }} onActivity={setActivity} onDelete={setArchive} /> : <>
      <header className="ad-page-head discount-heading"><h1>Discounts</h1>
        <div className="discount-actions">
          <button className="ad-btn ghost" disabled={!visible.length} onClick={exportRows}><Download size={16} />Export CSV</button>
          <button className="ad-btn primary" disabled={!options} onClick={() => setChoosing(true)}><Plus size={17} />Add discount</button>
        </div>
      </header>
      <section className="ad-card">
        <div className="ad-toolbar">
          <select aria-label="Discount status" value={status} onChange={(event) => { setStatus(event.target.value); setSelected([]); }}>
            <option value="">All statuses</option>{["Active","Scheduled","Expired","Disabled"].map((value) => <option key={value}>{value}</option>)}
          </select>
          <label className="ad-search"><Search size={16} /><input type="search" aria-label="Search discounts" placeholder="Search title, code or tag"
            value={query} onChange={(event) => { setQuery(event.target.value); setSelected([]); }} /></label>
          <select aria-label="Discount method" value={method} onChange={(event) => { setMethod(event.target.value); setSelected([]); }}>
            <option value="">All methods</option><option value="code">Code</option><option value="automatic">Automatic</option>
          </select>
        </div>
        {!!chosen.length && <div className="products-bulk"><b>{chosen.length} selected</b>
          <button className="ad-btn ghost" disabled={busy || chosen.length > 100} onClick={() => toggle(chosen.map((row) => row.id),true)}>Enable</button>
          <button className="ad-btn ghost" disabled={busy || chosen.length > 100} onClick={() => toggle(chosen.map((row) => row.id),false)}>Disable</button>
        </div>}
        {error ? <div className="ad-alert error" role="alert">{error} <button className="ad-btn ghost" onClick={refresh}>Retry</button></div>
          : !rows ? <Spinner /> : !visible.length ? <Empty icon={<Percent size={28} />} title={rows.length ? "No matching discounts" : "No discounts yet"}
            text={rows.length ? "Try changing the search or filters." : "Create a discount code or an automatic offer for checkout."} />
          : <div className="ad-table-wrap"><table className="ad-table discount-table">
            <thead><tr><th scope="col"><input type="checkbox" aria-label="Select matching discounts" checked={chosen.length === visible.length}
              onChange={(event) => setSelected(event.target.checked ? visible.map(({ id }) => id) : [])} /></th>
              {["Title", "Status", "Method", "Eligibility", "Type", "Combinations", "Uses"].map((title) => <th key={title} scope="col">{title}</th>)}
            </tr></thead>
            <tbody>{visible.map((row) => <tr key={row.id}>
              <td><input type="checkbox" aria-label={`Select ${row.title}`} checked={selected.includes(row.id)}
                onChange={(event) => setSelected((current) => event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))} /></td>
              <td><button className="products-name" onClick={() => setEditor(toEditor(row))}>{row.title}</button>
                {row.code && <small className="discount-code">{row.code}</small>}</td>
              <td><Badge status={row.status} /></td><td>{row.code ? "Code" : "Automatic"}</td>
              <td>{row.config.customers.length ? `${row.config.customers.length} selected` : "All customers"}</td>
              <td>{TYPES[row.kind][0]}</td><td>{row.config.combines.join(", ") || "None"}</td><td>{row.used}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>
    </>}
    {choosing && <Modal title="Choose a discount type" onClose={() => setChoosing(false)}>
      <div className="discount-types">{Object.entries(TYPES).map(([key, [title, description, Icon]]) => <button type="button" key={key}
        onClick={() => { setChoosing(false); setEditor(newDiscount(key)); }}><Icon size={21} /><span><strong>{title}</strong><small>{description}</small></span><ChevronRight size={17} /></button>)}</div>
    </Modal>}
    {activity && <Activity id={activity} onClose={() => setActivity(null)} />}
    {archive && <Confirm title="Archive discount?" message={`“${archive.title}” will no longer apply to new orders.`} confirmLabel="Archive" busy={busy}
      onConfirm={remove} onClose={() => { if (!busy) setArchive(null); }} />}
  </>;
}
