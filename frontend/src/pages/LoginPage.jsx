import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Phone } from "lucide-react";
import { img, hideBroken, isProductPath } from "../utils/helpers.js";
import PasswordInput from "../components/ui/PasswordInput.jsx";
import "../auth.css";

export default function LoginPage({ onLogin }) {
  const [mobile, setMobile] = useState(false);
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
    else if (!mobile && !/^\S+@\S+\.\S+$/.test(identifier.trim())) er.identifier = "Enter a valid email address.";
    if (!password) er.password = "Please enter your password.";
    setErrors(er); setFormError("");
    if (Object.keys(er).length) { setShake((s) => s + 1); return; }
    setBusy(true);
    try { await onLogin(identifier.trim(), password); navigate(from, { replace: true }); }
    catch (err) { setFormError(err.message || "Could not sign in."); setShake((s) => s + 1); }
    setBusy(false);
  };

  return (
    <div className="al">
      <div className="al-art">
        <img src={img("photo-1542838132-92c53300491e", 1000)} alt="" onError={hideBroken} />
      </div>

      <form className="al-form" onSubmit={submit} noValidate>
        <img className="al-logo al-i" style={i(0)} src="/logo/logo-header.png" alt="GrosGo" draggable="false" />
        <h1 className="al-i" style={i(1)}>Sign in</h1>
        {location.state?.passwordReset && <p className="al-sub al-i" style={i(2)} role="status">Password updated. Sign in with your new password.</p>}
        {formError && <div key={shake} className="al-formerr">{formError}</div>}

        <div className="al-method al-i" style={i(2)} role="group" aria-label="Sign-in method">
          {["Email", "Mobile number"].map((label, index) => (
            <button key={label} type="button" aria-pressed={mobile === Boolean(index)} onClick={() => {
              if (mobile === Boolean(index)) return;
              setMobile(Boolean(index));
              setIdentifier("");
              setErrors({});
              setFormError("");
            }}>{label}</button>
          ))}
        </div>

        <label className="al-label al-i" style={i(3)}>{mobile ? "Mobile number" : "Email address"}
          <div className={`al-field ${errors.identifier ? "invalid" : ""}`}>{mobile ? <Phone size={18} /> : <Mail size={18} />}
            <input key={mobile ? "phone" : "email"} type={mobile ? "tel" : "email"} name="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder={mobile ? "+44 7700 900123" : "you@example.com"} autoComplete="username" autoCapitalize="none" />
          </div>
          {errors.identifier && <small className="al-err">{errors.identifier}</small>}
        </label>

        <label className="al-label al-i" style={i(4)}>Password
          <div className={`al-field ${errors.password ? "invalid" : ""}`}><LockKeyhole size={18} />
            <PasswordInput show={show} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </div>
          {errors.password && <small className="al-err">{errors.password}</small>}
        </label>

        <Link className="al-forgot al-i" style={i(5)} to="/forgot-password">Forgot password?</Link>
        <button className="al-btn primary al-i" style={i(6)} type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"} <ArrowRight size={17} /></button>
        <Link className="al-btn ghost al-i" style={i(7)} to="/create-account">Create an account</Link>
      </form>
    </div>
  );
}
