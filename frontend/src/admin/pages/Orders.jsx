import { useCallback, useEffect, useState } from "react";
import { Loader2, MapPin, Phone, Receipt, Search, User } from "lucide-react";
import { api } from "../../api.js";
import { Empty, Modal, Pagination, STATUS, STATUS_KEYS, Spinner, StatusBadge, fmtDate, money, useDebounced, useToast } from "../ui.jsx";

const PAY = { card: "Card", paypal: "PayPal", apple: "Apple Pay" };

function StatusSelect({ value, onChange, disabled }) {
  return (
    <select className={`ad-status-select ${STATUS[value]?.cls}`} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label="Order status">
      {STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUS[k].label}</option>)}
    </select>
  );
}

function OrderDetail({ id, onClose, onChanged }) {
  const toast = useToast();
  const [o, setO] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api(`/admin/orders/${id}`).then((d) => setO(d.order)).catch((e) => { toast(e.message, "error"); onClose(); }); }, [id]); // eslint-disable-line
  const change = async (status) => {
    setBusy(true);
    try { await api(`/admin/orders/${id}/status`, { method: "PATCH", body: { status } }); setO((x) => ({ ...x, status })); toast(`Order marked “${STATUS[status].label}”`); onChanged(); }
    catch (e) { toast(e.message, "error"); } finally { setBusy(false); }
  };
  return (
    <Modal wide title={o ? `Order ${o.number}` : "Order"} subtitle={o ? fmtDate(o.createdAt) : ""} onClose={onClose}>
      {!o ? <Spinner /> : (
        <div className="ad-order">
          <div className="ad-order-status"><span>Status</span><StatusSelect value={o.status} onChange={change} disabled={busy} />{busy && <Loader2 className="ad-spin" size={16} />}</div>
          <div className="ad-order-cols">
            <div className="ad-info">
              <h4><User size={15} /> Customer</h4><p><b>{o.customer}</b><br />{o.customerEmail}</p>
              <h4><MapPin size={15} /> Deliver to</h4><p><b>{o.delivery.name}</b><br />{o.delivery.address}<br />{o.delivery.city} {o.delivery.postcode}</p>
              <h4><Phone size={15} /> Contact &amp; slot</h4><p>{o.delivery.phone || "—"}<br />{o.delivery.slot || "No slot chosen"}</p>
              <h4><Receipt size={15} /> Payment</h4><p>{PAY[o.method] || o.method} <small>(demo checkout — no payment gateway connected)</small></p>
            </div>
            <div className="ad-lines">
              <h4>Items ({o.items.reduce((s, i) => s + i.qty, 0)})</h4>
              {o.items.map((i, k) => (
                <div className="ad-line" key={k}><div><b>{i.name}</b><small>{i.unit} · {money(i.price)} × {i.qty}</small></div><strong>{money(i.price * i.qty)}</strong></div>
              ))}
              <div className="ad-sum"><span>Subtotal</span><b>{money(o.subtotal)}</b></div>
              <div className="ad-sum"><span>Delivery</span><b>{o.fee ? money(o.fee) : "Free"}</b></div>
              <div className="ad-sum total"><span>Total</span><b>{money(o.total)}</b></div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function Orders() {
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState(""); const dq = useDebounced(q);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);
  const [saving, setSaving] = useState(null);

  useEffect(() => setPage(1), [status, dq]);
  const load = useCallback(() => {
    setLoading(true);
    const p = new URLSearchParams({ page, pageSize: 12 });
    if (status) p.set("status", status); if (dq) p.set("q", dq);
    api(`/admin/orders?${p}`).then(setData).catch((e) => toast(e.message, "error")).finally(() => setLoading(false));
  }, [page, status, dq, toast]);
  useEffect(load, [load]);

  const change = async (o, next) => {
    setSaving(o.id);
    try { await api(`/admin/orders/${o.id}/status`, { method: "PATCH", body: { status: next } }); toast(`${o.number} marked “${STATUS[next].label}”`); load(); }
    catch (e) { toast(e.message, "error"); } finally { setSaving(null); }
  };

  return (
    <>
      <div className="ad-page-head"><div><h1>Orders</h1><p>Track and update customer orders. Customers see status changes on their tracking page.</p></div></div>
      <section className="ad-card">
        <div className="ad-tabs" role="tablist">
          {[["", "All"], ...STATUS_KEYS.map((k) => [k, STATUS[k].label])].map(([k, l]) => <button key={k} role="tab" aria-selected={status === k} className={status === k ? "on" : ""} onClick={() => setStatus(k)}>{l}</button>)}
        </div>
        <div className="ad-toolbar"><div className="ad-search"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order number, customer or email…" /></div></div>
        {!data ? <Spinner /> : !data.items.length ? <Empty icon={<Receipt size={28} />} title="No orders here" text={status || dq ? "Try another filter." : "Orders appear here as soon as customers check out."} /> : (
          <div className={`ad-table-wrap ${loading ? "busy" : ""}`}>
            <table className="ad-table clickable">
              <thead><tr><th>Order</th><th>Customer</th><th className="num">Items</th><th className="num">Total</th><th>Placed</th><th>Status</th></tr></thead>
              <tbody>
                {data.items.map((o) => (
                  <tr key={o.id} onClick={() => setOpen(o.id)}>
                    <td><b>{o.number}</b></td>
                    <td><div className="ad-cell-text"><b>{o.customer}</b><small>{o.customerEmail}</small></div></td>
                    <td className="num">{o.itemCount}</td>
                    <td className="num"><b>{money(o.total)}</b></td>
                    <td><small>{fmtDate(o.createdAt)}</small></td>
                    <td onClick={(e) => e.stopPropagation()}><StatusSelect value={o.status} disabled={saving === o.id} onChange={(v) => change(o, v)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
      </section>
      {open && <OrderDetail id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </>
  );
}
