import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, MapPin, Phone, Receipt, Search, User } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api.js";
import { Empty, Modal, Pagination, STATUS, STATUS_KEYS, Spinner, StatusBadge, fmtDate, money, useDebounced, useToast } from "../ui.jsx";

const PAY = { card: "Card", paypal: "PayPal", apple: "Apple Pay", manual: "Manual order" };

function StatusSelect({ value, onChange, disabled }) {
  return (
    <select className={`ad-status-select ${STATUS[value]?.cls}`} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label="Order status">
      {STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUS[k].label}</option>)}
    </select>
  );
}

function OrderDetail({ id, onClose, onChanged }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [o, setO] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api(`/admin/orders/${id}`).then((d) => setO(d.order)).catch((e) => { toast(e.message, "error"); onClose(); }); }, [id]); // eslint-disable-line
  const change = async (status) => {
    setBusy(true);
    try { await api(`/admin/orders/${id}/status`, { method: "PATCH", body: { status } }); setO((x) => ({ ...x, status })); toast(`Order marked “${STATUS[status].label}”`); onChanged(); }
    catch (e) { toast(e.message, "error"); } finally { setBusy(false); }
  };
  async function createLabel() {
    setBusy(true);
    try {
      await api(`/admin/order-workspace/labels/${id}`, { method: "PUT" });
      onClose();
      navigate("/admin/orders/shipping-labels");
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }
  async function receivePayment() {
    if (!window.confirm("Confirm the manual payment was received for this order.")) return;
    setBusy(true);
    try {
      const { status } = await api(`/admin/orders/${id}/payment`, { method: "PATCH" });
      setO((order) => ({ ...order, payment: { ...order.payment, status } }));
      onChanged();
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }
  async function advancePickup(status) {
    if (!window.confirm(status === "ready" ? "Confirm this order is ready at the pickup location." : "Confirm the customer collected this order.")) return;
    setBusy(true);
    try {
      const { pickupStatus } = await api(`/admin/orders/${id}/pickup`, { method: "PATCH", body: { status } });
      setO((order) => ({ ...order, shipping: { ...order.shipping, pickupStatus } }));
      onChanged();
    } catch (error) { toast(error.message, "error"); }
    finally { setBusy(false); }
  }
  return (
    <Modal wide title={o ? `Order ${o.number}` : "Order"} subtitle={o ? fmtDate(o.createdAt) : ""} onClose={onClose}>
      {!o ? <Spinner /> : (
        <div className="ad-order">
          <div className="ad-order-status"><span>Status</span><StatusSelect value={o.status} onChange={change} disabled={busy || (o.method === "stripe" && o.payment?.status !== "received")} />{busy && <Loader2 className="ad-spin" size={16} />}
            <button className="ad-btn ghost" disabled={busy || o.status === "cancelled" || (o.method === "stripe" && o.payment?.status !== "received")} onClick={createLabel}>Create address label</button>
          </div>
          <div className="ad-order-cols">
            <div className="ad-info">
              <h4><User size={15} /> Customer</h4><p><b>{o.customer}</b><br />{o.customerEmail}</p>
              <h4><MapPin size={15} /> Deliver to</h4><p><b>{o.delivery.name}</b><br />{o.delivery.address}<br />{o.delivery.city} {o.delivery.postcode}</p>
              <h4><Phone size={15} /> Contact &amp; slot</h4><p>{o.delivery.phone || "—"}<br />{o.delivery.slot || "No slot chosen"}</p>
              <h4><Receipt size={15} /> Payment</h4>
              <p>{o.payment?.name || PAY[o.method] || o.method} <small>{o.payment
                ? (o.payment.status === "received" ? "Received" : "Awaiting payment")
                : o.method === "manual" ? "" : "Demo checkout"}</small></p>
              {o.method !== "stripe" && o.payment?.status === "pending" && o.status !== "cancelled" && <button className="ad-btn" disabled={busy} onClick={receivePayment}>Mark payment received</button>}
              {o.shipping && <div><h4>Fulfillment</h4><p>{o.shipping.name}{o.shipping.pickupStatus && ` · ${o.shipping.pickupStatus.replaceAll("_", " ")}`}</p>
                {o.shipping.instructions && <p>{o.shipping.instructions}</p>}
                {o.shipping.pickupStatus && !["cancelled"].includes(o.status) && o.shipping.pickupStatus !== "picked_up" &&
                  <button className="ad-btn" disabled={busy} onClick={() => advancePickup(o.shipping.pickupStatus === "ready" ? "picked_up" : "ready")}>
                    {o.shipping.pickupStatus === "ready" ? "Mark picked up" : "Mark ready for pickup"}
                  </button>}</div>}
            </div>
            <div className="ad-lines">
              <h4>Items ({o.items.reduce((s, i) => s + i.qty, 0)})</h4>
              {o.items.map((i, k) => (
                <div className="ad-line" key={k}><div><b>{i.name}</b><small>{i.unit} · {money(i.price)} × {i.qty}</small></div><strong>{money(i.price * i.qty)}</strong></div>
              ))}
              <div className="ad-sum"><span>Subtotal</span><b>{money(o.subtotal)}</b></div>
              <div className="ad-sum"><span>Delivery</span><b>{o.fee ? money(o.fee) : "Free"}</b></div>
              {o.discounts?.map((discount, index) => <div className="ad-sum" key={index}><span>{discount.title}</span><b>−{money(discount.amount)}</b></div>)}
              <div className="ad-sum total"><span>Total</span><b>{money(o.total)}</b></div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function Orders({ onChanged, orderId }) {
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState(""); const dq = useDebounced(q);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(orderId || null);
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [sort, setSort] = useState("newest");
  const [revision, setRevision] = useState(0);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    let active = true;
    const p = new URLSearchParams({ page, pageSize: 20, sort });
    if (status) p.set("status", status); if (dq) p.set("q", dq);
    api(`/admin/orders?${p}`).then((result) => { if (active) setData(result); })
      .catch((e) => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, status, dq, sort, revision]);
  useEffect(load, [load]);
  const refresh = () => { onChanged?.(); setRevision((value) => value + 1); };

  const change = async (o, next) => {
    setSaving(o.id);
    try { await api(`/admin/orders/${o.id}/status`, { method: "PATCH", body: { status: next } }); toast(`${o.number} marked “${STATUS[next].label}”`); refresh(); }
    catch (e) { toast(e.message, "error"); } finally { setSaving(null); }
  };

  async function exportOrders() {
    setExporting(true);
    try {
      const params = new URLSearchParams({ pageSize: 100, sort, status, q: dq });
      const first = await api(`/admin/orders?${params}`);
      const items = [...first.items];
      for (let index = 2; index <= Math.ceil(first.total / 100); index++) {
        params.set("page", index);
        items.push(...(await api(`/admin/orders?${params}`)).items);
      }
      const csv = [["Order", "Placed", "Customer", "Email", "Items", "Total", "Status"],
        ...items.map((o) => [o.number, o.createdAt, o.customer, o.customerEmail, o.itemCount, o.total, STATUS[o.status]?.label])]
        .map((row) => row.map((entry) => {
          const value = String(entry ?? "");
          const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
          return '"' + safe.replaceAll('"', '""') + '"';
        }).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "grosgo-orders.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { toast(error.message, "error"); }
    finally { setExporting(false); }
  }

  return (
    <>
      <section className="ad-card">
        <div className="ad-tabs" role="tablist">
          {[["", "All"], ...STATUS_KEYS.map((k) => [k, STATUS[k].label])].map(([k, l]) => <button key={k} role="tab" aria-selected={status === k} className={status === k ? "on" : ""} onClick={() => { setStatus(k); setPage(1); }}>{l}</button>)}
        </div>
        <div className="ad-toolbar"><div className="ad-search"><Search size={16} /><input aria-label="Search orders" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search order number, customer or email…" /></div>
          <select aria-label="Sort orders" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>
          <button className="ad-btn ghost" disabled={exporting || !data?.total} onClick={exportOrders}><Download size={16} />Export CSV</button>
        </div>
        {error && <div className="ad-alert error" role="alert">{error} <button className="ad-btn ghost" onClick={refresh}>Retry</button></div>}
        {!data ? (!error && <Spinner />) : !data.items.length ? <Empty icon={<Receipt size={28} />} title="No orders here" text={status || dq ? "Try another filter." : "Orders appear here as soon as customers check out."} /> : (
          <div className={`ad-table-wrap ${loading ? "busy" : ""}`}>
            <table className="ad-table clickable">
              <thead><tr><th>Order</th><th>Placed</th><th>Customer</th><th>Payment method</th><th className="num">Items</th><th className="num">Total</th><th>Status</th></tr></thead>
              <tbody>
                {data.items.map((o) => (
                  <tr key={o.id} onClick={() => setOpen(o.id)}>
                    <td><button type="button" className="orders-record-link">{o.number}</button></td>
                    <td><small>{fmtDate(o.createdAt)}</small></td>
                    <td><div className="ad-cell-text"><b>{o.customer}</b><small>{o.customerEmail}</small></div></td>
                    <td>{o.payment?.name || PAY[o.method] || o.method}{o.payment && <small> · {o.payment.status === "received" ? "Received" : "Pending"}</small>}</td>
                    <td className="num">{o.itemCount}</td>
                    <td className="num"><b>{money(o.total)}</b></td>
                    <td onClick={(e) => e.stopPropagation()}><StatusSelect value={o.status} disabled={saving === o.id || (o.method === "stripe" && o.payment?.status !== "received")} onChange={(v) => change(o, v)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
      </section>
      {open && <OrderDetail id={open} onClose={() => setOpen(null)} onChanged={refresh} />}
    </>
  );
}
