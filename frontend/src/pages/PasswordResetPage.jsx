import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, LockKeyhole, Mail, MailCheck } from "lucide-react";
import { api } from "../api.js";
import { pwMissing, pwMessage } from "../utils/password.js";
import PasswordInput from "../components/ui/PasswordInput.jsx";
import AuthLayout from "./AuthLayout.jsx";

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
    <AuthLayout
      title={sent ? "Check your inbox" : reset ? "Set a new password" : "Forgot your password?"}
      subtitle={sent ? "Look for an email from GrosGo." : reset ? "Choose a new password for your account." : "Enter your email to get a reset link."}
      badge={sent ? <MailCheck /> : reset ? <LockKeyhole /> : <Mail />}
    >
      <form className="al-form" onSubmit={submit}>
        {sent ? (
          <p className="al-sub" role="status">If an account matches that email address, a password reset link will arrive shortly.</p>
        ) : reset && !token ? (
          <p className="al-sub">This reset link is incomplete. <Link className="al-forgot" to="/forgot-password">Request a new link</Link></p>
        ) : (
          <>
            {reset ? (
              <>
                <label className="al-label al-i"><span className="auth-caption">New password</span>
                  <div className="al-field"><LockKeyhole size={18} /><PasswordInput autoComplete="new-password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
                </label>
                <label className="al-label al-i"><span className="auth-caption">Confirm new password</span>
                  <div className="al-field"><LockKeyhole size={18} /><PasswordInput autoComplete="new-password" placeholder="Confirm new password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required /></div>
                </label>
              </>
            ) : (
              <label className="al-label al-i"><span className="auth-caption">Email address</span>
                <div className="al-field"><Mail size={18} /><input type="email" placeholder="Email address" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              </label>
            )}
            {error && <div className="al-formerr" role="alert">{error}{reset && <p><Link className="al-forgot" to="/forgot-password">Request a new link</Link></p>}</div>}
            <button className="al-btn primary al-i" type="submit" disabled={busy}>
              {busy ? "Please wait…" : reset ? "Reset password" : "Send reset link"} <ArrowRight size={17} />
            </button>
          </>
        )}
        <Link className="auth-return al-i" to="/login">Back to sign in</Link>
      </form>
    </AuthLayout>
  );
}
