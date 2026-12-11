import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { api } from "../api.js";
import { pwMissing, pwMessage } from "../utils/password.js";
import PasswordInput from "../components/ui/PasswordInput.jsx";
import "../auth.css";

export default function PasswordResetPage({ reset, onReset }) {
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get("token");
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (reset && pwMissing(password).length) return setError(pwMessage(password));
    if (reset && password !== confirmation) return setError("Your passwords do not match.");
    setBusy(true);
    try {
      await api(reset ? "/auth/reset-password" : "/auth/forgot-password", {
        method: "POST",
        body: reset ? { token, password } : { email: email.trim() },
      });
      if (reset) {
        onReset();
        navigate("/login", { replace: true, state: { passwordReset: true } });
      } else {
        setSent(true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="al-reset">
      <form className="al-form" onSubmit={submit}>
        <img className="al-logo" src="/logo/logo-header.png" alt="GrosGo" />
        <h1>{reset ? "Set a new password" : "Forgot your password?"}</h1>
        {sent ? (
          <p className="al-sub" role="status">If an account matches that email address, a password reset link will arrive shortly.</p>
        ) : reset && !token ? (
          <p className="al-sub">This reset link is incomplete. <Link className="al-forgot" to="/forgot-password">Request a new link</Link></p>
        ) : (
          <>
            <p className="al-sub">{reset ? "Choose a new password for your GrosGo account." : "Enter your account email and we’ll send you a reset link."}</p>
            {reset ? (
              <>
                <label className="al-label">New password
                  <div className="al-field"><LockKeyhole size={18} /><PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
                </label>
                <label className="al-label">Confirm new password
                  <div className="al-field"><LockKeyhole size={18} /><PasswordInput autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required /></div>
                </label>
              </>
            ) : (
              <label className="al-label">Email address
                <div className="al-field"><Mail size={18} /><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              </label>
            )}
            {error && <div className="al-formerr" role="alert">{error}{reset && <p><Link className="al-forgot" to="/forgot-password">Request a new link</Link></p>}</div>}
            <button className="al-btn primary" type="submit" disabled={busy}>
              {busy ? "Please wait…" : reset ? "Reset password" : "Send reset link"} <ArrowRight size={17} />
            </button>
          </>
        )}
        <Link className="al-reset-back al-forgot" to="/login">Back to sign in</Link>
      </form>
    </div>
  );
}
