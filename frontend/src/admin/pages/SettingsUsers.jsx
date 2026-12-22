import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { adminApi } from "../../api.js";

const base = "/admin/settings/users";
const endpoint = "/admin/settings/users";
const columns = ["name", "email", "phone", "role", "status"];

function importRows(text) {
  const rows = [];
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\r|\n|$)/gy;
  text = text.replace(/^\uFEFF/, "").trimEnd();
  let row = [];
  while (field.lastIndex < text.length) {
    const match = field.exec(text);
    if (!match) throw Error("The CSV contains an invalid field.");
    row.push((match[1]?.replace(/""/g, '"') ?? match[2]).trim());
    if (match[3] !== ",") {
      if (row.some(Boolean)) rows.push(row);
      row = [];
    }
  }
  if (row.length) rows.push([...row, ""]);
  const header = rows.shift()?.map((name) => name.toLowerCase()) || [];
  if (!header.includes("email") || !rows.length) throw Error("Use a CSV with an email column and at least one user.");
  return rows.map((entry) => Object.fromEntries(["name", "email", "phone"].map((key) =>
    [key, (entry[header.indexOf(key)] || "").replace(/^'(?=\s*[=+@-])/, "")])));
}

function exportRows(users) {
  const escape = (value) => {
    const text = String(value ?? "");
    return '"' + (/^[\s]*[=+@-]/.test(text) ? "'" : "") + text.replace(/"/g, '""') + '"';
  };
  const text = [columns.join(","), ...users.map((user) => columns.map((key) => escape(user[key])).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "grosgo-admin-users.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function InvitationResults({ invites }) {
  if (!invites.length) return null;
  return <section className="ad-users-box" role="status">
    <h3>Invitation emails</h3>
    {invites.map(({ email, sent, reason }) => <p key={email}><strong>{email}</strong> &mdash; {sent ? "Sent" : reason || "Sending failed"}</p>)}
    <p>Each link expires in 72 hours and can be used once.</p>
    {invites.some(item => item.localOnly) && <p role="alert">Open the link on the computer running GrosGo at localhost:5173.</p>}
    {invites.some(item => !item.sent) && <p role="alert">Open the recipient in <Link to={base}>Users</Link> and choose Resend invitation to retry.</p>}
  </section>;
}

function InviteForm({ importing }) {
  const [emails, setEmails] = useState("");
  const [records, setRecords] = useState([]);
  const [assigned, setAssigned] = useState(false);
  const [invites, setInvites] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function readFile(event) {
    setRecords([]);
    setError("");
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 100_000) throw Error("Choose a CSV smaller than 100 KB.");
      setRecords(importRows(await file.text()));
    } catch (failure) { setError(failure.message); }
  }
  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const users = importing ? records : emails.split(/[\s,;]+/).filter(Boolean).map((email) => ({ email }));
      const data = await adminApi(endpoint, { method: "POST", body: { users, role: "admin" } });
      setInvites(data.invites);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <>
    <Link to={base}>← Users</Link>
    <h2>{importing ? "Import users" : "Add users"}</h2>
    {invites.length ? <InvitationResults invites={invites} /> : <form onSubmit={submit} className="ad-users-stack">
      <section className="ad-users-box">
        <h3>User details</h3><p>Admin user</p>
        {importing ? <><label className="ad-field"><span className="ad-label">CSV file</span><input type="file" accept=".csv,text/csv" onChange={readFile} required /></label>
          <p>Use the email column and optional name and phone columns. {records.length > 0 && `${records.length} users ready.`}</p></>
          : <label className="ad-field"><span className="ad-label">Emails</span><textarea rows={3} required value={emails} onChange={(event) => setEmails(event.target.value)} placeholder="One email per line" /></label>}
      </section>
      <section className="ad-users-box"><h3>Secure sign-in</h3><p>Each recipient gets a private invitation link by email. Existing customers accept with their current password and keep their orders. New users set a password. Creating another invitation replaces the previous link.</p></section>
      <section className="ad-users-box"><h3>Roles</h3><label><input type="checkbox" checked={assigned} onChange={(event) => setAssigned(event.target.checked)} /> Assign Administrator role</label></section>
      {error && <p role="alert">{error}</p>}
      <div><button className="ad-btn primary" disabled={busy || !assigned || (importing && !records.length)}>{busy ? "Sending..." : "Send invitations"}</button></div>
    </form>}
  </>;
}

function UserList({ data }) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState([]);
  const visible = data.users.filter(({ name, email }) => `${name} ${email}`.toLowerCase().includes(search.trim().toLowerCase()));
  const toggle = (id) => setSelected((ids) => ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]);
  return <>
    <div className="ad-users-head"><h2>Users</h2><div>
      <button className="ad-btn" disabled={!data.users.length} onClick={() => exportRows(selected.length ? data.users.filter(({ id }) => selected.includes(id)) : visible)}>Export</button>
      <Link className="ad-btn" to={base + "/import"}>Import</Link>
      <Link className="ad-btn primary" to={base + "/add"}>Add users</Link>
    </div></div>
    <label className="ad-field"><span className="ad-label">Search users</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    <div className="ad-users-table"><table><thead><tr>
      <th><input type="checkbox" aria-label="Select visible users" checked={visible.length > 0 && visible.every(({ id }) => selected.includes(id))}
        onChange={(event) => setSelected(event.target.checked ? [...new Set([...selected, ...visible.map(({ id }) => id)])] : selected.filter((id) => !visible.some((user) => user.id === id)))} /></th>
      <th>User</th><th>Status</th><th>Role</th></tr></thead><tbody>
      {visible.map((user) => <tr key={user.id}><td><input type="checkbox" aria-label={`Select ${user.email}`} checked={selected.includes(user.id)} onChange={() => toggle(user.id)} /></td>
        <td><Link to={`${base}/${user.id}`}><strong>{user.name}</strong></Link><small>{user.email}</small></td>
        <td><span className={user.active ? "ad-users-active" : ""}>{user.status}</span></td><td>{user.role === "customer" ? "Customer" : "Administrator"}</td>
      </tr>)}
      {!visible.length && <tr><td colSpan={4}>No matching users.</td></tr>}
    </tbody></table></div>
  </>;
}

function UserDetail({ data, reload, showAll, setShowAll, locations }) {
  const { user, activity, viewerId } = data;
  const [profile, setProfile] = useState({ name: user.name, phone: user.phone });
  const [invites, setInvites] = useState([]);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const self = String(viewerId) === String(user.id);
  async function update(action) {
    if (action === "deactivate" && !window.confirm(`Deactivate access for ${user.email}?`)) return;
    setBusy(true);
    setFeedback("");
    try {
      const response = await adminApi(endpoint + "/" + user.id, { method: "PATCH", body: { ...profile, email: user.email, action } });
      if (response.cancelled) { navigate(base); return; }
      if (action === "invite") setInvites([response]);
      else setInvites([]);
      setFeedback(action === "invite" ? "" : "Saved.");
      if (action === "revoke" && self) { window.location.assign("/admin"); return; }
      reload();
    } catch (failure) { setFeedback(failure.message); }
    finally { setBusy(false); }
  }
  return <div className="ad-users-stack">
    <Link to={base}>← Users</Link>
    <div><h2>{user.email}</h2><span className={user.active ? "ad-users-active" : ""}>{user.status}</span></div>
    {user.role === "customer" ? <section className="ad-users-box">
      <h3>Administrator invitation</h3>
      <p>This customer has no admin access until they accept the invitation.</p>
      <div className="ad-settings-actions">
        <button className="ad-btn" disabled={busy} onClick={() => update("invite")}>Resend invitation</button>
        <button className="ad-btn" disabled={busy} onClick={() => update("cancel")}>Cancel invitation</button>
      </div>
      {feedback && <p role="status">{feedback}</p>}
    </section> : <>
    <form className="ad-users-box" onSubmit={(event) => { event.preventDefault(); update("profile"); }}>
      <h3>User details</h3>
      <label className="ad-field"><span className="ad-label">Name</span><input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} maxLength={120} required /></label>
      <label className="ad-field"><span className="ad-label">Email</span><input value={user.email} readOnly /></label>
      <label className="ad-field"><span className="ad-label">Phone</span><input type="tel" value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} maxLength={40} /></label>
      <button className="ad-btn primary" disabled={busy}>Save details</button>
    </form>
    <section className="ad-users-box"><h3>Roles</h3><p>Administrator · Full admin access</p></section>
    <section className="ad-users-box"><h3>Inventory locations</h3><p>{Object.values(locations).join(" · ")}</p></section>
    <section className="ad-users-box"><h3>Account security</h3>
      <div className="ad-settings-actions">
        {user.active ? <><button className="ad-btn" disabled={busy} onClick={() => update("revoke")}>Revoke sessions</button>
          {!self && <button className="ad-btn" disabled={busy} onClick={() => update("deactivate")}>Deactivate access</button>}</>
          : <button className="ad-btn" disabled={busy} onClick={() => update("invite")}>Resend invitation</button>}
      </div>
      {feedback && <p role="status">{feedback}</p>}
    </section>
    </>}
    <InvitationResults invites={invites} />
    <section className="ad-users-box"><div className="ad-users-head"><h3>Recent activity</h3>
      <button className="ad-btn" onClick={() => setShowAll(!showAll)}>{showAll ? "Show recent" : "Show more activity"}</button></div>
      <div className="ad-users-table"><table><thead><tr><th>Date (UTC)</th><th>Change</th><th>By</th></tr></thead><tbody>
        {activity.map((entry) => <tr key={entry.id}><td>{new Date(entry.date).toLocaleString("en-GB", { timeZone: "UTC" })}</td><td>{entry.action}</td><td>{entry.actor || "—"}</td></tr>)}
        {!activity.length && <tr><td colSpan={3}>No activity recorded yet.</td></tr>}
      </tbody></table></div>
    </section>
    <div><button className="ad-btn" onClick={() => navigate(base)}>Back to users</button></div>
  </div>;
}

export default function SettingsUsers({ page, locations }) {
  const detail = /^\d+$/.test(page);
  const list = !page;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [all, setShowAll] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = () => setAttempt((value) => value + 1);
  useEffect(() => {
    if (!list && !detail) return;
    let active = true;
    setError("");
    adminApi(detail ? `${endpoint}/${page}?all=${Number(all)}` : endpoint)
      .then((value) => { if (active) setData(value); }).catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [page, all, attempt, list, detail]);
  if (page === "add" || page === "import") return <InviteForm importing={page === "import"} />;
  if (page === "roles") return <><h2>Roles</h2><div className="ad-users-box"><h3>Administrator</h3><p>Manages the GrosGo storefront, orders, customers, and admin settings.</p></div></>;
  if (page === "security") return <><h2>Security</h2><div className="ad-users-box"><h3>Admin account access</h3><p>Invite links expire after 72 hours. Open a user profile to revoke sessions, deactivate access, or review recent activity.</p><Link to={base}>Manage users</Link></div></>;
  if (error) return <div role="alert"><p>{error}</p><button className="ad-btn" onClick={reload}>Try again</button></div>;
  if (!data) return <p role="status">Loading users…</p>;
  return detail ? <UserDetail data={data} reload={reload} showAll={all} setShowAll={setShowAll} locations={locations} /> : <UserList data={data} />;
}
