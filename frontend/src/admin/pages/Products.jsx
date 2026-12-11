import { useCallback, useEffect, useState } from "react";
import { Loader2, Package, Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import { api } from "../../api.js";
import { Confirm, Empty, Field, ImageUploader, Modal, Pagination, Spinner, Switch, Thumb, money, useDebounced, useToast } from "../ui.jsx";

const BLANK = { name: "", categoryId: "", price: "", unit: "", tag: "", image: "", stock: 100, rating: 4.5, popularity: 50, isActive: true };

function ProductForm({ product, categories, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(product ? { ...BLANK, ...product, categoryId: product.categoryId } : { ...BLANK, categoryId: categories[0]?.id || "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault(); setErr("");
    if (!f.name.trim()) return setErr("Please enter a product name.");
    if (!f.categoryId) return setErr("Please choose a category.");
    if (f.price === "" || Number(f.price) < 0) return setErr("Please enter a valid price.");
    setBusy(true);
    try {
      const body = { ...f, price: Number(f.price), stock: Number(f.stock), rating: Number(f.rating), popularity: Number(f.popularity), categoryId: Number(f.categoryId) };
      const d = product ? await api(`/admin/products/${product.id}`, { method: "PUT", body }) : await api("/admin/products", { method: "POST", body });
      toast(product ? "Product updated" : "Product added");
      onSaved(d.product);
    } catch (x) { setErr(x.message); setBusy(false); }
  };

  return (
    <Modal wide title={product ? "Edit product" : "Add product"} subtitle={product ? product.name : "New items appear on the storefront straight away."} onClose={onClose}
      footer={<><button type="button" className="ad-btn ghost" onClick={onClose}>Cancel</button>
        <button type="submit" form="product-form" className="ad-btn primary" disabled={busy}>{busy ? <Loader2 className="ad-spin" size={16} /> : <Save size={16} />}{product ? "Save changes" : "Add product"}</button></>}>
      <form id="product-form" onSubmit={save} className="ad-form two-col">
        <div className="ad-form-side">
          <span className="ad-label">Product image</span>
          <ImageUploader value={f.image} onChange={(image) => setF((x) => ({ ...x, image }))}
            hint={product?.art ? "This product currently shows an emoji tile. Upload a photo to replace it." : "Square photos (800×800) look best on the cards."} />
        </div>
        <div className="ad-form-main">
          <div className="ad-grid">
            <Field label="Product name *" span><input value={f.name} onChange={set("name")} placeholder="e.g. Premium Basmati Rice" maxLength={160} autoFocus /></Field>
            <Field label="Category *">
              <select value={f.categoryId} onChange={set("categoryId")}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.title}{c.isActive ? "" : " (hidden)"}</option>)}
              </select>
            </Field>
            <Field label="Price (£) *"><input type="number" min="0" step="0.01" value={f.price} onChange={set("price")} placeholder="0.00" /></Field>
            <Field label="Unit / pack size"><input value={f.unit} onChange={set("unit")} placeholder="e.g. 1 kg, 500 ml, bunch" maxLength={60} /></Field>
            <Field label="Badge text"><input value={f.tag} onChange={set("tag")} placeholder="e.g. BEST SELLER" maxLength={80} /></Field>
            <Field label="Stock"><input type="number" min="0" step="1" value={f.stock} onChange={set("stock")} /></Field>
            <Field label="Rating (0–5)"><input type="number" min="0" max="5" step="0.1" value={f.rating} onChange={set("rating")} /></Field>
            <Field label="Popularity (0–100)" hint="Higher scores appear first when All products is sorted by popularity."><input type="number" min="0" max="100" step="1" value={f.popularity} onChange={set("popularity")} /></Field>
            <div className="ad-field span ad-switch-row">
              <div><b>Visible on the website</b><small>Turn off to hide this product without deleting it.</small></div>
              <Switch checked={!!f.isActive} onChange={(v) => setF((x) => ({ ...x, isActive: v }))} label="Visible" />
            </div>
          </div>
          {err && <div className="ad-alert error">{err}</div>}
        </div>
      </form>
    </Modal>
  );
}

export default function Products() {
  const toast = useToast();
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState(""); const dq = useDebounced(q);
  const [category, setCategory] = useState(""); const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null); // null | {} (new) | product
  const [del, setDel] = useState(null); const [delBusy, setDelBusy] = useState(false);

  useEffect(() => { api("/admin/categories").then((d) => setCats(d.categories)).catch(() => {}); }, []);
  useEffect(() => { setPage(1); }, [dq, category, status]);

  const load = useCallback(() => {
    setLoading(true);
    const p = new URLSearchParams({ page, pageSize: 12 });
    if (dq) p.set("q", dq); if (category) p.set("category", category); if (status) p.set("status", status);
    api(`/admin/products?${p}`).then(setData).catch((e) => toast(e.message, "error")).finally(() => setLoading(false));
  }, [page, dq, category, status, toast]);
  useEffect(load, [load]);

  const toggle = async (p, isActive) => {
    setData((d) => ({ ...d, items: d.items.map((x) => (x.id === p.id ? { ...x, isActive } : x)) }));
    try { await api(`/admin/products/${p.id}`, { method: "PATCH", body: { isActive } }); toast(isActive ? "Product is now visible" : "Product hidden from the website"); }
    catch (e) { toast(e.message, "error"); load(); }
  };
  const remove = async () => {
    setDelBusy(true);
    try { await api(`/admin/products/${del.id}`, { method: "DELETE" }); toast("Product deleted"); setDel(null); load(); }
    catch (e) { toast(e.message, "error"); } finally { setDelBusy(false); }
  };

  return (
    <>
      <div className="ad-page-head">
        <div><h1>Products</h1><p>Add, edit and organise everything you sell.</p></div>
        <button className="ad-btn primary" onClick={() => setForm({})} disabled={!cats.length}><Plus size={17} />Add product</button>
      </div>

      <section className="ad-card">
        <div className="ad-toolbar">
          <div className="ad-search"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" /></div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option><option value="active">Visible</option><option value="hidden">Hidden</option><option value="low">Low stock (≤ 10)</option>
          </select>
        </div>

        {!data ? <Spinner /> : !data.items.length ? (
          <Empty icon={<Package size={28} />} title="No products found" text={dq || category || status ? "Try different filters." : "Add your first product to get started."}
            action={!dq && !category && !status && <button className="ad-btn primary" onClick={() => setForm({})}><Plus size={16} />Add product</button>} />
        ) : (
          <div className={`ad-table-wrap ${loading ? "busy" : ""}`}>
            <table className="ad-table">
              <thead><tr><th>Product</th><th>Category</th><th className="num">Price</th><th className="num">Stock</th><th>Visible</th><th className="actions" /></tr></thead>
              <tbody>
                {data.items.map((p) => (
                  <tr key={p.id}>
                    <td><div className="ad-cell-product"><Thumb image={p.image} art={p.art} /><div><b>{p.name}</b><small>{p.unit}{p.tag ? ` · ${p.tag}` : ""}</small></div></div></td>
                    <td><span className="ad-chip">{p.category}</span></td>
                    <td className="num"><b>{money(p.price)}</b></td>
                    <td className="num"><span className={`ad-stock ${p.stock === 0 ? "out" : p.stock <= 10 ? "low" : ""}`}>{p.stock === 0 ? "Out of stock" : p.stock}</span></td>
                    <td><Switch checked={p.isActive} onChange={(v) => toggle(p, v)} label={`Visible: ${p.name}`} /></td>
                    <td className="actions">
                      <button className="ad-icon-btn" title="Edit" aria-label={`Edit ${p.name}`} onClick={() => setForm(p)}><Pencil size={16} /></button>
                      <button className="ad-icon-btn danger" title="Delete" aria-label={`Delete ${p.name}`} onClick={() => setDel(p)}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
      </section>

      {form && <ProductForm product={form.id ? form : null} categories={cats} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
      {del && <Confirm title="Delete product?" message={`“${del.name}” will be removed from the website. Past orders keep their own copy of the item, so order history is not affected.`} busy={delBusy} onConfirm={remove} onClose={() => setDel(null)} />}
    </>
  );
}
