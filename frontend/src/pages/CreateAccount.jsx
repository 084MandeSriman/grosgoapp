import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, Mail, Phone, UserRound, X } from "lucide-react";
import { img, hideBroken } from "../utils/helpers.js";
import { PW_RULES, pwMissing, pwMessage } from "../utils/password.js";
import "../auth.css";

export default function CreateAccount({ onLogin }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const i = (n) => ({ "--i": n });
  const typing = password.length > 0 || tried;

  const submit = async (e) => {
    e.preventDefault();
    setTried(true);
    const er = {};
    if (name.trim().length < 2) er.name = "Please enter your full name (at least 2 letters).";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) er.email = "Please enter a valid email address.";
    if (!phone.trim()) er.phone = "Please enter your mobile number.";
    if (pwMissing(password).length) er.password = pwMessage(password);
    setErrors(er); setFormError("");
    if (Object.keys(er).length) { setShake((s) => s + 1); setFormError("Please fix the highlighted details to create your account."); return; }
    setBusy(true);
    try { await onLogin(name.trim(), email.trim(), phone.trim(), password); navigate("/", { replace: true }); }
    catch (err) { setFormError(err.message || "Could not create the account."); setShake((s) => s + 1); }
    setBusy(false);
  };

  return (
    <div className="al al-signup">
      <div className="al-art">
        <img src={img("photo-1540420773420-3366772f4999", 1000)} alt="" onError={hideBroken} />
        <div className="al-art-text">
          <span>A fresh start</span>
          <h2>Make room for <em>good things.</em></h2>
        </div>
      </div>

      <form className="al-form" onSubmit={submit} noValidate>
        <img className="al-logo al-i" style={i(0)} src="/logo/logo-header.png" alt="GrosGo" draggable="false" />
        <h1 className="al-i" style={i(1)}>Create your account</h1>
        <p className="al-sub al-i" style={i(2)}>A smoother shop starts here</p>
        {formError && <div key={shake} className="al-formerr">{formError}</div>}

        <label className="al-label al-i" style={i(3)}>Full name
          <div className={`al-field ${errors.name ? "invalid" : ""}`}><UserRound size={18} />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
          </div>
          {errors.name && <small className="al-err">{errors.name}</small>}
        </label>

        <label className="al-label al-i" style={i(4)}>Email address
          <div className={`al-field ${errors.email ? "invalid" : ""}`}><Mail size={18} />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
          </div>
          {errors.email && <small className="al-err">{errors.email}</small>}
        </label>

        <label className="al-label al-i" style={i(5)}>Mobile number
          <div className={`al-field ${errors.phone ? "invalid" : ""}`}><Phone size={18} />
            <input type="tel" name="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+44 7700 900123" autoComplete="tel" maxLength={40} required aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "signup-phone-error" : undefined} />
          </div>
          {errors.phone && <small id="signup-phone-error" className="al-err">{errors.phone}</small>}
        </label>

        <label className="al-label al-i" style={i(6)}>Create password
          <div className={`al-field ${errors.password ? "invalid" : ""}`}><LockKeyhole size={18} />
            <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a strong password" autoComplete="new-password" />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </div>
        </label>

        <ul className="pw-rules al-i" style={i(7)} aria-live="polite">
          {PW_RULES.map((r) => {
            const ok = r.test(password);
            const state = !typing ? "idle" : ok ? "ok" : "bad";
            return <li key={r.id} className={`pw-rule ${state}`}><span className="pw-ico">{state === "ok" ? <Check size={12} /> : state === "bad" ? <X size={12} /> : null}</span>{r.label}</li>;
          })}
        </ul>

        <button className="al-btn primary al-i" style={i(8)} type="submit" disabled={busy}>{busy ? "Creating…" : "Create account"} <ArrowRight size={17} /></button>
        <p className="al-signup-signin al-i" style={i(9)}>Already have an account? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}  
