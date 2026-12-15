import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Boxes, PoundSterling, ShoppingBag, Users } from "lucide-react";
import { api } from "../../api.js";
import { STATUS, STATUS_KEYS, Spinner, StatusBadge, Thumb, fmtDate, fmtDay, money, useToast } from "../ui.jsx";

const Stat = ({ icon, tone, label, value, note }) => (
  <div className="ad-stat"><span className={`ad-stat-icon ${tone}`}>{icon}</span><div><small>{label}</small><b>{value}</b><em>{note}</em></div></div>
);

export default function Dashboard() {
  const toast = useToast();
  const [s, setS] = useState(null);
  useEffect(() => { api("/admin/stats").then(setS).catch((e) => toast(e.message, "error")); }, [toast]);
  if (!s) return <Spinner label="Loading dashboard…" />;

  const t = s.totals;
  const max = Math.max(1, ...s.days.map((d) => d.revenue));
  const totalOrders = Math.max(1, STATUS_KEYS.reduce((n, k) => n + s.byStatus[k], 0));
  const maxCat = Math.max(1, ...s.categories.map((c) => c.products));

  return (
    <>
      <div className="ad-page-head"><div><h1>Dashboard</h1><p>How GrosGo is doing right now.</p></div></div>

      <div className="ad-stats">
        <Stat tone="green" icon={<PoundSterling size={22} />} label="Revenue" value={money(t.revenue)} note="excluding cancelled orders" />
        <Stat tone="orange" icon={<ShoppingBag size={22} />} label="Orders" value={t.orders} note={`${t.open_orders} waiting to be delivered`} />
        <Stat tone="blue" icon={<Users size={22} />} label="Customers" value={t.customers} note="registered accounts" />
        <Stat tone="violet" icon={<Boxes size={22} />} label="Products" value={`${t.active_products}/${t.products}`} note={`${t.categories} categories · ${t.low_stock} low on stock`} />
      </div>

      <div className="ad-dash-grid">
        <section className="ad-card ad-span-2">
          <header className="ad-card-head"><h2>Revenue · last 7 days</h2><span>{money(s.days.reduce((n, d) => n + d.revenue, 0))}</span></header>
          <div className="ad-bars">
            {s.days.map((d) => (
              <div key={d.date} className="ad-bar" title={`${d.orders} order(s) · ${money(d.revenue)}`}>
                <em>{d.revenue ? money(d.revenue) : ""}</em>
                <span style={{ height: `${Math.max(d.revenue ? 6 : 2, (d.revenue / max) * 100)}%` }} />
                <small>{fmtDay(d.date)}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="ad-card">
          <header className="ad-card-head"><h2>Orders by status</h2></header>
          <div className="ad-status-list">
            {STATUS_KEYS.map((k) => (
              <div key={k}><div><StatusBadge status={k} /><b>{s.byStatus[k]}</b></div><i><u className={STATUS[k].cls} style={{ width: `${(s.byStatus[k] / totalOrders) * 100}%` }} /></i></div>
            ))}
          </div>
        </section>

        <section className="ad-card ad-span-2">
          <header className="ad-card-head"><h2>Recent orders</h2><Link to="/admin/orders">View all <ArrowRight size={14} /></Link></header>
          {!s.recentOrders.length ? <p className="ad-muted pad">No orders yet.</p> : (
            <div className="ad-table-wrap"><table className="ad-table compact"><tbody>
              {s.recentOrders.map((o) => (
                <tr key={o.id}><td><b>{o.number}</b></td><td>{o.customer}</td><td className="num"><b>{money(o.total)}</b></td><td><small>{fmtDate(o.createdAt)}</small></td><td><StatusBadge status={o.status} /></td></tr>
              ))}
            </tbody></table></div>
          )}
        </section>

        <section className="ad-card">
          <header className="ad-card-head"><h2>Top products by units sold</h2></header>
          {!s.topProducts.length ? <p className="ad-muted pad">Sales data will appear here.</p> : (
            <ol className="ad-rank">{s.topProducts.map((p, i) => <li key={p.name}><span>{i + 1}</span><div><b>{p.name}</b><small>{p.units} sold</small></div><strong>{money(p.revenue)}</strong></li>)}</ol>
          )}
        </section>

        <section className="ad-card">
          <header className="ad-card-head"><h2>Products per category</h2><Link to="/admin/collections">Manage <ArrowRight size={14} /></Link></header>
          <div className="ad-hbars">{s.categories.map((c) => <div key={c.title}><span>{c.icon} {c.title}</span><i><u style={{ width: `${(c.products / maxCat) * 100}%` }} /></i><b>{c.products}</b></div>)}</div>
        </section>

        <section className="ad-card ad-span-2">
          <header className="ad-card-head"><h2><AlertTriangle size={16} /> Low stock</h2><Link to="/admin/products">Manage products <ArrowRight size={14} /></Link></header>
          {!s.lowStock.length ? <p className="ad-muted pad">Everything is well stocked 🎉</p> : (
            <div className="ad-lowgrid">{s.lowStock.map((p) => <div key={p.id}><Thumb image={p.image} icon="🛒" size={38} /><div><b>{p.name}</b><small>{p.category}</small></div><span className={`ad-stock ${p.stock === 0 ? "out" : "low"}`}>{p.stock === 0 ? "Out" : `${p.stock} left`}</span></div>)}</div>
          )}
        </section>
      </div>
    </>
  );
}
