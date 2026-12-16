import { Router } from "express";
import { config } from "../config.js";
import { query } from "../db.js";
import { notFound } from "../utils/http.js";
import { readSetting, settingSections, storeSettings } from "../utils/store-settings.js";
import adminUsers from "./admin-users.js";
import adminShipping from "./admin-shipping.js";
import { loadShipping } from "../utils/shipping-store.js";
import { stripeSetup } from "../utils/stripe.js";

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
    resetEmailConfigured: Boolean(config.passwordReset.apiKey && config.passwordReset.from),
  } });
});

r.get("/locations", async (_req, res) => {
  const { config } = await loadShipping();
  const locations = Object.fromEntries(config.locations.map(({ id, name }) => [id, name]));
  res.set("Cache-Control", "no-store");
  res.json({ locations });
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
