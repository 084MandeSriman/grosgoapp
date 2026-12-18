import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ClipboardList, Eye, FolderTree, Loader2, Minus, Package, Pencil, Plus, Save, Tag, Truck } from "lucide-react";
import { adminApi, api, assetUrl } from "../../api.js";
import { Field, ImageUploader, Switch, useToast } from "../ui.jsx";
import "./product-form.css";

const BLANK = { name: "", categoryId: "", price: "", unit: "", tag: "", image: "", rating: 4.5, popularity: 50, isActive: true };
const DEFAULT_DETAILS = { weightUnit: "kg", dimensionUnit: "cm", requiresShipping: true, chargeTax: false };
const LOCATIONS = [["sutton", "GrosGo Sutton"], ["shop", "Shop location"]];
const STOCK_LIMIT = 2147483647;

function Section({ title, icon: Icon, children, className = "" }) {
  return <section className={["ad-card product-editor-section", className].filter(Boolean).join(" ")}>
    <h2><span className="product-editor-section-icon"><Icon size={17} aria-hidden="true" /></span>{title}</h2>
    {children}
  </section>;
}

export default function ProductForm({ product, categories, onClose, onSaved, readOnly = false, onEdit }) {
  const toast = useToast();
  const heading = useRef(null);
  const sidebar = useRef(null);
  const [form, setForm] = useState(() => ({
    ...BLANK, ...product, details: { ...DEFAULT_DETAILS, ...product?.details },
  }));
  const startingInventory = product?.inventory ?? { sutton: product?.stock ?? 0, shop: 0 };
  const [inventory, setInventory] = useState(startingInventory);
  const [locationNames, setLocationNames] = useState({});
  useEffect(() => {
    let active = true;
    adminApi("/admin/settings/locations").then(({ locations }) => {
      if (active) setLocationNames(locations);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const { details } = form;
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateDetail = (key, value) => setForm((current) => ({ ...current, details: { ...current.details, [key]: value } }));
  const field = (key) => ({ value: form[key], onChange: (event) => update(key, event.target.value) });
  const detail = (key) => ({ value: details[key] ?? "", onChange: (event) => updateDetail(key, event.target.value) });
  const amount = (key, step = "0.01") => ({ ...detail(key), type: "number", min: 0, max: 100000, step, placeholder: "0.00" });

  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    const panel = sidebar.current;
    const observer = new ResizeObserver(() => {
      panel.style.setProperty("--product-sidebar-height", panel.scrollHeight + "px");
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  async function save(event) {
    event.preventDefault();
    if (readOnly || busy || uploading) return;
    setError("");
    setBusy(true);
    try {
      const { stock: _stock, inventory: _inventory, ...fields } = form;
      const body = { ...fields, price: Number(form.price) };
      if (!product || LOCATIONS.some(([key]) => Number(inventory[key]) !== startingInventory[key])) {
        body.inventory = Object.fromEntries(LOCATIONS.map(([key]) => [key, Number(inventory[key])]));
        if (product) body.previousInventory = startingInventory;
      }
      const result = await api(product ? `/admin/products/${product.id}` : "/admin/products", {
        method: product ? "PUT" : "POST", body,
      });
      toast(product ? "Product updated" : "Product added");
      onSaved(result.product);
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return <form className="product-editor ad-form" onSubmit={save}>
    <header className="ad-page-head product-editor-head">
      <div>
        <button type="button" className="product-editor-back" disabled={busy} onClick={onClose}><ArrowLeft size={16} aria-hidden="true" />Products</button>
        <div className="product-editor-title">
          <span aria-hidden="true"><Package size={22} /></span>
          <h1 ref={heading} tabIndex={-1}>{readOnly ? product.name : product ? "Edit product" : "Add product"}</h1>
        </div>
      </div>
      {readOnly && <button type="button" className="ad-btn primary" onClick={onEdit}><Pencil size={16} />Edit product</button>}
    </header>
    {error && <div className="ad-alert error" role="alert">{error}</div>}
    <fieldset className="product-editor-layout product-editor-fields" disabled={readOnly}>
      <div className="product-editor-main">
        <Section title="Product details" icon={ClipboardList} className="product-editor-overview">
          <div className="product-editor-media">
            <h3>Product image</h3>
            {readOnly ? <div className="product-view-image">
              {form.image ? <img src={assetUrl(form.image)} alt={form.name} /> : <span>No product image</span>}
            </div> : <ImageUploader value={form.image} onChange={(image) => update("image", image)}
              onBusyChange={setUploading} compact />}
          </div>
          <div className="product-editor-overview-fields">
          <Field label="Product title" span><input required maxLength={160} placeholder="e.g. Premium Basmati Rice" {...field("name")} /></Field>
          <Field label="Description" span><textarea rows={4} maxLength={5000} {...detail("description")} /></Field>
          <Field label="Product options" hint="Record pack sizes or other options. Use a separate product for each sellable SKU." span>
            <textarea rows={2} maxLength={1000} placeholder="e.g. Pack size: 500 g, 1 kg" {...detail("options")} />
          </Field>
          </div>
        </Section>
        <Section title="Price" icon={Tag}>
          <Field label="Price (£)"><input required type="number" min={0} max={100000} step="0.01" {...field("price")} /></Field>
          <Field label="Compare-at price (£)"><input {...amount("compareAtPrice")} /></Field>
          <Field label="Cost per item (£)"><input {...amount("costPerItem")} /></Field>
          <Field label="Unit price (£)"><input {...amount("unitPrice")} /></Field>
          <Field label="Unit price basis"><input maxLength={60} placeholder="e.g. per kg" {...detail("unitPriceLabel")} /></Field>
          <Field label="Unit / pack size"><input maxLength={60} placeholder="e.g. 500 g" {...field("unit")} /></Field>
          <div className="ad-field span ad-switch-row">
            <div><b>Taxable product</b><small>For product records. Checkout uses the listed price.</small></div>
            <Switch checked={details.chargeTax} label="Taxable product" onChange={(value) => updateDetail("chargeTax", value)} />
          </div>
        </Section>
        <Section title="Inventory" icon={Package}>
          <table className="product-inventory-table">
            <thead><tr><th scope="col">Location</th><th scope="col">Quantity</th></tr></thead>
            <tbody>
              {LOCATIONS.map(([key, defaultName]) => {
                const name = locationNames[key] ?? defaultName;
                const quantity = Number(inventory[key]);
                const otherQuantity = Number(inventory[key === "sutton" ? "shop" : "sutton"]);
                const max = Math.max(0, STOCK_LIMIT - otherQuantity);
                const setQuantity = (value) => setInventory((current) => ({ ...current, [key]: value }));
                return <tr key={key}>
                  <th scope="row">{name}</th>
                  <td><div className="product-inventory-quantity">
                    <input type="number" required min={0} max={max} step="1" value={inventory[key]}
                      aria-label={`Quantity at ${name}`} onChange={(event) => setQuantity(event.target.value)} />
                    <button type="button" disabled={quantity <= 0} aria-label={`Decrease quantity at ${name}`}
                      onClick={() => setQuantity(Math.max(0, quantity - 1))}><Minus size={15} /></button>
                    <button type="button" disabled={quantity >= max} aria-label={`Increase quantity at ${name}`}
                      onClick={() => setQuantity(Math.min(max, quantity + 1))}><Plus size={15} /></button>
                  </div></td>
                </tr>;
              })}
            </tbody>
            <tfoot><tr><th scope="row">Total available</th><td>{LOCATIONS.reduce((sum, [key]) => sum + Number(inventory[key]), 0)}</td></tr></tfoot>
          </table>
          <Field label="SKU"><input maxLength={80} {...detail("sku")} /></Field>
          <Field label="Barcode"><input maxLength={80} {...detail("barcode")} /></Field>
        </Section>
        <Section title="Shipping" icon={Truck}>
          <div className="ad-field span ad-switch-row">
            <div><b>Physical product</b><small>Shipping specifications for your fulfilment records.</small></div>
            <Switch checked={details.requiresShipping} label="Physical product" onChange={(value) => updateDetail("requiresShipping", value)} />
          </div>
          {details.requiresShipping && <>
            <Field label="Product weight"><input {...amount("weight", "any")} /></Field>
            <Field label="Weight unit"><select {...detail("weightUnit")}>{["g", "kg", "oz", "lb"].map((unit) => <option key={unit}>{unit}</option>)}</select></Field>
            <Field label="Packed length"><input {...amount("length", "any")} /></Field>
            <Field label="Packed width"><input {...amount("width", "any")} /></Field>
            <Field label="Packed height"><input {...amount("height", "any")} /></Field>
            <Field label="Dimension unit"><select {...detail("dimensionUnit")}><option>cm</option><option>in</option></select></Field>
            <Field label="Package name" span><input maxLength={120} {...detail("packageName")} /></Field>
            <Field label="Country of origin"><input maxLength={100} {...detail("origin")} /></Field>
            <Field label="HS code"><input maxLength={20} {...detail("hsCode")} /></Field>
          </>}
        </Section>
        <Section title="Product metafields" icon={ClipboardList}>
          <Field label="Additional details" span><textarea rows={3} maxLength={3000} placeholder="e.g. Storage: Keep in a cool, dry place" {...detail("metafields")} /></Field>
          <Field label="Customer disclosures" span><textarea rows={3} maxLength={2000} placeholder="e.g. Allergen information" {...detail("disclosures")} /></Field>
        </Section>
      </div>
      <aside ref={sidebar} className="product-editor-sidebar" aria-label="Product settings">
        <Section title="Visibility" icon={Eye}>
          <div className="ad-field span ad-switch-row">
            <div><b>{form.isActive ? "Active" : "Hidden"}</b><small>Online storefront</small></div>
            <Switch checked={form.isActive} label="Visible on the website" onChange={(value) => update("isActive", value)} />
          </div>
        </Section>
        <Section title="Organisation" icon={FolderTree}>
          <Field label="Collections" span>
            <select required {...field("categoryId")}>
              <option value="">Choose a collection</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.title}{category.isActive ? "" : " (hidden)"}</option>)}
            </select>
          </Field>
          <Field label="Type" span><input maxLength={120} {...detail("productType")} /></Field>
          <Field label="Vendor" span><input maxLength={160} {...detail("vendor")} /></Field>
          <Field label="Tags" span><input maxLength={500} placeholder="Separate tags with commas" {...detail("tags")} /></Field>
        </Section>
        {!readOnly && <div className="product-editor-submit">
          <button className="ad-btn primary" type="submit" disabled={busy || uploading || !categories.length}>
            {busy ? <Loader2 className="ad-spin" size={16} /> : <Save size={16} />}
            {product ? "Save changes" : "Add product"}
          </button>
        </div>}
      </aside>
    </fieldset>
  </form>;
}
