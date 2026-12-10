import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { img, hideBroken, isProductPath } from "../utils/helpers.js";
import "../auth.css";

export default function LoginPage({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const from = isProductPath(location.pathname) ? location.pathname : location.state?.from || "/";
  const i = (n) => ({ "--i": n });

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) er.email = "Please enter a valid email address.";
    if (!password) er.password = "Please enter your password.";
    setErrors(er); setFormError("");
    if (Object.keys(er).length) { setShake((s) => s + 1); return; }
    setBusy(true);
    try { await onLogin(email.trim(), password); navigate(from, { replace: true }); }
    catch (err) { setFormError(err.message || "Could not sign in."); setShake((s) => s + 1); }
    setBusy(false);
  };

  return (
    <div className="al">
      <div className="al-art">
        <img src={img("photo-1542838132-92c53300491e", 1000)} alt="" onError={hideBroken} />
        <div className="al-art-text">
          <span>Welcome to GrosGo</span>
          <h2>Your kitchen, <em>closer to home.</em></h2>
        </div>
      </div>

      <form className="al-form" onSubmit={submit} noValidate>
        <img className="al-logo al-i" style={i(0)} src="/logo/logo-header.png" alt="GrosGo" draggable="false" />
        <h1 className="al-i" style={i(1)}>Welcome back</h1>
        <p className="al-sub al-i" style={i(2)}>Sign in to continue shopping</p>
        {formError && <div key={shake} className="al-formerr">{formError}</div>}

        <label className="al-label al-i" style={i(3)}>Email address
          <div className={`al-field ${errors.email ? "invalid" : ""}`}><Mail size={18} />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
          </div>
          {errors.email && <small className="al-err">{errors.email}</small>}
        </label>

        <label className="al-label al-i" style={i(4)}>Password
          <div className={`al-field ${errors.password ? "invalid" : ""}`}><LockKeyhole size={18} />
            <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </div>
          {errors.password && <small className="al-err">{errors.password}</small>}
        </label>

        <button className="al-btn primary al-i" style={i(5)} type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"} <ArrowRight size={17} /></button>
        <div className="al-or al-i" style={i(6)}>New to GrosGo?</div>
        <Link className="al-btn ghost al-i" style={i(7)} to="/create-account">Create an account</Link>
      </form>
    </div>
  );
}
