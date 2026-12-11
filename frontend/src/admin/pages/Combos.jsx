import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Save, ShoppingBag, Trash2 } from "lucide-react";
import { api, assetUrl } from "../../api.js";
import { Confirm, Empty, Field, ImageUploader, Modal, Spinner, Switch, useToast } from "../ui.jsx";

const BLANK = { name: "", short: "", copy: "", image: "", icon: "🛍️", isActive: true, items: [] };

function ComboForm({ combo, products, onClose, onSaved }) {
  const [form, setForm] = useState(combo || BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const input = (key) => (event) => update(key, event.target.value);
  const available = products.filter((product) => !form.items.some((item) => item.productId === product.id));

  async function save(event) {
    event.preventDefault();
    if (!form.items.length) {
      setError("Add at least one product.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(combo ? `/admin/combos/${combo.id}` : "/admin/combos", {
        method: combo ? "PUT" : "POST",
        body: { ...form, items: form.items.map((item) => ({ ...item, quantity: Number(item.quantity) })) },
      });
      onSaved();
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return (
    <Modal wide title={combo ? "Edit combo" : "Add combo"} onClose={() => { if (!busy) onClose(); }}
      footer={<>
        <button type="button" className="ad-btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" form="combo-form" className="ad-btn primary" disabled={busy}>
          {busy ? <Loader2 className="ad-spin" size={16} /> : <Save size={16} />}
          {combo ? "Save changes" : "Add combo"}
        </button>
      </>}>
      <form id="combo-form" className="ad-form two-col" onSubmit={save}>
        <div className="ad-form-side">
          <span className="ad-label">Combo image</span>
          <ImageUploader value={form.image} onChange={(image) => update("image", image)} />
        </div>
        <div className="ad-form-main">
          <div className="ad-grid">
            <Field label="Combo name" span><input autoFocus required maxLength={160} value={form.name} onChange={input("name")} /></Field>
            <Field label="Short tagline"><input maxLength={190} value={form.short} onChange={input("short")} /></Field>
            <Field label="Icon"><input maxLength={16} value={form.icon} onChange={input("icon")} /></Field>
            <Field label="Description" span><textarea rows={3} maxLength={400} value={form.copy} onChange={input("copy")} /></Field>
            <Field label="Add product" span>
              <select value="" disabled={busy || !available.length} onChange={(event) => {
                if (event.target.value) update("items", [...form.items, { productId: event.target.value, quantity: 1 }]);
              }}>
                <option value="">Choose a product</option>
                {available.map((product) => <option key={product.id} value={product.id}>{product.name}{!product.isActive && " (hidden)"}</option>)}
              </select>
            </Field>
            {form.items.map((item) => {
              const product = products.find((product) => product.id === item.productId);
              const name = product?.name || `Product #${item.productId}`;
              return (
                <div key={item.productId} className="ad-field span ad-switch-row">
                  <div><b>{name}</b>{product && !product.isActive && <small>Hidden on the storefront</small>}</div>
                  <div className="ad-combo-item-controls">
                    <input type="number" min={1} max={99} step={1} required value={item.quantity}
                      aria-label={`Quantity for ${name}`} onChange={(event) => update("items", form.items.map((row) =>
                        row.productId === item.productId ? { ...row, quantity: event.target.value } : row))} />
                    <button type="button" className="ad-icon-btn danger" aria-label={`Remove ${name}`}
                      onClick={() => update("items", form.items.filter((row) => row.productId !== item.productId))}><Trash2 size={16} /></button>
                  </div>
                </div>
              );
            })}
            <div className="ad-field span ad-switch-row">
              <b>Visible on the website</b>
              <Switch checked={form.isActive} label="Visible on the website" onChange={(value) => update("isActive", value)} />
            </div>
          </div>
          {error && <div className="ad-alert error" role="alert">{error}</div>}
        </div>
      </form>
    </Modal>
  );
}

export default function Combos() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError("");
    try { setData(await api("/admin/combos")); }
    catch (error) { setError(error.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function remove() {
    setBusy(true);
    try {
      await api(`/admin/combos/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      toast("Combo deleted");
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
        <div><h1>Combos</h1><p>Manage the bundles customers see on the storefront.</p></div>
        <button className="ad-btn primary" disabled={!data} onClick={() => setEditing({})}><Plus size={17} />Add combo</button>
      </div>
      {error && <div className="ad-alert error" role="alert">{error} <button className="ad-btn ghost" onClick={load}>Retry</button></div>}
      {!data && !error && <Spinner />}
      {data?.combos.length === 0 && <section className="ad-card"><Empty icon={<ShoppingBag size={28} />} title="No combos yet" text="Add a combo to sell products together." /></section>}
      {!!data?.combos.length && (
        <div className="ad-cat-grid">
          {data.combos.map((combo) => {
            const count = combo.items.reduce((total, item) => total + item.quantity, 0);
            return (
              <article key={combo.id} className={`ad-cat ${combo.isActive ? "" : "off"}`}>
                <div className="ad-cat-media">
                  {combo.image && <img src={assetUrl(combo.image)} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
                  {!combo.isActive && <span className="ad-badge gray ad-cat-flag">Hidden</span>}
                </div>
                <span className="ad-cat-icon">{combo.icon}</span>
                <div className="ad-cat-body">
                  <h3>{combo.name}</h3><p>{combo.short}</p>
                  <div className="ad-cat-foot">
                    <span className="ad-chip">{count} {count === 1 ? "item" : "items"}</span>
                    <div>
                      <button className="ad-icon-btn" aria-label={`Edit ${combo.name}`} onClick={() => setEditing(combo)}><Pencil size={16} /></button>
                      <button className="ad-icon-btn danger" aria-label={`Delete ${combo.name}`} onClick={() => setDeleting(combo)}><Trash2 size={16} /></button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {editing && <ComboForm combo={editing.id ? editing : null} products={data.products} onClose={() => setEditing(null)} onSaved={() => {
        toast(editing.id ? "Combo updated" : "Combo added");
        setEditing(null);
        load();
      }} />}
      {deleting && <Confirm title="Delete combo?" message={`“${deleting.name}” will be removed from the storefront.`}
        busy={busy} onConfirm={remove} onClose={() => { if (!busy) setDeleting(null); }} />}
    </>
  );
}
