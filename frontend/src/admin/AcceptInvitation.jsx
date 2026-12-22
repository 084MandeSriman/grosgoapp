import { useState } from "react";
import { api } from "../api.js";

export default function AcceptInvitation() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token"));
  const [existingCustomer] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("customer") === "1");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  async function accept(event) {
    event.preventDefault();
    if (!existingCustomer && password !== confirmation) { setError("The passwords must match."); return; }
    setError("");
    setBusy(true);
    try {
      await api("/auth/admin-invitation", { auth: false, method: "POST", body: { token, password, existingCustomer } });
      window.history.replaceState(null, "", window.location.pathname);
      setDone(true);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <main className="ad-login"><div className="ad-login-card">
    <img src="/logo/logo-header.png" alt="GrosGo" />
    <h1>Accept admin invitation</h1>
    {done ? <p>Administrator access is active. Sign in with your email and password.</p> : !token ? <p>Open the invitation link shared by your administrator.</p> :
      <form onSubmit={accept}>
        {existingCustomer ? <>
          <p>Enter your current GrosGo password to become an administrator. You will be signed out of existing sessions. Your orders and password stay the same.</p>
          <label className="ad-field"><span className="ad-label">Current password</span>
            <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
          </label>
        </> : <>
        <p>Choose a password with at least eight characters, including upper- and lowercase letters, a number, and a special character.</p>
        <label className="ad-field"><span className="ad-label">New password</span><input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} /></label>
        <label className="ad-field"><span className="ad-label">Confirm password</span><input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>
        </>}
        {error && <div className="ad-alert error" role="alert">{error}</div>}
        <button className="ad-btn primary block" disabled={busy}>{busy ? "Activating…" : "Accept invitation"}</button>
      </form>}
    <a className="ad-back" href="/admin">Go to admin sign in</a>
  </div></main>;
}
