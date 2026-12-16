import { useState } from "react";
import { api } from "../api.js";

export default function AcceptInvitation() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token"));
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  async function accept(event) {
    event.preventDefault();
    if (password !== confirmation) { setError("The passwords must match."); return; }
    setError("");
    setBusy(true);
    try {
      await api("/auth/admin-invitation", { auth: false, method: "POST", body: { token, password } });
      window.history.replaceState(null, "", window.location.pathname);
      setDone(true);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <main className="ad-login"><div className="ad-login-card">
    <img src="/logo/logo-header.png" alt="GrosGo" />
    <h1>Accept admin invitation</h1>
    {done ? <p>Your account is ready.</p> : !token ? <p>Open the invitation link shared by your administrator.</p> :
      <form onSubmit={accept}>
        <p>Choose a password with at least eight characters, including upper- and lowercase letters, a number, and a special character.</p>
        <label className="ad-field"><span className="ad-label">New password</span><input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} /></label>
        <label className="ad-field"><span className="ad-label">Confirm password</span><input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>
        {error && <div className="ad-alert error" role="alert">{error}</div>}
        <button className="ad-btn primary block" disabled={busy}>{busy ? "Activating…" : "Activate account"}</button>
      </form>}
    <a className="ad-back" href="/admin">Go to admin sign in</a>
  </div></main>;
}
