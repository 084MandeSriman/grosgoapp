import { storefrontSettings } from "../data/storeSettings.js";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { isProductPath } from "../utils/helpers.js";
import AuthLayout from "./AuthLayout.jsx";

export default function LoginPage({ onLogin }) {
  const [identifier, setIdentifier] = useState("");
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
    if (!identifier.trim()) er.identifier = "Enter your email address or mobile number.";
    if (!password) er.password = "Please enter your password.";
    setErrors(er); setFormError("");
    if (Object.keys(er).length) { setShake((s) => s + 1); return; }
    setBusy(true);
    try { await onLogin(identifier.trim(), password); navigate(from, { replace: true }); }
    catch (err) { setFormError(err.message || "Could not sign in."); setShake((s) => s + 1); }
    setBusy(false);
  };

  return (
    <AuthLayout>
      <form className="al-form" onSubmit={submit} noValidate>
        {location.state?.passwordReset && <p className="al-sub" role="status">Password updated. Sign in with your new password.</p>}
        {formError && <div key={shake} role="alert" className="al-formerr">{formError}</div>}

        <label className="al-label al-i" style={i(3)}><span className="auth-caption">Email address or mobile number</span>
          <div className={`al-field ${errors.identifier ? "invalid" : ""}`}><Mail size={18} />
            <input inputMode="email" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Email or mobile number" autoComplete="username" autoCapitalize="none" />
          </div>
          {errors.identifier && <small className="al-err">{errors.identifier}</small>}
        </label>

        <label className="al-label al-i" style={i(4)}><span className="auth-caption">Password</span>
          <div className={`al-field ${errors.password ? "invalid" : ""}`}><LockKeyhole size={18} />
            <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" autoComplete="current-password" />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </div>
          {errors.password && <small className="al-err">{errors.password}</small>}
        </label>

        <Link className="al-forgot al-i" style={i(5)} to="/forgot-password">Forgot password?</Link>
        <button className="al-btn primary al-i" style={i(6)} type="submit" disabled={busy}>{busy ? "Signing in…" : "Log in"} <ArrowRight size={17} /></button>
        {storefrontSettings.accounts.registration && <p className="al-signup-signin al-i" style={i(7)}>New to GrosGo? <Link to="/create-account">Sign up</Link></p>}
      </form>
    </AuthLayout>
  );
}
