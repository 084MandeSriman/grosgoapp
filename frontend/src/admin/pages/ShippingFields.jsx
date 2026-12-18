import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { adminApi, assetUrl } from "../../api.js";

export const recordId = () => crypto.randomUUID();
export const replaceRecord = (list, record) => list.some(({ id }) => id === record.id)
  ? list.map((entry) => entry.id === record.id ? record : entry) : [...list, record];
export const toggleValue = (list, value) => list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
export const gbp = (value) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(value);

export function Field({ label, children, ...props }) {
  return <label className="ad-field"><span className="ad-label">{label}</span>{children || <input {...props} />}</label>;
}
export function Check({ children, checked, onChange, partial = false, disabled }) {
  const input = useRef(null);
  useEffect(() => { input.current.indeterminate = partial; }, [partial]);
  return <label className="shipping-check"><input ref={input} type="checkbox" checked={checked}
    disabled={disabled} onChange={(event) => onChange(event.target.checked)} />{children}</label>;
}
export function TextField({ draft, setDraft, name, label, ...props }) {
  return <Field label={label} {...props} value={draft[name] ?? ""} onChange={(event) => setDraft({ ...draft, [name]: event.target.value })} />;
}
export function TextArea({ draft, setDraft, name, label, ...props }) {
  return <Field label={label}><textarea {...props} value={draft[name] ?? ""} onChange={(event) => setDraft({ ...draft, [name]: event.target.value })} /></Field>;
}
export function NumberField({ draft, setDraft, name, label, required = true, min = 0, max = 100000, step = "0.01" }) {
  return <TextField draft={draft} setDraft={setDraft} name={name} label={label} type="number" min={min} max={max} step={step} required={required} />;
}
export function SelectField({ draft, setDraft, name, label, options }) {
  return <Field label={label}><select value={draft[name]} onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}>
    {options.map((entry) => {
      const [value, title] = Array.isArray(entry) ? entry : [entry, entry];
      return <option key={value} value={value}>{title}</option>;
    })}
  </select></Field>;
}
export function ShippingDialog({ title, onClose, children, variant = "" }) {
  const ref = useRef(null);
  const heading = useId();
  useEffect(() => {
    const element = ref.current;
    const previous = document.activeElement;
    element.showModal();
    return () => { element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog className={`shipping-dialog ad-card ${variant}`} ref={ref} aria-labelledby={heading} onKeyDownCapture={(event) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); }
  }}
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header><h3 id={heading}>{title}</h3><button type="button" className="ad-icon-btn" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></header>
    {children}
  </dialog>;
}

export function EditDialog({ title, value, onClose, onDone, validate, children, variant }) {
  const [draft, setDraft] = useState(() => structuredClone(value));
  const [error, setError] = useState("");
  return <ShippingDialog title={title} onClose={onClose} variant={variant}>
    <form className="shipping-stack" onSubmit={(event) => {
      event.preventDefault();
      try { validate?.(draft); onDone(draft); } catch (failure) { setError(failure.message); }
    }}>
      {children(draft, setDraft)}
      {error && <p role="alert">{error}</p>}
      <div className="ad-settings-actions"><button type="button" className="ad-btn" onClick={onClose}>Cancel</button><button className="ad-btn primary">Done</button></div>
    </form>
  </ShippingDialog>;
}

export function ProductPicker({ selected, profiles, profileId, onClose, onDone, catalog = false, collections = [] }) {
  const [ids, setIds] = useState(selected);
  const [search, setSearch] = useState("");
  const table = catalog || Boolean(profileId);
  const [searchBy, setSearchBy] = useState("all");
  const [filters, setFilters] = useState({});
  const filterOptions = { category: "Categories", status: "Status", type: "Types", tag: "Tags", vendor: "Vendors" };
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    setData(null);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: search, page, by: searchBy, ...filters });
      if (table) {
        params.set("catalog", "1");
        params.set("all", "1");
      }
      adminApi("/admin/settings/shipping/products?" + params)
        .then((result) => { if (active) setData(result); })
        .catch((error) => { if (active) setError(error.message); });
    }, 160);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search, page, attempt, table, searchBy, filters]);
  const moves = profiles?.flatMap((profile) => profile.id !== profileId ? profile.items.filter((id) => ids.includes(id)).map(() => profile.name) : []) ?? [];
  const visibleIds = data?.products.map(({ id }) => id) ?? [];
  const selectedIds = new Set(ids);
  const allVisible = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const profileByProduct = new Map(profiles?.flatMap((profile) => profile.items.map((id) => [id, profile.name])));
  const generalName = profiles?.find(({ id }) => id === "general")?.name ?? "General";
  function changeFilter(key, value) {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPage(1);
  }
  return <ShippingDialog title={table ? "Manage products" : "Select products and variants"} onClose={onClose} variant={table ? "shipping-catalog-dialog" : ""}>
    <div className={table ? "shipping-catalog-body" : "shipping-stack"}>
      <div className={table ? "shipping-grid shipping-catalog-tools" : undefined}><Field label="Search by product, variant title or SKU" placeholder="Search products" type="search" autoFocus={table} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
      {table && <SelectField draft={{ searchBy }} setDraft={({ searchBy: value }) => { setSearchBy(value); setPage(1); }}
        name="searchBy" label="Search by" options={[["all", "All"], ["name", "Product name"], ["sku", "SKU"]]} />}
      </div>
      {table && <><details className="shipping-catalog-filter-menu"><summary>Add filter +</summary>
        <div>{Object.entries(filterOptions).map(([key, label]) => <button type="button" key={key}
          onClick={(event) => { changeFilter(key, filters[key] ?? ""); event.currentTarget.closest("details").open = false; }}>{label}</button>)}</div>
      </details>
      {Object.entries(filters).map(([key, value]) => <div className="shipping-catalog-filter" key={key}>
        {key === "category" || key === "status" ? <Field label={filterOptions[key]}><select value={value} onChange={(event) => changeFilter(key, event.target.value)}>
          <option value="">All</option>
          {key === "status" ? <><option value="active">Active</option><option value="inactive">Inactive</option></>
            : collections.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select></Field>
          : <Field label={filterOptions[key]} type="search" value={value} onChange={(event) => changeFilter(key, event.target.value)} />}
        <button type="button" className="ad-btn" aria-label={"Remove " + filterOptions[key] + " filter"} onClick={() => {
          const next = { ...filters }; delete next[key]; setFilters(next); setPage(1);
        }}>Remove</button>
      </div>)}</>}
      {table && data && !error && <div className="shipping-catalog-list"><table>
        <thead><tr><th scope="col"><Check checked={allVisible} partial={!allVisible && visibleIds.some((id) => selectedIds.has(id))} disabled={!visibleIds.length}
          onChange={(checked) => setIds((previous) => {
            if (checked) return [...new Set([...previous, ...visibleIds])];
            const visible = new Set(visibleIds);
            return previous.filter((id) => !visible.has(id));
          })}><span className="shipping-sr">Select all matching products</span></Check></th><th scope="col">Product</th><th scope="col">Shipping profile</th></tr></thead>
        <tbody>{data.products.map((product) => <tr key={product.id}><td><Check checked={selectedIds.has(product.id)} onChange={() => setIds((previous) => toggleValue(previous, product.id))}><span className="shipping-sr">Select {product.name}</span></Check></td><td><div className="shipping-catalog-product">
            {product.image ? <img src={assetUrl(product.image)} alt="" loading="lazy" /> : <span className="shipping-catalog-placeholder" />}
            <span><strong>{product.name}</strong>{product.sku && <small>{product.sku}</small>}{product.active === false && <small>Inactive</small>}</span>
          </div></td><td>{profileByProduct.get(product.id) ?? generalName}</td></tr>)}{!data.products.length && <tr><td colSpan={3}>No products found.</td></tr>}</tbody>
      </table></div>}
      {error ? <p role="alert">{error} <button type="button" className="ad-btn" onClick={() => setAttempt((count) => count + 1)}>Retry</button></p>
        : !data ? <p role="status">Loading products…</p> : table ? null : data.products.length ? data.products.map((product) => <div className="shipping-product" key={product.id}>
          <details>
            <summary>{product.image && <img src={assetUrl(product.image)} alt="" />}<b>{product.name}</b><ChevronDown size={15} /></summary>
            <Check checked={selectedIds.has(product.id)} onChange={() => setIds(toggleValue(ids, product.id))}>Default variant · {product.sku || "No SKU"}</Check>
          </details>
          <Check checked={selectedIds.has(product.id)} onChange={() => setIds(toggleValue(ids, product.id))}><span className="shipping-sr">Select {product.name}</span></Check>
        </div>) : <p>No products found.</p>}
      {!table && <div className="ad-settings-actions"><button className="ad-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page}</span><button className="ad-btn" disabled={!data || page * 20 >= data.total} onClick={() => setPage(page + 1)}>Next</button></div>}

      {!table && <p>{ids.length} products selected · {ids.length} default variants</p>}
      {!table && ids.length > 0 && <details><summary>Review selected IDs</summary><div className="ad-settings-actions">{ids.map((id) => <button key={id} type="button" className="ad-btn" onClick={() => setIds(ids.filter((entry) => entry !== id))}>Remove #{id}</button>)}</div></details>}
      {moves.length > 0 && <p role="status">{moves.length} variants will move from {Array.from(new Set(moves)).join(", ")} when you save.</p>}
      <div className={table ? "shipping-catalog-footer" : "ad-settings-actions"}>
        {table && <small>{ids.length} products selected</small>}
        <button className="ad-btn" onClick={onClose}>Cancel</button><button className="ad-btn primary" disabled={catalog && !ids.length} onClick={() => onDone(ids)}>Done</button></div>
    </div>
  </ShippingDialog>;
}

export function TimeFields({ value, onChange, optional = true }) {
  const presets = [["none", optional ? "No estimate" : "Choose"], ["0:0", "Same business day"], ["1:1", "Next business day"], ["1:3", "1–3 business days"], ["3:5", "3–5 business days"], ["custom", "Custom"]];
  const [preset, setPreset] = useState(value ? (`${value.min}:${value.max}`) : "none");
  const current = presets.some(([key]) => key === preset) ? preset : "custom";
  return <>
    <Field label="Business-day timing"><select value={current} onChange={(event) => {
      const key = event.target.value;
      setPreset(key);
      if (key === "none") onChange(null);
      else if (key === "custom") onChange({ min: 0, max: "" });
      else { const [min, max] = key.split(":").map(Number); onChange({ min, max }); }
    }}>{presets.map(([key, title]) => <option key={key} value={key}>{title}</option>)}</select></Field>
    {current === "custom" && value && <div className="shipping-grid">
      <NumberField draft={value} setDraft={onChange} name="min" label="Minimum business days" step="1" max={365} />
      <NumberField draft={value} setDraft={onChange} name="max" label="Maximum business days (optional)" step="1" max={365} min={Number(value.min)} required={false} />
    </div>}
  </>;
}

export function ShippingNameField({ label, value, onChange }) {
  const id = useId();
  return <div className="shipping-profile-name">
    <label className="ad-label" htmlFor={id}>{label}</label>
    <div className="shipping-counted-input">
      <input id={id} value={value} maxLength={128} required readOnly={!onChange} onChange={onChange} />
      <span aria-hidden="true">{value.length}/128</span>
    </div>
    <small>Customers only see shipping option names at checkout.</small>
  </div>;
}

export function ZoneFields({ draft, setDraft, countries, subdivisions, markets }) {
  const [search, setSearch] = useState("");
  const [custom, setCustom] = useState({});
  const replace = (country, regions) => setDraft({ ...draft, destinations: [
    ...draft.destinations.filter((destination) => destination.country !== country),
    ...(regions === undefined || (regions && !regions.length) ? [] : [{ country, regions }]),
  ] });
  const entries = { ...countries, ...Object.fromEntries(markets.filter((code) => !countries[code]).map((code) => [code, code])) };
  return <>
    <ShippingNameField label="Zone name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
    <section className="shipping-region-picker">
    <h4>Regions</h4>
    <Field label="Find country or region" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
    <p>{draft.destinations.length} destinations selected</p>
    {Object.entries(entries).filter(([code, title]) =>
      [code, title, ...Object.values(subdivisions[code] || {})].some((value) => value.toLowerCase().includes(search.toLowerCase()))
    ).map(([code, name]) => {
      const entry = draft.destinations.find(({ country }) => country === code);
      const regions = Object.entries({ ...Object.fromEntries((entry?.regions ?? []).map((region) => [region, region])), ...subdivisions[code] });
      return <section key={code} className="shipping-region-option">
        <Check checked={entry?.regions === null} partial={Boolean(entry?.regions)}
          onChange={(checked) => replace(code, checked ? null : undefined)}>{name}{!markets.includes(code) && " · Selling disabled"}</Check>
        <details><summary>Subdivisions {entry?.regions ? `(${entry.regions.length} selected)` : ""}</summary>
          {regions.map(([region, title]) => <Check key={region} checked={Boolean(entry && (entry.regions === null || entry.regions.includes(region)))}
            onChange={() => replace(code, toggleValue(entry?.regions ?? (entry ? regions.map(([key]) => key) : []), region))}>{title}</Check>)}
          {!subdivisions[code] && <div className="ad-settings-actions">
            <Field label={`Subdivision code for ${name}`} value={custom[code] || ""} maxLength={45}
              onChange={(event) => setCustom({ ...custom, [code]: event.target.value.toUpperCase() })} />
            <button type="button" className="ad-btn" disabled={!/^[A-Z0-9_-]+$/.test(custom[code] || "")}
              onClick={() => { replace(code, [...new Set([...(entry?.regions ?? []), custom[code]])]); setCustom({ ...custom, [code]: "" }); }}>Add subdivision</button>
          </div>}
        </details>
      </section>;
    })}
    </section>
  </>;
}

export const blankRate = () => ({ id: recordId(), name: "", details: "", type: "flat", transit: null, free: null, price: "",
  ranges: [], carrier: { provider: "", services: [], automatic: true, percent: 0, fixed: 0, backup: null } });
const blankTier = () => ({ id: recordId(), min: 0, max: "", unit: "kg", price: "", transit: null });
export const weightOptions = ["kg", "g", "lb", "oz"];

export function ShippingRatePreview({ name, details, transit, price }) {
  return <div className="shipping-rate-preview">
    <div><span className="shipping-preview-radio" aria-hidden="true" />
      <span><strong>{name || "Rate name"}</strong>
        {transit && <small>{transit.min} to {transit.max || transit.min} business days</small>}
        {details && <small>{details}</small>}
      </span>
      <strong>{price}</strong>
    </div>
    <small>Estimated delivery dates are calculated at checkout.</small>
  </div>;
}

export function RateFields({ draft, setDraft, connected, providers = [] }) {
  const [showDetails, setShowDetails] = useState(Boolean(draft.details));
  const change = (key, value) => setDraft({ ...draft, [key]: value });
  const updateTier = (index, value) => change("ranges", draft.ranges.map((entry, position) => position === index ? value : entry));
  const units = { g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125 };
  const intervals = draft.ranges.map((row) => {
    const scale = draft.type === "weight" ? units[row.unit] : 100;
    return { lower: Math.round(Number(row.min) * scale),
      upper: row.max == null || row.max === "" ? Infinity : Math.round(Number(row.max) * scale) };
  }).sort((a, b) => a.lower - b.lower);
  const gap = intervals[0]?.lower > 0 || intervals.some(({ upper }, index) => index < intervals.length - 1 && upper < intervals[index + 1].lower)
    || (intervals.length > 0 && intervals.at(-1).upper !== Infinity);
  return <>
    <section className="shipping-box shipping-stack shipping-option-identity">
      <TextField draft={draft} setDraft={setDraft} name="name" label="Customer-facing name" required maxLength={128} />
      {showDetails ? <TextArea draft={draft} setDraft={setDraft} name="details" label="Delivery details" rows={2} maxLength={500} />
        : <div><button type="button" className="ad-btn shipping-details-trigger" onClick={() => setShowDetails(true)}>Add delivery details</button></div>}
    </section>
    <section className="shipping-box shipping-stack">
    <div className="shipping-rate-fields">
    <SelectField draft={draft} setDraft={setDraft} name="type" label="Rate type" options={[
      ["flat", "Flat"], ["amount", "Order amount"], ["weight", "Weight"], ["carrier", "Carrier or app calculated"],
    ]} />
    {draft.type === "flat" && <NumberField draft={draft} setDraft={setDraft} name="price" label="Price (£, 0 for free)" />}
    <TimeFields value={draft.transit} onChange={(value) => change("transit", value)} />
    </div>
    {draft.type === "flat" && <>
      <h4>Example at checkout</h4>
      <ShippingRatePreview name={draft.name} details={draft.details} transit={draft.transit} price={Number(draft.price) ? gbp(draft.price) : "FREE"} />
    </>}
    {["amount", "weight"].includes(draft.type) && <>
      <p>Minimums are inclusive. Maximums are exclusive. Leave the last maximum blank for an unbounded range. Gaps exclude orders in those ranges.</p>
      {gap && <p role="status">These tiers leave some order values or weights without this shipping option.</p>}
      {draft.ranges.map((entry, index) => <div key={entry.id ?? index} className="shipping-box shipping-stack">
        <div className="shipping-grid">
          <NumberField draft={entry} setDraft={(value) => updateTier(index, value)} name="min" label="Minimum" step={draft.type === "weight" ? "0.001" : "0.01"} />
          <NumberField draft={entry} setDraft={(value) => updateTier(index, value)} name="max" label="Maximum (optional)" required={false} step={draft.type === "weight" ? "0.001" : "0.01"} />
          {draft.type === "weight" && <SelectField draft={entry} setDraft={(value) => updateTier(index, value)} name="unit" label="Weight unit" options={weightOptions} />}
          <NumberField draft={entry} setDraft={(value) => updateTier(index, value)} name="price" label="Shipping price (£)" />
        </div>
        <TimeFields value={entry.transit} onChange={(value) => updateTier(index, { ...entry, transit: value })} />
        <button type="button" className="ad-btn" onClick={() => change("ranges", draft.ranges.filter((_, i) => i !== index))}>Remove range</button>
      </div>)}
      <button type="button" className="ad-btn" onClick={() => change("ranges", [...draft.ranges, blankTier()])}>Add range</button>
    </>}
    {draft.type === "carrier" && (() => {
      const carrier = draft.carrier ?? blankRate().carrier;
      const setCarrier = (value) => change("carrier", value);
      const provider = providers.find(({ name }) => carrier.provider === name);
      return <section className="shipping-box shipping-stack">
        <h4>Carrier or app</h4><p>{connected ? "Server adapter configured" : "Not connected"}</p>
        {providers.length > 0 ? <SelectField draft={carrier} setDraft={(value) => setCarrier({ ...value, services: [] })} name="provider"
          label="Provider" options={[["", "Choose provider"], ...providers.map(({ name }) => name)]} />
          : <TextField draft={carrier} setDraft={setCarrier} name="provider" label="Provider name configured with your adapter" required maxLength={80} />}
        {provider?.services.length ? provider.services.map((service) => <Check key={service.id} checked={carrier.services.includes(service.id)}
          onChange={() => setCarrier({ ...carrier, services: toggleValue(carrier.services, service.id) })}>{service.name}</Check>)
          : <Field label="Selected service identifiers (comma separated)" value={carrier.services.join(",")}
            onChange={(event) => setCarrier({ ...carrier, services: event.target.value.split(",") })} />}
        <Check checked={carrier.automatic} onChange={(automatic) => setCarrier({ ...carrier, automatic })}>Automatically include new services</Check>
        <h4>Handling fee</h4>
        <div className="shipping-grid">
          <NumberField draft={carrier} setDraft={setCarrier} name="percent" label="Handling adjustment (%)" min={-100} max={1000} />
          <NumberField draft={carrier} setDraft={setCarrier} name="fixed" label="Fixed adjustment (£)" min={-100000} />
          <NumberField draft={carrier} setDraft={setCarrier} name="backup" label="Backup rate (£, optional)" required={false} />
        </div>
        <h4>Example at checkout</h4>
        <div className="shipping-checkout-preview">
          <div><strong>{draft.name || carrier.provider || "Shipping option"}</strong><small>{draft.details || "Price and transit time are calculated at checkout."}</small></div>
          <span className="shipping-price">Calculated</span>
        </div>
      </section>;
    })()}
    </section>
    <section className="shipping-box shipping-stack">
    <Check checked={draft.free !== null} onChange={(checked) => change("free", checked ? "" : null)}>Offer free shipping above an order amount</Check>
    {draft.free !== null && <NumberField draft={draft} setDraft={setDraft} name="free" label="Minimum order amount for free shipping (£)" />}
    </section>
  </>;
}
