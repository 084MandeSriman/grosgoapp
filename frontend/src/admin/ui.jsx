import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ImagePlus, Loader2, Trash2, UploadCloud, X, XCircle } from "lucide-react";
import { assetUrl, uploadImage } from "../api.js";

export const money = (n) => `£${Number(n || 0).toFixed(2)}`;
export const fmtDate = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
export const fmtDay = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });

export const STATUS = {
  placed: { label: "Placed", cls: "blue" },
  preparing: { label: "Preparing", cls: "amber" },
  out_for_delivery: { label: "Out for delivery", cls: "violet" },
  delivered: { label: "Delivered", cls: "green" },
  cancelled: { label: "Cancelled", cls: "red" },
};
export const STATUS_KEYS = Object.keys(STATUS);
export const StatusBadge = ({ status }) => <span className={`ad-badge ${STATUS[status]?.cls || ""}`}>{STATUS[status]?.label || status}</span>;

export function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/* ---------- toasts ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, type = "ok") => {
    const id = Math.random().toString(36).slice(2);
    setItems((x) => [...x, { id, message, type }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3600);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="ad-toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`ad-toast ${t.type}`}>
            {t.type === "ok" ? <CheckCircle2 size={18} /> : <XCircle size={18} />}<span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- modal ---------- */
export function Modal({ title, subtitle, onClose, children, footer, wide }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="ad-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`ad-modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="ad-modal-head">
          <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button type="button" className="ad-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="ad-modal-body">{children}</div>
        {footer && <footer className="ad-modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function Confirm({ title, message, confirmLabel = "Delete", busy, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}
      footer={<><button className="ad-btn ghost" onClick={onClose}>Cancel</button><button className="ad-btn danger" disabled={busy} onClick={onConfirm}>{busy ? <Loader2 className="ad-spin" size={16} /> : <Trash2 size={16} />}{confirmLabel}</button></>}>
      <div className="ad-confirm"><span><AlertTriangle size={22} /></span><p>{message}</p></div>
    </Modal>
  );
}

/* ---------- small pieces ---------- */
export const Switch = ({ checked, onChange, label, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
    className={`ad-switch ${checked ? "on" : ""}`} onClick={() => onChange(!checked)}><i /></button>
);

export const Field = ({ label, hint, children, span }) => (
  <label className={`ad-field ${span ? "span" : ""}`}><span className="ad-label">{label}</span>{children}{hint && <small>{hint}</small>}</label>
);

export const Empty = ({ icon, title, text, action }) => (
  <div className="ad-empty"><span>{icon}</span><h3>{title}</h3><p>{text}</p>{action}</div>
);

export const Spinner = ({ label = "Loading…" }) => <div className="ad-loading"><Loader2 className="ad-spin" size={22} /><span>{label}</span></div>;

export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return <div className="ad-pager"><span>{total} {total === 1 ? "result" : "results"}</span></div>;
  const from = (page - 1) * pageSize + 1, to = Math.min(total, page * pageSize);
  return (
    <div className="ad-pager">
      <span>{from}–{to} of {total}</span>
      <div>
        <button className="ad-icon-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={18} /></button>
        <b>{page} / {pages}</b>
        <button className="ad-icon-btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={18} /></button>
      </div>
    </div>
  );
}

/* product / category thumbnail: photo, or the emoji tile the storefront shows */
export function Thumb({ image, art, icon, size = 44 }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [image]);
  const style = { width: size, height: size };
  if (image && !bad && !art) return <img className="ad-thumb" style={style} src={assetUrl(image)} alt="" onError={() => setBad(true)} />;
  const a = art || [icon || "🛒", "#fbf1d7", "#f8ab82"];
  return <span className="ad-thumb emoji" style={{ ...style, background: `linear-gradient(135deg,${a[1]},${a[2]})`, fontSize: size * 0.5 }}>{a[0]}</span>;
}

/* ---------- image upload: click or drag & drop, with live preview ---------- */
export function ImageUploader({ value, onChange, hint, onBusyChange, compact = false }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState(false);
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [value]);

  const pick = async (file) => {
    if (!file || busy) return;
    setErr("");
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return setErr("Please choose a JPG, PNG, WEBP or GIF image.");
    if (file.size > 5 * 1024 * 1024) return setErr("That image is larger than 5 MB.");
    setBusy(true);
    onBusyChange?.(true);
    try { const { url } = await uploadImage(file); onChange(url); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); onBusyChange?.(false); if (input.current) input.current.value = ""; }
  };

  return (
    <div className="ad-uploader">
      <div className={`ad-drop ${drag ? "drag" : ""} ${value && !bad ? "has" : ""}`}
        onClick={() => !busy && input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
        role="button" aria-label={value ? "Replace product image" : "Choose an image"} aria-disabled={busy} tabIndex={0}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          if (!busy) input.current?.click();
        }}>
        {value && !bad ? <img src={assetUrl(value)} alt="Preview" onError={() => setBad(true)} /> : (
          <div className="ad-drop-empty"><UploadCloud size={30} /><b>Drop an image here</b><span>or click to browse · JPG, PNG, WEBP, GIF · max 5 MB</span></div>
        )}
        {busy && <div className="ad-drop-busy"><Loader2 className="ad-spin" size={26} /><span>Uploading…</span></div>}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {(!compact || value) && <div className="ad-uploader-actions">
        <button type="button" className="ad-btn ghost sm" onClick={() => input.current?.click()} disabled={busy}><ImagePlus size={15} />{value ? "Replace image" : "Choose image"}</button>
        {value && <button type="button" className="ad-btn ghost sm danger-text" onClick={() => onChange("")} disabled={busy}><Trash2 size={15} />Remove</button>}
      </div>}
      {err && <p className="ad-error-text">{err}</p>}
      {bad && value && <p className="ad-error-text">This image could not be loaded.</p>}
      {hint && !err && <small className="ad-hint">{hint}</small>}
    </div>
  );
}
