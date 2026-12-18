import { useEffect, useState } from "react";
import { ArrowLeft, Columns3, Eye, Layers, Loader2, Package, Pencil, Plus, Save, Search, Store, Trash2 } from "lucide-react";
import { api } from "../../api.js";
import { Confirm, Empty, Field, ImageUploader, Modal, Spinner, Switch, Thumb, fmtDate, useDebounced, useToast } from "../ui.jsx";
import "./collections.css";

const API = "/admin/collections";
const ATTRIBUTES = {
  category: "Category", compareAtPrice: "Compare-at price", stock: "Inventory stock", price: "Price",
  status: "Status", tag: "Tag", title: "Title", productType: "Product type", unit: "Pack size", vendor: "Vendor",
};
const OPERATORS = { eq: "is equal to", contains: "contains", starts: "starts with", lt: "is less than",
  lte: "is at most", gt: "is greater than", gte: "is at least" };
const NUMERIC = new Set(["compareAtPrice", "stock", "price"]);
const COLUMNS = [["products", "Products"], ["conditions", "Conditions"], ["updated", "Updated"], ["channel", "Sales channel"]];

function ProductPicker({ products, selected, onClose, onSave }) {
  const [query, setQuery] = useState("");
  const [searchBy, setSearchBy] = useState("all");
  const [status, setStatus] = useState("");
  const [ids, setIds] = useState(selected);
  const visible = products.filter((p) => (!status || p.isActive === (status === "active")) &&
    (searchBy === "title" ? p.name : searchBy === "category" ? p.category : `${p.name} ${p.category} ${p.unit}`)
      .toLowerCase().includes(query.trim().toLowerCase()));
  return <Modal wide title="Select products to include" onClose={onClose}
    footer={<><span className="ad-chip">{ids.length} selected</span><button type="button" className="ad-btn ghost" onClick={onClose}>Cancel</button>
      <button type="button" className="ad-btn primary" onClick={() => onSave(ids)}>Apply selection</button></>}>
    <div className="collections-picker-tools">
      <label className="ad-search"><Search size={16} /><input type="search" aria-label="Search products" placeholder="Search products" value={query}
        onChange={(event) => setQuery(event.target.value)} /></label>
      <select aria-label="Search by" value={searchBy} onChange={(event) => setSearchBy(event.target.value)}>
        <option value="all">Search all fields</option><option value="title">Product title</option><option value="category">Category</option>
      </select>
      <select aria-label="Product visibility" value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">All statuses</option><option value="active">Active</option><option value="hidden">Hidden</option>
      </select>
    </div>
    <div className="collections-picker-list">
      {!visible.length && <p>No matching products.</p>}
      {visible.map((product) => {
        const id = String(product.id);
        return <label key={id}>
          <input type="checkbox" checked={ids.includes(id)} disabled={!ids.includes(id) && ids.length >= 1000}
            onChange={(event) => setIds((current) => event.target.checked ? [...current, id] : current.filter((value) => value !== id))} />
          <Thumb image={product.image} art={product.art} size={40} />
          <span>{product.name}</span>{!product.isActive && <span className="ad-badge gray">Hidden</span>}
        </label>;
      })}
    </div>
  </Modal>;
}

function Rules({ rules, match, onRules, onMatch }) {
  const [attribute, setAttribute] = useState("");
  const [choosing, setChoosing] = useState(false);
  function update(index, changes) {
    onRules(rules.map((rule, position) => position === index ? { ...rule, ...changes } : rule));
  }
  return <>
    <Field label="Match conditions">
      <select value={match} onChange={(event) => onMatch(event.target.value)}><option value="all">All conditions</option><option value="any">Any condition</option></select>
    </Field>
    {rules.map((rule, index) => {
      const numeric = NUMERIC.has(rule.field);
      const operators = numeric ? ["eq", "lt", "lte", "gt", "gte"] : rule.field === "status" ? ["eq"] : ["eq", "contains", "starts"];
      return <div className="collection-rule" key={index}>
        <strong>{ATTRIBUTES[rule.field]}</strong>
        <select aria-label={`Condition ${index + 1} operator`} value={rule.operator} onChange={(event) => update(index, { operator: event.target.value })}>
          {operators.map((operator) => <option key={operator} value={operator}>{OPERATORS[operator]}</option>)}
        </select>
        <div className="ad-field collection-rule-value">
          {rule.field === "status" ? <select aria-label={`Condition ${index + 1} status`} value={rule.value} onChange={(event) => update(index, { value: event.target.value })}>
            <option value="active">Active</option><option value="hidden">Hidden</option>
          </select> : <input required aria-label={`Condition ${index + 1} value`} type={numeric ? "number" : "text"} min={numeric ? 0 : undefined}
            step={numeric ? "any" : undefined} value={rule.value} onChange={(event) => update(index, { value: event.target.value })} />}
          <button type="button" className="ad-icon-btn danger" aria-label={`Remove condition ${index + 1}`}
            onClick={() => onRules(rules.filter((_, position) => position !== index))}><Trash2 size={15} /></button>
        </div>
      </div>;
    })}
    <button type="button" className="ad-btn ghost" disabled={rules.length >= 20} aria-expanded={choosing}
      onClick={() => { setAttribute(""); setChoosing(!choosing); }}><Plus size={16} />Add condition</button>
    {choosing && <div className="collection-attributes">
      <label className="ad-search"><Search size={16} /><input aria-label="Search attributes" placeholder="Search attributes" value={attribute}
        onChange={(event) => setAttribute(event.target.value)} /></label>
      {Object.entries(ATTRIBUTES).filter(([, label]) => label.toLowerCase().includes(attribute.trim().toLowerCase())).map(([field, label]) => (
        <button type="button" className="ad-btn ghost" key={field} onClick={() => {
          onRules([...rules, { field, operator: "eq", value: field === "status" ? "active" : "" }]); setChoosing(false);
        }}>{label}</button>
      ))}
    </div>}
  </>;
}

function CollectionEditor({ collection, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ title: "", image: "", icon: "🛒", sub: "", blurb: "", isActive: true, ...collection });
  const config = collection?.config;
  const [mode, setMode] = useState(config?.mode ?? "manual");
  const [match, setMatch] = useState(config?.match ?? "all");
  const [rules, setRules] = useState(config?.rules ?? []);
  const [ids, setIds] = useState((collection?.productIds ?? []).map(String));
  const [seoTitle, setSeoTitle] = useState(config?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(config?.seoDescription ?? "");
  const [products, setProducts] = useState(null);
  const [productsError, setProductsError] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState("");
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const pendingRules = useDebounced(rules);
  const ready = pendingRules.length > 0 && pendingRules.every((rule) => rule.value.trim());
  const input = (key) => ({ value: form[key], onChange: (event) => setForm((current) => ({ ...current, [key]: event.target.value })) });

  useEffect(() => {
    let active = true;
    api(API + "/products").then((data) => { if (active) setProducts(data.products); })
      .catch((error) => { if (active) setProductsError(error.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (mode !== "automatic" || !ready) return;
    let active = true;
    setPreview(null);
    setPreviewError("");
    api(API + "/preview", { method: "POST", body: { config: { mode, match, rules: pendingRules } } })
      .then((data) => { if (active) setPreview({ match, rules: pendingRules, ids: data.productIds.map(String) }); })
      .catch((error) => { if (active) setPreviewError(error.message); });
    return () => { active = false; };
  }, [mode, match, pendingRules, ready]);

  const currentPreview = preview?.rules === rules && preview.match === match ? preview.ids : null;
  const productMap = new Map((products ?? []).map((p) => [String(p.id), p]));
  const items = mode === "assigned" ? products?.filter((p) => p.categoryId === collection?.id) ?? []
    : (mode === "manual" ? ids : currentPreview ?? []).map((id) => productMap.get(id)).filter(Boolean);
  const pending = mode === "automatic" && rules.length > 0 && rules.every((rule) => rule.value.trim()) && !currentPreview && !previewError;
  const path = collection?.slug ? `/collections/${collection.slug}` : "/collections/";

  async function save(event) {
    event.preventDefault();
    if (busy || uploading) return;
    setBusy(true);
    setError("");
    try {
      await api(collection ? `${API}/${collection.id}` : API, {
        method: collection ? "PUT" : "POST",
        body: { ...form, config: { mode, rules, match, productIds: ids, seoTitle, seoDescription } },
      });
      toast(collection ? "Collection updated" : "Collection added");
      onSaved();
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return <>
    <form className="collections-editor" onSubmit={save}>
      <header className="ad-page-head collections-heading">
        <div><button type="button" className="collections-back" onClick={onClose} disabled={busy}><ArrowLeft size={16} />Collections</button>
          <h1><span className="collections-icon"><Layers size={19} aria-hidden="true" /></span>{collection ? "Edit collection" : "Add collection"}</h1></div>
      </header>
      {error && <div className="ad-alert error" role="alert">{error}</div>}
      <div className="collections-editor-columns">
        <div className="collections-editor-main">
          <section className="ad-card collections-panel">
            <h2><span className="collections-icon"><Layers size={17} aria-hidden="true" /></span>Collection details</h2>
            <div className="collections-identity">
              <div className="collections-media"><h3>Collection image</h3><ImageUploader value={form.image} onChange={(image) => setForm((current) => ({ ...current, image }))} onBusyChange={setUploading} compact /></div>
              <div>
                <Field label="Collection name"><input required maxLength={120} placeholder="e.g. Pantry favourites" {...input("title")} /></Field>
                <Field label="Short tagline"><input maxLength={190} {...input("sub")} /></Field>
                <Field label="Description"><textarea rows={4} maxLength={400} {...input("blurb")} /></Field>
              </div>
            </div>
          </section>
          <section className="ad-card collections-panel">
            <h2><span className="collections-icon"><Package size={17} aria-hidden="true" /></span>Collection items{products && !pending && <span className="collections-count">{items.length}</span>}</h2>
            <div className="collections-item-controls">
              <Field label="Include products by">
                <select value={mode} onChange={(event) => setMode(event.target.value)}>
                  <option value="manual">Manual selection</option><option value="automatic">Automatic conditions</option>
                  <option value="assigned">Assigned category</option>
                </select>
              </Field>
              {mode === "manual" && <button type="button" className="ad-btn ghost" disabled={!products} onClick={() => setPicker(true)}><Plus size={16} />Add products</button>}
              {mode === "automatic" && <Rules rules={rules} match={match} onRules={setRules} onMatch={setMatch} />}
              {mode === "assigned" && <p className="ad-muted">Products assigned to this category in the product editor are included automatically.</p>}
            </div>
            {productsError || previewError ? <p role="alert">{productsError || previewError}</p>
              : !products || pending ? <Spinner label="Finding collection items…" />
              : items.length ? <ul className="collection-items">
                {items.map((product) => <li key={product.id}>
                  <Thumb image={product.image} art={product.art} size={58} /><strong>{product.name}</strong>
                  {!product.isActive && <span className="ad-badge gray">Hidden</span>}
                </li>)}
              </ul> : <p className="collections-empty ad-muted">{mode === "automatic" && !ready ? "Complete a condition to preview matching products." : "No products in this collection yet."}</p>}
          </section>
          <section className="ad-card collections-panel">
            <h2><span className="collections-icon"><Search size={17} aria-hidden="true" /></span>Search engine listing</h2>
            <div className="collections-seo"><small>{path}</small><strong>{seoTitle || form.title || "Collection title"}</strong>
              {(seoDescription || form.blurb) && <p>{seoDescription || form.blurb}</p>}
            </div>
            <details>
              <summary>Edit search listing</summary>
              <Field label="Page title"><input value={seoTitle} maxLength={70} onChange={(event) => setSeoTitle(event.target.value)} /></Field>
              <Field label="Meta description"><textarea rows={3} value={seoDescription} maxLength={320} onChange={(event) => setSeoDescription(event.target.value)} /></Field>
            </details>
          </section>
        </div>
        <aside className="collections-editor-main">
          <section className="ad-card collections-panel">
            <h2><span className="collections-icon"><Store size={17} aria-hidden="true" /></span>Publishing</h2>
            <div className="ad-switch-row ad-field"><div><b>{form.isActive ? "Online store" : "Hidden"}</b>
              <small>{collection?.assignedCount ? "Hiding also hides products assigned to this category." : "Show this collection on the storefront."}</small></div>
              <Switch checked={form.isActive} label="Visible on the online store" onChange={(isActive) => setForm((current) => ({ ...current, isActive }))} />
            </div>
            <Field label="Collection icon"><input maxLength={16} {...input("icon")} /></Field>
          </section>
          <div className="collections-submit">
            <button className="ad-btn primary" type="submit" disabled={busy || uploading}>
              {busy ? <Loader2 className="ad-spin" size={16} /> : <Save size={16} />}{collection ? "Save changes" : "Add collection"}
            </button>
          </div>
        </aside>
      </div>
    </form>
    {picker && <ProductPicker products={products} selected={ids} onClose={() => setPicker(false)}
      onSave={(value) => { setIds(value); setPicker(false); }} />}
  </>;
}

export default function Collections() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null);
  const [selected, setSelected] = useState([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("updated");
  const [columns, setColumns] = useState(COLUMNS.map(([key]) => key));
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);
  useEffect(() => {
    let active = true;
    setError("");
    api(API).then((data) => { if (active) setRows(data.collections); })
      .catch((error) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [revision]);

  const visible = rows?.filter((row) =>
    (!status || row.isActive === (status === "active")) && `${row.title} ${row.sub}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => sort === "title" ? a.title.localeCompare(b.title)
      : sort === "products" ? b.productCount - a.productCount : new Date(b.updatedAt) - new Date(a.updatedAt)) ?? [];
  const visibleSelection = visible.filter((row) => selected.includes(row.id)).map((row) => row.id);
  const shown = COLUMNS.filter(([key]) => columns.includes(key));

  async function changeVisibility(isActive) {
    setBusy(true);
    try {
      await api(API + "/visibility", { method: "PATCH", body: { ids: visibleSelection, isActive } });
      setSelected([]);
      toast(isActive ? "Collections published" : "Collections hidden");
      refresh();
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`${API}/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      toast("Collection deleted");
      refresh();
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  if (form) return <CollectionEditor collection={form.id ? form : null} onClose={() => setForm(null)}
    onSaved={() => { setForm(null); refresh(); }} />;

  return <div className="collections-workspace">
    <header className="ad-page-head collections-heading">
      <div><Layers size={22} /><h1>Collections</h1></div>
      <button className="ad-btn primary" onClick={() => setForm({})}><Plus size={17} />Add collection</button>
    </header>
    <section className="ad-card collections-list">
      <div className="ad-toolbar collections-toolbar">
        <select aria-label="Filter collection status" value={status} onChange={(event) => { setStatus(event.target.value); setSelected([]); }}>
          <option value="">All statuses</option><option value="active">Published</option><option value="hidden">Hidden</option>
        </select>
        <label className="ad-search"><Search size={16} /><input type="search" aria-label="Search collections" placeholder="Search collections"
          value={query} onChange={(event) => { setQuery(event.target.value); setSelected([]); }} /></label>
        <select aria-label="Sort collections" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="updated">Recently updated</option><option value="title">Title A–Z</option><option value="products">Most products</option>
        </select>
        <details className="products-column-menu">
          <summary className="ad-btn ghost"><Columns3 size={16} />Columns</summary>
          <div>{COLUMNS.map(([key, title]) => <label key={key}><input type="checkbox" checked={columns.includes(key)}
            onChange={(event) => setColumns((current) => event.target.checked ? [...current, key] : current.filter((value) => value !== key))} />{title}</label>)}</div>
        </details>
      </div>
      {!!visibleSelection.length && <div className="products-bulk"><b>{visibleSelection.length} selected</b>
        <button className="ad-btn ghost" disabled={busy} onClick={() => changeVisibility(true)}>Publish</button>
        <button className="ad-btn ghost" disabled={busy} onClick={() => changeVisibility(false)}>Hide</button>
      </div>}
      {error ? <div className="ad-alert error" role="alert">{error} <button className="ad-btn ghost" onClick={refresh}>Retry</button></div>
        : !rows ? <Spinner /> : !visible.length ? <Empty icon={<Layers size={28} />} title={query || status ? "No matching collections" : "No collections yet"} />
        : <div className="ad-table-wrap"><table className="ad-table collections-table">
          <thead><tr><th scope="col"><input type="checkbox" aria-label="Select all visible collections"
            checked={visibleSelection.length === visible.length} onChange={(event) => setSelected(event.target.checked ? visible.map(({ id }) => id) : [])} /></th>
            <th scope="col">Title</th>{shown.map(([key, title]) => <th key={key} scope="col">{title}</th>)}<th scope="col">Actions</th></tr></thead>
          <tbody>{visible.map((row) => {
            const cells = {
              products: row.productCount,
              conditions: row.config.mode === "automatic" ? row.config.rules.map((rule) => `${ATTRIBUTES[rule.field]} ${OPERATORS[rule.operator]} ${rule.value}`).join(" · ")
                : row.config.mode === "manual" ? "Manual selection" : "Assigned category",
              updated: fmtDate(row.updatedAt),
              channel: row.isActive ? "Online store" : "Hidden",
            };
            return <tr key={row.id} className={selected.includes(row.id) ? "is-selected" : undefined}>
              <td><input type="checkbox" aria-label={`Select ${row.title}`} checked={selected.includes(row.id)}
                onChange={(event) => setSelected((current) => event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))} /></td>
              <td><div className="ad-cell-product"><Thumb image={row.image} icon={row.icon} size={36} />
                <button className="products-name" onClick={() => setForm(row)}>{row.title}</button></div></td>
              {shown.map(([key]) => <td key={key}>{cells[key]}</td>)}
              <td className="actions">
                {row.isActive && <a className="ad-icon-btn" href={`/collections/${row.slug}`} target="_blank" rel="noreferrer" aria-label={`View ${row.title}`}><Eye size={16} /></a>}
                <button className="ad-icon-btn" aria-label={`Edit ${row.title}`} onClick={() => setForm(row)}><Pencil size={16} /></button>
                <button className="ad-icon-btn danger" aria-label={`Delete ${row.title}`} disabled={!!row.assignedCount}
                  title={row.assignedCount ? "Move assigned products before deleting" : "Delete collection"} onClick={() => setDeleting(row)}><Trash2 size={16} /></button>
              </td>
            </tr>;
          })}</tbody>
        </table></div>}
    </section>
    {deleting && <Confirm title="Delete collection?" message={`“${deleting.title}” will be removed from the online store.`}
      busy={busy} onConfirm={remove} onClose={() => { if (!busy) setDeleting(null); }} />}
  </div>;
}
