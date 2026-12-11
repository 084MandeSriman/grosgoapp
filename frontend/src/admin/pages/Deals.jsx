import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Save, Tag, Trash2 } from "lucide-react";
import { api, assetUrl } from "../../api.js";
import { Confirm, Empty, Field, ImageUploader, Modal, Spinner, Switch, useToast } from "../ui.jsx";

const RULE_LABELS = { max_price: "Maximum price", category: "Category", products: "Selected products" };
const BLANK = { title: "", sub: "", copy: "", image: "", icon: "🏷️", isActive: true,
  rule: { type: "products", value: "" } };

function DealForm({ deal, categories, products, onClose, onSaved }) {
  const [form, setForm] = useState(deal || BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const input = (key) => (event) => update(key, event.target.value);
  const { type, value } = form.rule;
  const close = () => { if (!busy) onClose(); };

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(deal ? `/admin/deals/${deal.id}` : "/admin/deals", {
        method: deal ? "PUT" : "POST",
        body: form,
      });
      onSaved();
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return (
    <Modal wide title={deal ? "Edit deal" : "Add deal"} onClose={close}
      footer={<>
        <button type="button" className="ad-btn ghost" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" form="deal-form" className="ad-btn primary" disabled={busy}>
          {busy ? <Loader2 className="ad-spin" size={16} /> : <Save size={16} />}
          {deal ? "Save changes" : "Add deal"}
        </button>
      </>}>
      <form id="deal-form" className="ad-form two-col" onSubmit={save}>
        <div className="ad-form-side">
          <span className="ad-label">Deal image</span>
          <ImageUploader value={form.image} onChange={(image) => update("image", image)} />
        </div>
        <div className="ad-form-main">
          <div className="ad-grid">
            <Field label="Deal name" span><input required autoFocus maxLength={160} value={form.title} onChange={input("title")} /></Field>
            <Field label="Short tagline"><input maxLength={190} value={form.sub} onChange={input("sub")} /></Field>
            <Field label="Icon"><input maxLength={16} value={form.icon} onChange={input("icon")} /></Field>
            <Field label="Description" span><textarea rows={3} maxLength={400} value={form.copy} onChange={input("copy")} /></Field>
            <Field label="Include products by" span>
              <select value={type} onChange={(event) => update("rule", { type: event.target.value, value: "" })}>
                {Object.entries(RULE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </Field>
            {type === "max_price" && (
              <Field label="Maximum price (£)" span>
                <input type="number" required min="0" max="99999999.99" step="0.01" value={value}
                  onChange={(event) => update("rule", { type, value: event.target.value })} />
              </Field>
            )}
            {type === "category" && (
              <Field label="Category" span>
                <select required value={value} onChange={(event) => update("rule", { type, value: event.target.value })}>
                  <option value="">Choose a category</option>
                  {value && !categories.some((category) => category.slug === value) && <option value={value}>Unavailable category</option>}
                  {categories.map((category) => <option key={category.slug} value={category.slug}>{category.title}</option>)}
                </select>
              </Field>
            )}
            {type === "products" && (
              <Field label="Products" hint="Hold Ctrl (Windows) or Command (Mac) to select multiple products." span>
                <select multiple size={6} required value={value ? value.split(",") : []}
                  onChange={(event) => update("rule", { type, value: Array.from(event.target.selectedOptions, (option) => option.value).join(",") })}>
                  {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                  {value.split(",").filter((id) => id && !products.some((product) => String(product.id) === id))
                    .map((id) => <option key={id} value={id}>Unavailable product #{id}</option>)}
                </select>
              </Field>
            )}
            <div className="ad-field span ad-switch-row">
              <b>Visible on the website</b>
              <Switch checked={form.isActive} onChange={(visible) => update("isActive", visible)} label="Visible on the website" />
            </div>
          </div>
          {error && <div className="ad-alert error" role="alert">{error}</div>}
        </div>
      </form>
    </Modal>
  );
}

export default function Deals() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await api("/admin/deals"));
    } catch (error) {
      setError(error.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function remove() {
    setBusy(true);
    try {
      await api(`/admin/deals/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      toast("Deal deleted");
      await load();
    } catch (error) {
      toast(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="ad-page-head">
        <div><h1>Deals</h1><p>Manage the offers customers see on the storefront.</p></div>
        <button className="ad-btn primary" disabled={!data} onClick={() => setEditing({})}><Plus size={17} />Add deal</button>
      </div>

      {error && <div className="ad-alert error" role="alert">{error} <button className="ad-btn ghost" onClick={load}>Retry</button></div>}
      {!data && !error && <Spinner />}
      {data?.deals.length === 0 && <section className="ad-card"><Empty icon={<Tag size={28} />} title="No deals yet" text="Add a deal to start featuring products." /></section>}
      {data?.deals.length > 0 && (
        <div className="ad-cat-grid">
          {data.deals.map((deal) => (
            <article key={deal.id} className={`ad-cat ${deal.isActive ? "" : "off"}`}>
              <div className="ad-cat-media">
                {deal.image && <img src={assetUrl(deal.image)} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
                {!deal.isActive && <span className="ad-badge gray ad-cat-flag">Hidden</span>}
              </div>
              <span className="ad-cat-icon">{deal.icon}</span>
              <div className="ad-cat-body">
                <h3>{deal.title}</h3>
                <p>{deal.sub}</p>
                <div className="ad-cat-foot">
                  <span className="ad-chip">{RULE_LABELS[deal.rule.type]}</span>
                  <div>
                    <button className="ad-icon-btn" aria-label={`Edit ${deal.title}`} onClick={() => setEditing(deal)}><Pencil size={16} /></button>
                    <button className="ad-icon-btn danger" aria-label={`Delete ${deal.title}`} onClick={() => setDeleting(deal)}><Trash2 size={16} /></button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && <DealForm deal={editing.id ? editing : null} categories={data.categories} products={data.products}
        onClose={() => setEditing(null)} onSaved={() => {
          toast(editing.id ? "Deal updated" : "Deal added");
          setEditing(null);
          load();
        }} />}
      {deleting && <Confirm title="Delete deal?" message={`“${deleting.title}” will be removed from the storefront.`}
        busy={busy} onConfirm={remove} onClose={() => { if (!busy) setDeleting(null); }} />}
    </>
  );
}
