import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { ExternalLink, Layers, LayoutDashboard, Loader2, LogOut, Menu, Package, ReceiptText, Settings, ShoppingBag, Tag, Users, X } from "lucide-react";
import { adminApi, getAdminToken, setAdminToken, ADMIN_TOKEN_KEY, ADMIN_UNAUTH_EVENT } from "../api.js";
import { ToastProvider } from "./ui.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Products from "./pages/Products.jsx";
import Collections from "./pages/Categories.jsx";
import Deals from "./pages/Deals.jsx";
import Combos from "./pages/Combos.jsx";
import OrderWorkspace from "./pages/OrderWorkspace.jsx";
import Customers from "./pages/Customers.jsx";
import Discounts from "./pages/Discounts.jsx";
import Analytics from "./pages/Analytics.jsx";
import SettingsPage from "./pages/Settings.jsx";
import AcceptInvitation from "./AcceptInvitation.jsx";
import "./admin.css";

const NAV = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/products", label: "Products", icon: Package },
  { to: "/admin/collections", label: "Collections", icon: Layers },
  { to: "/admin/deals", label: "Deals", icon: Tag },
  { to: "/admin/combos", label: "Combos", icon: ShoppingBag },
  { to: "/admin/orders", label: "Orders", icon: ReceiptText },
  { to: "/admin/customers", label: "Customers", icon: Users },
  { to: "/admin/discounts", label: "Discounts", icon: Tag },
  { to: "/admin/analytics", label: "Analytics", icon: LayoutDashboard },
];

function Login({ onDone }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const d = await adminApi("/auth/login", { method: "POST", body: { email, password } });
      if (d.user.role !== "admin") { setErr("This account is not an administrator."); setBusy(false); return; }
      setAdminToken(d.token); onDone(d.user);
    } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <div className="ad-login">
      <div className="ad-login-card">
        <img src="/logo/logo-header.png" alt="GrosGo" />
        <h1>Admin sign in</h1>
        <p>Manage products, categories and orders.</p>
        <form onSubmit={submit}>
          <label className="ad-field"><span className="ad-label">Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="admin@grosgo.com" required autoFocus /></label>
          <label className="ad-field"><span className="ad-label">Password</span><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="••••••••" required /></label>
          {err && <div className="ad-alert error">{err}</div>}
          <button className="ad-btn primary block" disabled={busy}>{busy && <Loader2 className="ad-spin" size={16} />}Sign in</button>
        </form>
        <a className="ad-back" href="/">← Back to the store</a>
      </div>
    </div>
  );
}

function Shell({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <div className="ad-shell">
      <aside className={`ad-side ${open ? "open" : ""}`}>
        <div className="ad-side-top">
          <img src="/logo/logo-header.png" alt="GrosGo" />
          <button className="ad-icon-btn ad-only-mobile" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <span className="ad-side-label">Manage</span>
        <nav>{NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `ad-nav ${isActive ? "on" : ""}`}><n.icon size={19} />{n.label}</NavLink>)}
        </nav>
        <div className="ad-side-foot">
          <NavLink to="/admin/settings" className={({ isActive }) => `ad-nav ${isActive ? "on" : ""}`}><Settings size={19} />Settings</NavLink>
          <a className="ad-nav" href="/" target="_blank" rel="noreferrer"><ExternalLink size={19} />View store</a>
          <button className="ad-nav" onClick={onLogout}><LogOut size={19} />Sign out</button>
        </div>
      </aside>
      {open && <div className="ad-scrim" onClick={() => setOpen(false)} />}
      <div className="ad-main">
        <header className="ad-top">
          <button className="ad-icon-btn ad-only-mobile" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <span className="ad-top-title">Admin panel</span>
          <div className="ad-user"><span className="ad-avatar">{user.name.slice(0, 1).toUpperCase()}</span><div><b>{user.name}</b><small>{user.email}</small></div></div>
        </header>
        <main className="ad-content">
          <Routes>
            <Route path="/admin" element={<Dashboard />} />
            <Route path="/admin/products" element={<Products />} />
            <Route path="/admin/categories" element={<Navigate to="/admin/collections" replace />} />
            <Route path="/admin/collections" element={<Collections />} />
            <Route path="/admin/deals" element={<Deals />} />
            <Route path="/admin/combos" element={<Combos />} />
            <Route path="/admin/orders/*" element={<OrderWorkspace />} />
            <Route path="/admin/customers/*" element={<Customers />} />
            <Route path="/admin/discounts" element={<Discounts />} />
            <Route path="/admin/analytics/*" element={<Analytics />} />
            <Route path="/admin/settings/*" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function AdminRoot() {
  const [state, setState] = useState("loading");
  const [user, setUser] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const out = () => { setAdminToken(null); setUser(null); setState("out"); };
    const onStorage = (event) => {
      if (event.key !== ADMIN_TOKEN_KEY) return;
      if (!event.newValue) { setUser(null); setState("out"); }
      else { setState("loading"); setAttempt((value) => value + 1); }
    };
    window.addEventListener(ADMIN_UNAUTH_EVENT, out);
    window.addEventListener("storage", onStorage);

    const token = getAdminToken();
    const sessionIsCurrent = () => active && getAdminToken() === token;
    if (token) {
      adminApi("/me").then(({ user: current }) => {
        if (!sessionIsCurrent()) return;
        if (current.role !== "admin") { out(); return; }
        setUser(current);
        setState("in");
      }).catch((error) => {
        if (!sessionIsCurrent()) return;
        if (error.status === 401 || error.status === 403) out();
        else setState("error");
      });
    } else {
      setState("out");
    }

    return () => {
      active = false;
      window.removeEventListener(ADMIN_UNAUTH_EVENT, out);
      window.removeEventListener("storage", onStorage);
    };
  }, [attempt]);
  useEffect(() => {
    if (state !== "error") return;
    const retry = window.setTimeout(() => setAttempt((value) => value + 1), 3000);
    return () => window.clearTimeout(retry);
  }, [state, attempt]);
  const logout = () => { setAdminToken(null); setUser(null); setState("out"); };

  return (
    <div className="ad-root">
      <ToastProvider>
        <BrowserRouter>
          {window.location.pathname === "/admin/accept-invite" ? <AcceptInvitation />
            : state === "loading" ? <div className="ad-boot"><Loader2 className="ad-spin" size={28} /></div>
            : state === "in" ? <Shell user={user} onLogout={logout} />
            : state === "error" ? <div className="ad-login"><div className="ad-login-card">
              <h1>Couldn’t restore your session</h1>
              <p>Waiting for the server. Your session will retry automatically.</p>
              <button className="ad-btn primary block" onClick={() => { setState("loading"); setAttempt((value) => value + 1); }}>Try again</button>
            </div></div>
            : <Login onDone={(u) => { setUser(u); setState("in"); }} />}
        </BrowserRouter>
      </ToastProvider>
    </div>
  );
}
