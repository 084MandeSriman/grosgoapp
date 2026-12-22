import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { pool } from "../src/db.js";
import { config } from "../src/config.js";
import { invitationMailer } from "../src/utils/admin-invitation.js";
import users from "../src/routes/admin-users.js";
import auth from "../src/routes/auth.js";

const post = (router, path) => router.stack.find(layer => layer.route?.path === path && layer.route.methods.post).route.stack[0].handle;

test("existing customers accept once with their own password and retain their account", async t => {
  config.adminInviteUrl = "https://admin.example.org";
  config.passwordReset.apiKey = "test";
  config.passwordReset.from = "test@example.org";
  let link;
  t.mock.method(invitationMailer, "deliver", async (email, subject, text) => {
    assert.equal(email, "user@example.org");
    const url = new URL(text.split("\n\n")[2]);
    assert.equal(url.origin + url.pathname, "https://admin.example.org/admin/accept-invite");
    const params = new URLSearchParams(url.hash.slice(1));
    link = { token: params.get("token"), existingCustomer: params.get("customer") === "1" };
  });
  const password = "Sample-Password1";
  const hash = await bcrypt.hash(password, 4);
  const user = { id: 12, role: "customer", is_active: 1, password_hash: hash };
  let pending, revoked = false, result;
  const res = { status() { return this; }, json(data) { result = data; } };
  const connection = {
    async beginTransaction() {}, async rollback() {}, async commit() {}, release() {},
    async query(sql, args) {
      if (sql.startsWith("SELECT id,")) return [[user]];
      if (sql.startsWith("INSERT INTO admin_user_invites")) {
        assert.equal(args[0], user.id);
        pending = args[1];
      } else if (sql.startsWith("DELETE FROM admin_user_invites")) {
        assert.ok(pending.equals(args[1]));
        pending = null;
        return [{ affectedRows: 1 }];
      } else if (sql.startsWith("UPDATE users SET role='admin'")) {
        assert.equal(args[0], user.id);
        user.role = "admin";
      } else if (sql.startsWith("INSERT INTO user_auth")) {
        assert.match(sql, /session_version=session_version\+1/);
        revoked = true;
      } else assert.match(sql, /^INSERT INTO admin_user_activity/);
      return [{}];
    },
  };
  t.mock.method(pool, "getConnection", async () => connection);
  t.mock.method(pool, "query", async (sql, [token]) => [pending?.equals(token) ? [{ user_id: user.id }] : []]);
  const invite = () => post(users, "/")({ user: { id: 1 }, body: { role: "admin", users: [{ email: "user@example.org" }] } }, res);
  user.is_active = 0;
  await assert.rejects(invite, /inactive/);
  user.is_active = 1;
  await invite();
  assert.equal(result.invites[0].sent, true);
  assert.equal(result.invites[0].token, undefined);
  assert.equal(link.existingCustomer, true);
  const accept = password => post(auth, "/auth/admin-invitation")({ body: { ...link, password } }, res);
  await assert.rejects(accept("wrong"), /current customer password/);
  assert.equal(user.role, "customer");
  await accept(password);
  assert.equal(user.role, "admin");
  assert.equal(user.password_hash, hash);
  assert.ok(revoked);
  await assert.rejects(accept(password), /expired/);
  await assert.rejects(invite, /already in Users/);
});

test("each recipient receives a separate link and failures are reported individually", async t => {
  config.adminInviteUrl = "https://admin.example.org";
  config.passwordReset.apiKey = "test";
  config.passwordReset.from = "test@example.org";
  const messages = [];
  t.mock.method(invitationMailer, "deliver", async (email, subject, text) => {
    messages.push({ email, text });
    if (email === "two@example.org") throw Error("offline");
  });
  const results = await invitationMailer.prepare().send([
    { email: "one@example.org", token: "first-token" },
    { email: "two@example.org", token: "second-token", existingCustomer: true },
  ]);
  assert.deepEqual(results.map(row => row.sent), [true, false]);
  assert.match(messages[0].text, /#token=first-token\n/);
  assert.doesNotMatch(messages[0].text, /second-token|customer=1/);
  assert.match(messages[1].text, /#token=second-token&customer=1/);
  assert.doesNotMatch(JSON.stringify(results), /token/);
});

test("local admin invitations use the Brevo email API and include the acceptance URL", async t => {
  config.adminInviteUrl = "http://localhost:5173/admin";
  config.isProd = false;
  process.env.BREVO_API_KEY = "xkeysib-test";
  process.env.BREVO_FROM_EMAIL = "sender@example.org";
  process.env.BREVO_SMTP_KEY = "xsmtpsib-test";
  process.env.BREVO_SMTP_USER = "test";
  t.mock.method(pool, "query", async () => [[]]);
  let request;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    request = { url, body: JSON.parse(options.body) };
    return { ok: true, json: async () => ({ messageId: "mock" }) };
  });
  const [result] = await invitationMailer.prepare().send([{ email: "example@example.org", token: "test-link", existingCustomer: true }]);
  assert.equal(result.sent, true);
  assert.equal(result.localOnly, true);
  assert.equal(request.url, "https://api.brevo.com/v3/smtp/email");
  assert.deepEqual(request.body.to, [{ email: "example@example.org" }]);
  assert.ok(request.body.textContent.includes("http://localhost:5173/admin/accept-invite#token=test-link&customer=1"));
});
