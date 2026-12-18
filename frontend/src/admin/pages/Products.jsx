import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Columns3, Download, Eye, Package, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { api } from "../../api.js";
import { Confirm, Empty, Modal, Pagination, Spinner, Thumb, money, useDebounced, useToast } from "../ui.jsx";
import ProductForm from "./ProductForm.jsx";
import "./products-workspace.css";

const COLUMNS = [
  ["status", "Status"], ["inventory", "Inventory"], ["category", "Category"],
  ["channels", "Channel"], ["catalogue", "Catalogue"], ["type", "Product type"], ["vendor", "Vendor"],
];
const PAGE_SIZE = 10;
const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });
const number = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

const PERIODS = [
  ["today", "Today", "Yesterday up to the same time"],
  ["7", "Last 7 days", "Previous 7 days"],
  ["30", "Last 30 days", "Previous 30 days"],
];

function Summary({ data, error, period, onPeriodChange }) {
  const picker = useRef(null);
  const [, label, comparison] = PERIODS.find(([value]) => value === period);
  useEffect(() => {
    const close = (event) => {
      if (picker.current?.open && !picker.current.contains(event.target)) picker.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const current = data?.period === period ? data : null;
  const previous = current?.previous;
  return <section className="products-insights" aria-label={`Product performance · ${label}`}>
    <div className="products-insights-period">
      <details ref={picker} className="products-period-picker" onKeyDown={(event) => {
        if (event.key === "Escape" && picker.current.open) {
          picker.current.open = false;
          picker.current.querySelector("summary").focus();
        }
      }}>
        <summary><CalendarDays size={16} />{label}<ChevronDown size={14} /></summary>
        <fieldset>
          <legend className="products-period-legend">Reporting period (UTC)</legend>
          {PERIODS.map(([value, title, description]) => <button key={value} type="button" aria-pressed={period === value}
            onClick={() => {
              picker.current.open = false;
              picker.current.querySelector("summary").focus();
              onPeriodChange(value);
            }}>
            <span className="products-period-indicator" aria-hidden="true" />
            <span><strong>{title}</strong><small>Compared to {description.toLowerCase()}</small></span>
          </button>)}
        </fieldset>
      </details>
    </div>
    {error ? <div className="ad-alert error" role="alert">{error}</div>
      : !current ? <div className="products-insights-loading" role="status">Loading product performance…</div>
      : <dl aria-live="polite">
        <div><dt title="Uses current stock and units from orders with confirmed payments.">Estimated sell-through</dt>
          <dd>{current.sellThrough == null ? "No confirmed sales" : percent.format(current.sellThrough)}</dd>
          {previous?.sellThrough != null && <dd className="products-comparison">{comparison} · {percent.format(previous.sellThrough)}</dd>}</div>
        <div><dt title="Current stock for products with sales, divided by their average daily sales for the selected period.">Estimated days of stock</dt>
          <dd>{current.inventoryDays == null ? "No confirmed sales" : number.format(current.inventoryDays)}</dd>
          {previous?.inventoryDays != null && <dd className="products-comparison">{comparison} · {number.format(previous.inventoryDays)} days</dd>}</div>
        <div><dt title="Gross product revenue from orders with confirmed payments, before discounts and delivery charges.">ABC product revenue</dt>
          <dd className="products-revenue">{current.abc ? Object.entries(current.abc).map(([key, value]) =>
            <span key={key}><b>{key}</b> {money(value)}</span>) : "No confirmed sales"}</dd>
          {previous?.abc && <dd className="products-comparison">{comparison} · {money(previous.revenue)} total</dd>}</div>
      </dl>}
  </section>;
}

function ImportProducts({ onClose, onSaved }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function pick(file) {
    setError("");
    setRows(null);
    if (!file) return;
    try {
      if (file.size > 190 * 1024) throw new Error("Choose a JSON file under 190 KB.");
      const contents = JSON.parse((await file.text()).replace(/^\uFEFF/, ""));
      const products = Array.isArray(contents) ? contents : contents?.products;
      if (!Array.isArray(products) || !products.length || products.length > 100) {
        throw new Error("The file must contain 1 to 100 products.");
      }
      setRows(products);
    } catch (error) {
      setError(error instanceof SyntaxError ? "The file does not contain valid JSON." : error.message);
    }
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const result = await api("/admin/products/import", { method: "POST", body: { products: rows } });
      onSaved(result.imported);
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return <Modal title="Import products" onClose={() => { if (!busy) onClose(); }}
    footer={<button className="ad-btn primary" disabled={!rows || busy} onClick={submit}>
      {busy ? "Importing…" : rows ? `Import ${rows.length} products` : "Import products"}
    </button>}>
    <div className="ad-form">
      <p>Import new products from a GrosGo JSON file with product names, category slugs and prices. Existing products are protected from duplicates, and imported products start hidden for review.</p>
      <label className="ad-field"><span>Product file</span>
        <input type="file" accept=".json,application/json" disabled={busy} onChange={(event) => pick(event.target.files?.[0])} />
      </label>
      {error && <p className="ad-alert error" role="alert">{error}</p>}
    </div>
  </Modal>;
}

function ProductCell({ column, product }) {
  switch (column) {
    case "status":
      return <span className={`products-status ${product.isActive ? "is-active" : ""}`}>{product.isActive ? "Active" : "Hidden"}</span>;
    case "inventory":
      return <span className={product.stock <= 10 ? "products-stock-low" : ""}>
        {product.stock === 0 ? "Out of stock" : `${product.stock} in stock`}
      </span>;
    case "category": return product.category;
    case "channels": return product.isActive && product.categoryActive ? "Online store" : "—";
    case "catalogue": return "GrosGo";
    case "type": return product.details?.productType || "—";
    case "vendor": return product.details?.vendor || "—";
  }
}

export default function Products() {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query);
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [summary, setSummary] = useState(null);
  const [period, setPeriod] = useState("30");
  const [summaryError, setSummaryError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState([]);
  const [columns, setColumns] = useState(COLUMNS.map(([key]) => key));
  const [form, setForm] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const selectAll = useRef(null);
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    api("/admin/categories").then((result) => setCategories(result.categories)).catch((error) => toast(error.message, "error"));
  }, [toast]);

  useEffect(() => {
    let active = true;
    setSummaryError("");
    api(`/admin/products/summary?period=${period}`).then((result) => { if (active) setSummary(result); })
      .catch((error) => { if (active) setSummaryError(error.message); });
    return () => { active = false; };
  }, [period, revision]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page, pageSize: PAGE_SIZE, q: debouncedQuery, category, status, sort });
    api(`/admin/products?${params}`).then((result) => {
      if (!active) return;
      const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
      if (page > lastPage) setPage(lastPage);
      else setData(result);
    }).catch((error) => { if (active) setError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, debouncedQuery, category, status, sort, revision]);

  const visible = data?.items || [];
  const matchingSelection = visible.filter((product) => selected.includes(product.id));
  const allSelected = !!visible.length && matchingSelection.length === visible.length;
  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = matchingSelection.length > 0 && !allSelected;
  }, [allSelected, matchingSelection.length]);

  function changeFilter(setter, value) {
    setter(value);
    setPage(1);
    setSelected([]);
  }

  async function changeVisibility(isActive) {
    setBusy(true);
    try {
      await api("/admin/products/visibility", { method: "PATCH", body: { ids: matchingSelection.map((p) => p.id), isActive } });
      toast(isActive ? "Selected products made active" : "Selected products hidden");
      setSelected([]);
      refresh();
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  async function exportProducts() {
    setBusy(true);
    try {
      let products = matchingSelection;
      if (!products.length) {
        const params = new URLSearchParams({ pageSize: 100, q: debouncedQuery, category, status, sort });
        const result = await api(`/admin/products?${params}`);
        products = [...result.items];
        for (let page = 2; page <= Math.ceil(result.total / 100); page++) {
          params.set("page", page);
          products.push(...(await api(`/admin/products?${params}`)).items);
        }
      }
      const fields = products.map(({ name, categorySlug, price, unit, tag, image, rating, popularity, stock, inventory, details, isActive }) =>
        ({ name, categorySlug, price, unit, tag, image, rating, popularity, stock, inventory, details, isActive }));
      const file = new Blob([JSON.stringify({ products: fields }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = "grosgo-products.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/admin/products/${deleting.id}`, { method: "DELETE" });
      toast("Product deleted");
      setSelected((current) => current.filter((id) => id !== deleting.id));
      setDeleting(null);
      refresh();
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }

  if (form) return <ProductForm key={form.id ? "edit-" + form.id : "add"} product={form.id ? form : null} categories={categories}
    onClose={() => { setForm(null); setViewing(null); }} onSaved={(saved) => {
      if (viewing) setViewing({ ...viewing, ...saved });
      setForm(null);
      refresh();
    }} />;
  if (viewing) return <ProductForm key={"view-" + viewing.id} product={viewing} categories={categories} readOnly
    onClose={() => setViewing(null)} onEdit={() => setForm(viewing)} />;

  const displayedColumns = COLUMNS.filter(([key]) => columns.includes(key));
  const hasFilter = debouncedQuery || category || status;
  return <div className="products-workspace">
    <header className="ad-page-head products-workspace-head">
      <h1><span><Package size={22} /></span>Products</h1>
      <div className="products-actions">
        <button className="ad-btn ghost" disabled={busy || !categories.length} onClick={() => setImporting(true)}><Upload size={16} />Import</button>
        <button className="ad-btn ghost" disabled={busy || loading || !data?.total} onClick={exportProducts}><Download size={16} />Export</button>
        <button className="ad-btn primary" onClick={() => setForm({})} disabled={!categories.length}><Plus size={17} />Add product</button>
      </div>
    </header>
    <Summary data={summary} error={summaryError} period={period} onPeriodChange={setPeriod} />
    <section className="ad-card products-list">
      <div className="ad-toolbar products-toolbar">
        <select value={status} onChange={(event) => changeFilter(setStatus, event.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option><option value="active">Active</option><option value="hidden">Hidden</option><option value="low">Low stock</option>
        </select>
        <label className="ad-search"><Search size={16} /><input type="search" value={query}
          onChange={(event) => changeFilter(setQuery, event.target.value)} placeholder="Search name, SKU or barcode…" aria-label="Search products" /></label>
        <select value={category} onChange={(event) => changeFilter(setCategory, event.target.value)} aria-label="Filter by category">
          <option value="">All collections</option>{categories.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}
        </select>
        <select value={sort} onChange={(event) => changeFilter(setSort, event.target.value)} aria-label="Sort products">
          <option value="newest">Newest first</option><option value="name">Name A–Z</option><option value="stock">Lowest stock</option>
        </select>
        <details className="products-column-menu">
          <summary className="ad-btn ghost"><Columns3 size={16} />Columns <ChevronDown size={13} /></summary>
          <div>{COLUMNS.map(([key, label]) => <label key={key}><input type="checkbox" checked={columns.includes(key)}
            onChange={(event) => setColumns((current) => event.target.checked ? [...current, key] : current.filter((value) => value !== key))} />{label}</label>)}</div>
        </details>
      </div>
      {matchingSelection.length > 0 && <div className="products-bulk">
        <b>{matchingSelection.length} selected</b>
        <button className="ad-btn ghost" disabled={busy || loading} onClick={() => changeVisibility(true)}>Make active</button>
        <button className="ad-btn ghost" disabled={busy || loading} onClick={() => changeVisibility(false)}>Hide</button>
      </div>}
      {error ? <div className="ad-alert error" role="alert">{error} <button className="ad-btn ghost" onClick={refresh}>Retry</button></div>
        : !data ? <Spinner />
        : !visible.length ? <Empty icon={<Package size={28} />} title="No products found" text={hasFilter ? "Try different filters." : "Add your first product to get started."} />
        : <div className={`ad-table-wrap ${loading ? "busy" : ""}`}>
          <table className="ad-table products-table">
            <thead><tr>
              <th scope="col"><input ref={selectAll} type="checkbox" checked={allSelected} aria-label="Select all products on this page"
                onChange={(event) => setSelected(event.target.checked ? visible.map(({ id }) => id) : [])} /></th>
              <th scope="col">Product</th>
              {displayedColumns.map(([key, label]) => <th key={key} scope="col">{label}</th>)}
              <th scope="col">Actions</th>
            </tr></thead>
            <tbody>{visible.map((product) => <tr key={product.id} className={selected.includes(product.id) ? "is-selected" : ""}>
              <td><input type="checkbox" checked={selected.includes(product.id)} aria-label={`Select ${product.name}`}
                onChange={(event) => setSelected((current) => event.target.checked ? [...current, product.id] : current.filter((id) => id !== product.id))} /></td>
              <td><div className="ad-cell-product"><Thumb image={product.image} art={product.art} size={36} />
                <div><button className="products-name" onClick={() => setViewing(product)}>{product.name}</button>
                </div>
              </div></td>
              {displayedColumns.map(([key]) => <td key={key}><ProductCell column={key} product={product} /></td>)}
              <td className="actions">
                <button type="button" className="ad-icon-btn" onClick={() => setViewing(product)} title="View product" aria-label={`View ${product.name}`}><Eye size={16} /></button>
                <button className="ad-icon-btn" title="Edit" aria-label={`Edit ${product.name}`} onClick={() => setForm(product)}><Pencil size={16} /></button>
                <button className="ad-icon-btn danger" title="Delete" aria-label={`Delete ${product.name}`} onClick={() => setDeleting(product)}><Trash2 size={16} /></button>
              </td>
            </tr>)}</tbody>
          </table>
        </div>}
      {data && !error && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={(value) => { setSelected([]); setPage(value); }} />}
    </section>
    {importing && <ImportProducts onClose={() => setImporting(false)} onSaved={(count) => {
      setImporting(false); setSelected([]); setPage(1); refresh(); toast(`${count} products imported as hidden`);
    }} />}
    {deleting && <Confirm title="Delete product?" message={`“${deleting.name}” will be removed from the storefront.`}
      busy={busy} onConfirm={remove} onClose={() => { if (!busy) setDeleting(null); }} />}
  </div>;
}
