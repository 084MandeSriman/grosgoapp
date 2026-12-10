import { useCallback, useEffect, useState } from "react";
import { Layers, Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { api, assetUrl } from "../../api.js";
import { Confirm, Empty, Field, ImageUploader, Modal, Spinner, Switch, Thumb, useToast } from "../ui.jsx";

const BLANK = { title: "", icon: "🛒", sub: "", blurb: "", image: "", foodsText: "", tintFrom: "#fbefcf", tintTo: "#f8a87d", isActive: true };
const QUICK = ["🌾", "🥬", "🌶️", "🫒", "🥜", "🥣", "🍅", "🥭", "☕", "🍪", "🥛", "🍯", "🧈", "🫘", "🍞", "🧃"];
const SWATCHES = [["#fbefcf", "#f8a87d"], ["#f9ecc8", "#a4c798"], ["#fbedc8", "#f79967"], ["#fcf2d7", "#f9b794"], ["#f9edcc", "#9ec491"], ["#fbf0d1", "#f79e6f"]];

function CategoryForm({ category, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(category ? { ...BLANK, ...category, tintFrom: category.tint[0], tintTo: category.tint[1], foodsText: (category.foods || []).join(" ") } : BLANK);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault(); setErr("");
    if (!f.title.trim()) return setErr("Please enter a category name.");
    setBusy(true);
    try {
      const foods = f.foodsText.split(/\s+/).filter(Boolean).slice(0, 4);
      const body = { title: f.title, icon: f.icon, sub: f.sub, blurb: f.blurb, image: f.image, foods, tintFrom: f.tintFrom, tintTo: f.tintTo, isActive: f.isActive };
      const d = category ? await api(`/admin/categories/${category.id}`, { method: "PUT", body }) : await api("/admin/categories", { method: "POST", body });
      toast(category ? "Category updated" : "Category added");
      onSaved(d.category);
    } catch (x) { setErr(x.message); setBusy(false); }
  };

  return (
    <Modal wide title={category ? "Edit category" : "Add category"} subtitle="Categories become aisles on the storefront." onClose={onClose}
      footer={<><button type="button" className="ad-btn ghost" onClick={onClose}>Cancel</button>
        <button type="submit" form="category-form" className="ad-btn primary" disabled={busy}>{busy ? <Loader2 className="ad-spin" size={16} /> : <Save size={16} />}{category ? "Save changes" : "Add category"}</button></>}>
      <form id="category-form" onSubmit={save} className="ad-form two-col">
        <div className="ad-form-side">
          <span className="ad-label">Category image</span>
          <ImageUploader value={f.image} onChange={(image) => setF((x) => ({ ...x, image }))} hint="Wide photos (4:3) look best on the category tiles." />
        </div>
        <div className="ad-form-main">
          <div className="ad-grid">
            <Field label="Category name *" span><input value={f.title} onChange={set("title")} placeholder="e.g. Tea & Coffee" maxLength={120} autoFocus /></Field>
            <Field label="Icon (emoji)">
              <input value={f.icon} onChange={set("icon")} maxLength={8} className="ad-emoji-input" />
            </Field>
            <Field label="Short tagline"><input value={f.sub} onChange={set("sub")} placeholder="e.g. Warm sips" maxLength={190} /></Field>
            <div className="ad-field span"><span className="ad-label">Quick pick</span>
              <div className="ad-emoji-row">{QUICK.map((e) => <button type="button" key={e} className={f.icon === e ? "on" : ""} onClick={() => setF((x) => ({ ...x, icon: e }))}>{e}</button>)}</div>
            </div>
            <Field label="Description" span><textarea rows={2} value={f.blurb} onChange={set("blurb")} placeholder="One sentence shown on the category page." maxLength={400} /></Field>
            <Field label="Floating emojis" hint="Up to 4, separated by spaces." span><input value={f.foodsText} onChange={set("foodsText")} placeholder="☕ 🍵 🥛 ✨" /></Field>
            <div className="ad-field span"><span className="ad-label">Tile colours</span>
              <div className="ad-tints">
                {SWATCHES.map((s, i) => <button type="button" key={i} title="Use this colour pair" className={f.tintFrom === s[0] && f.tintTo === s[1] ? "on" : ""} style={{ background: `linear-gradient(135deg,${s[0]},${s[1]})` }} onClick={() => setF((x) => ({ ...x, tintFrom: s[0], tintTo: s[1] }))} />)}
                <input type="color" value={f.tintFrom} onChange={set("tintFrom")} aria-label="Start colour" /><input type="color" value={f.tintTo} onChange={set("tintTo")} aria-label="End colour" />
              </div>
            </div>
            <div className="ad-field span ad-switch-row">
              <div><b>Visible on the website</b><small>Hidden categories (and their products) are not shown to customers.</small></div>
              <Switch checked={!!f.isActive} onChange={(v) => setF((x) => ({ ...x, isActive: v }))} label="Visible" />
            </div>
          </div>
          {err && <div className="ad-alert error">{err}</div>}
        </div>
      </form>
    </Modal>
  );
}

export default function Categories() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(null);
  const [del, setDel] = useState(null); const [busy, setBusy] = useState(false);

  const load = useCallback(() => api("/admin/categories").then((d) => setItems(d.categories)).catch((e) => toast(e.message, "error")), [toast]);
  useEffect(() => { load(); }, [load]);

  const remove = async () => {
    setBusy(true);
    try { await api(`/admin/categories/${del.id}`, { method: "DELETE" }); toast("Category deleted"); setDel(null); load(); }
    catch (e) { toast(e.message, "error"); setDel(null); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="ad-page-head">
        <div><h1>Categories</h1><p>The aisles customers browse. {items ? `${items.length} in total.` : ""}</p></div>
        <button className="ad-btn primary" onClick={() => setForm({})}><Plus size={17} />Add category</button>
      </div>

      {!items ? <Spinner /> : !items.length ? (
        <section className="ad-card"><Empty icon={<Layers size={28} />} title="No categories yet" text="Create your first category, then add products to it." action={<button className="ad-btn primary" onClick={() => setForm({})}><Plus size={16} />Add category</button>} /></section>
      ) : (
        <div className="ad-cat-grid">
          {items.map((c) => (
            <article key={c.id} className={`ad-cat ${c.isActive ? "" : "off"}`}>
              <div className="ad-cat-media" style={{ background: `linear-gradient(135deg,${c.tint[0]},${c.tint[1]})` }}>
                {c.image ? <img src={assetUrl(c.image)} alt="" onError={(e) => (e.currentTarget.style.display = "none")} /> : null}
                {!c.isActive && <span className="ad-badge gray ad-cat-flag">Hidden</span>}
              </div>
              <span className="ad-cat-icon">{c.icon}</span>
              <div className="ad-cat-body">
                <h3>{c.title}</h3>
                <p>{c.sub || "—"}</p>
                <div className="ad-cat-foot">
                  <span className="ad-chip">{c.productCount} {c.productCount === 1 ? "product" : "products"}</span>
                  <div>
                    <button className="ad-icon-btn" aria-label={`Edit ${c.title}`} onClick={() => setForm(c)}><Pencil size={16} /></button>
                    <button className="ad-icon-btn danger" aria-label={`Delete ${c.title}`} onClick={() => setDel(c)}><Trash2 size={16} /></button>
                  </div>
                </div>
              </div>
            </article>
          ))}
          <button className="ad-cat add" onClick={() => setForm({})}><span><Plus size={26} /></span><b>Add category</b></button>
        </div>
      )}

      {form && <CategoryForm category={form.id ? form : null} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
      {del && <Confirm title="Delete category?" message={del.productCount ? `“${del.title}” still has ${del.productCount} product(s). Move or delete them first, or switch the category to Hidden instead.` : `“${del.title}” will be permanently deleted.`} confirmLabel={del.productCount ? "Try anyway" : "Delete"} busy={busy} onConfirm={remove} onClose={() => setDel(null)} />}
    </>
  );
}
