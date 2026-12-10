import { useCallback, useEffect, useState } from "react";
import { Search, Users } from "lucide-react";
import { api } from "../../api.js";
import { Empty, Pagination, Spinner, Switch, fmtDate, money, useDebounced, useToast } from "../ui.jsx";

export default function Customers() {
  const toast = useToast();
  const [q, setQ] = useState(""); const dq = useDebounced(q);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  useEffect(() => setPage(1), [dq]);
  const load = useCallback(() => {
    const p = new URLSearchParams({ page, pageSize: 15 }); if (dq) p.set("q", dq);
    api(`/admin/customers?${p}`).then(setData).catch((e) => toast(e.message, "error"));
  }, [page, dq, toast]);
  useEffect(load, [load]);

  const toggle = async (c, isActive) => {
    setData((d) => ({ ...d, items: d.items.map((x) => (x.id === c.id ? { ...x, isActive } : x)) }));
    try { await api(`/admin/customers/${c.id}`, { method: "PATCH", body: { isActive } }); toast(isActive ? "Account re-activated" : "Account deactivated — they can no longer sign in"); }
    catch (e) { toast(e.message, "error"); load(); }
  };

  return (
    <>
      <div className="ad-page-head"><div><h1>Customers</h1><p>People with a GrosGo account.</p></div></div>
      <section className="ad-card">
        <div className="ad-toolbar"><div className="ad-search"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or phone…" /></div></div>
        {!data ? <Spinner /> : !data.items.length ? <Empty icon={<Users size={28} />} title="No customers yet" text="Accounts show up here when people sign up." /> : (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead><tr><th>Customer</th><th>Phone</th><th className="num">Orders</th><th className="num">Spent</th><th>Joined</th><th>Active</th></tr></thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id}>
                    <td><div className="ad-cell-product"><span className="ad-avatar">{c.name.slice(0, 1).toUpperCase()}</span><div><b>{c.name}</b><small>{c.email}</small></div></div></td>
                    <td>{c.phone || "—"}</td><td className="num">{c.orders}</td><td className="num"><b>{money(c.spent)}</b></td>
                    <td><small>{fmtDate(c.createdAt)}</small></td>
                    <td><Switch checked={c.isActive} onChange={(v) => toggle(c, v)} label={`Active: ${c.name}`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
      </section>
    </>
  );
}
