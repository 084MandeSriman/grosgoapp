import { Router } from "express";
import { config } from "../config.js";
import { query, withTransaction } from "../db.js";
import { notFound } from "../utils/http.js";
import { mergeStoreAddress, readSetting, settingSections, storeSettings } from "../utils/store-settings.js";
import adminUsers from "./admin-users.js";
import adminShipping from "./admin-shipping.js";
import { loadShipping } from "../utils/shipping-store.js";
import { stripeSetup } from "../utils/stripe.js";
import { resetEmailConfigured } from "../utils/password-reset.js";
import { brevoSettings } from "../utils/brevo.js";
import { orderNotificationSwitches } from "../utils/order-notifications.js";

const r = Router();
r.use("/users", adminUsers);
r.use("/shipping", adminShipping);

r.get("/", async (_req, res) => {
  const [settings, shipping] = await Promise.all([storeSettings(), loadShipping()]);
  settings.locations = Object.fromEntries(shipping.config.locations.map(({ id, name }) => [id, name]));
  res.set("Cache-Control", "no-store");
  res.json({ settings, integrations: {
    stripeTestReady: stripeSetup().ready,
    currency: "GBP", language: "English", timezone: "UTC",
    origins: config.clientUrls,
    resetEmailConfigured: resetEmailConfigured(),
    brevoEmailConfigured: brevoSettings().emailReady,
    brevoSmsConfigured: brevoSettings().smsReady,
  } });
});

r.get("/locations", async (_req, res) => {
  const { config } = await loadShipping();
  const locations = Object.fromEntries(config.locations.map(({ id, name }) => [id, name]));
  res.set("Cache-Control", "no-store");
  res.json({ locations });
});

r.get("/notifications", async (_req, res) => {
  const changes = await query(`SELECT n.id,o.number,n.event_name AS event,n.channel,n.state,n.attempts,n.updated_at AS updatedAt
    FROM order_notification_outbox n JOIN orders o ON o.id=n.order_id ORDER BY n.id DESC LIMIT 30`);
  res.set("Cache-Control", "no-store").json({ changes, enabled: orderNotificationSwitches() });
});

async function updateGeneral(change) {
  return withTransaction(async conn => {
    await conn.query("INSERT IGNORE INTO store_settings (section,value) VALUES ('general','{}')");
    const { general } = await storeSettings(["general"], (sql, params) => conn.query(sql + " FOR UPDATE", params));
    const value = change(general);
    await conn.query("UPDATE store_settings SET value=? WHERE section='general'", [JSON.stringify(value)]);
    return value;
  });
}

r.put("/general/store-address", async (req, res) => {
  const value = await updateGeneral(current => mergeStoreAddress(current, req.body));
  res.json({ value });
});

r.put("/general", async (req, res) => {
  const data = readSetting("general", req.body);
  const value = await updateGeneral(current => {
    // Address edits are saved separately, including when this form was opened earlier.
    for (const key of Object.keys(current)) {
      if (key.startsWith("store")) data[key] = current[key];
    }
    data.storeAddressName = data.businessName;
    data.storeCountry = data.businessCountry;
    return data;
  });
  res.json({ value });
});

r.put("/:section", async (req, res) => {
  const { section } = req.params;
  if (!settingSections.includes(section)) throw notFound("Settings section not found.");
  const value = readSetting(section, req.body);
  await query("INSERT INTO store_settings (section,value) VALUES (?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)",
    [section, JSON.stringify(value)]);
  res.json({ value });
});

export default r;
