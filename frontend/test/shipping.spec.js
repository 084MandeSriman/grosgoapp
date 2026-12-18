import { test, expect } from "@playwright/test";

const general = { id: "general", name: "General", items: [], groups: [] };
const sampleProfile = { id: "sample", name: "Shipping UI test profile", items: [], groups: [] };
const fixture = {
  version: 0, productCounts: { general: 21, sample: 0 }, collections: [],
  countries: { GB: "United Kingdom" }, subdivisions: { GB: { ENG: "England", SCT: "Scotland" } },
  reference: { name: "Evri Only Groceries", zone: "Europe", origin: { name: "GrosGo Sutton" }, inactive: {}, express: { name: "Express", price: 6.99, min: 1, max: 3 }, calculated: { provider: "DPD UK" } },
  capabilities: { carrier: false, geocoding: false },
  config: {
    enabled: false, defaultLocation: "sutton", markets: ["GB"], profiles: [general, sampleProfile],
    locations: [
      { id: "sutton", name: "GrosGo Sutton", address: "", country: "GB", active: true, online: true },
      { id: "shop", name: "Shop location", address: "", country: "GB", active: false, online: false },
    ],
    packages: [], variantPackages: {}, calendar: { min: 0, max: 1, days: [1, 2, 3, 4, 5], timeZone: "Europe/London", cutoff: "15:00", holidays: [], source: "manual" },
    integrations: { carrier: false, geocoding: false },
  },
};

async function open(page, { conflict = false } = {}) {
  let data = structuredClone(fixture);
  await page.addInitScript(() => localStorage.setItem("grosgo-admin-token", "shipping-browser-test"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/me")) return route.fulfill({ json: { user: { role: "admin", name: "Test admin", email: "shipping@example.invalid" } } });
    if (url.pathname.endsWith("/admin/settings")) return route.fulfill({ json: { settings: { shipping: { fee: 2.5, freeFrom: 35, deliverySlots: ["Tomorrow"] } } } });
    if (url.pathname.endsWith("/admin/settings/shipping/products")) {
      if (url.searchParams.get("all") === "1") {
        const products = [{ id: 1, name: "Apples", sku: "APPLE" }, { id: 21, name: "Pears", sku: "PEAR" }]
          .filter(({ name }) => name.toLowerCase().includes((url.searchParams.get("q") ?? "").toLowerCase()));
        return route.fulfill({ json: { products, total: products.length } });
      }
      const second = url.searchParams.get("page") === "2" || url.searchParams.get("q") === "Pears";
      return route.fulfill({ json: { total: 21, products: [
        second ? { id: 21, name: "Pears", sku: "PEAR" } : { id: 1, name: "Apples", sku: "APPLE" },
      ] } });
    }
    if (url.pathname.endsWith("/admin/settings/shipping")) {
      if (request.method() === "PUT") {
        const body = request.postDataJSON();
        if (conflict || body.version !== data.version) return route.fulfill({ status: 409, json: { error: "Shipping settings changed in another session." } });
        data = { ...data, config: body.config, version: data.version + 1 };
      }
      return route.fulfill({ json: data });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/admin/settings/shipping");
  await expect(page.getByRole("heading", { name: "Shipping and delivery", exact: true })).toBeVisible();
  return () => data;
}

test("admin creates and saves a custom profile, and discards later changes", async ({ page }) => {
  const saved = await open(page);
  await page.getByRole("button", { name: "Create custom profile" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Profile name", { exact: true }).fill("Groceries");
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save shipping settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Shipping settings saved." })).toBeVisible();
  expect(saved().config.profiles.at(-1).name).toBe("Groceries");
  await page.getByLabel("Profile name", { exact: true }).fill("Unsaved edit");
  page.once("dialog", (confirmation) => confirmation.accept());
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.getByLabel("Profile name", { exact: true })).toHaveValue("Groceries");
});

test("product selections survive searching; Escape discards and restores focus", async ({ page }) => {
  const saved = await open(page);
  await page.getByRole("button", { name: /Shipping UI test profile/ }).click();
  const trigger = page.getByRole("button", { name: /product assignments/ });
  await trigger.click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "Select Apples" }).check();
  await dialog.getByRole("checkbox", { name: "Select Pears" }).check();
  await dialog.getByLabel("Search by product, variant title or SKU").fill("Pears");
  await expect(dialog.getByText("2 products selected", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveText(/0 product assignments/);
  await trigger.click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "Select Apples" }).check();
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save shipping settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Shipping settings saved." })).toBeVisible();
  expect(saved().config.profiles[1].items).toEqual([1]);
});

test("conflicts preserve edits and unsaved navigation can be cancelled", async ({ page }) => {
  await open(page, { conflict: true });
  await page.getByRole("button", { name: /Shipping UI test profile/ }).click();
  await page.getByLabel("Profile name", { exact: true }).fill("Unsaved draft");
  await page.getByRole("button", { name: "Save shipping settings" }).click();
  await expect(page.getByRole("alert")).toHaveText("Shipping settings changed in another session.");
  await expect(page.getByLabel("Profile name", { exact: true })).toHaveValue("Unsaved draft");
  page.once("dialog", (confirmation) => confirmation.dismiss());
  await page.getByRole("link", { name: "General", exact: true }).click();
  await expect(page.getByLabel("Profile name", { exact: true })).toBeVisible();
});

test("mobile workspace does not overflow and inactive locations cannot start shipping", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await open(page);
  await page.getByRole("button", { name: /Shipping UI test profile/ }).click();
  const inactive = page.locator(".shipping-row").filter({ hasText: "Shop location" });
  await expect(inactive.getByRole("button", { name: "Start shipping" })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "＋ Location" }).click();
  const dialog = page.getByRole("dialog", { name: "Manage location group" });
  await expect(dialog).toBeVisible();
  expect((await dialog.boundingBox()).width).toBeLessThan(390);
});

test("a fulfillment group can save a partial-country zone and a £6.99 flat option", async ({ page }) => {
  const saved = await open(page);
  await page.getByRole("button", { name: /Shipping UI test profile/ }).click();
  await page.getByRole("button", { name: "＋ Location" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: /GrosGo Sutton/ }).check();
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "＋ Zone" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Zone name").fill("England only");
  await dialog.getByText("Subdivisions", { exact: true }).click();
  await dialog.getByRole("checkbox", { name: "England", exact: true }).check();
  await expect(dialog.getByRole("checkbox", { name: "United Kingdom", exact: true })).toHaveJSProperty("indeterminate", true);
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Add shipping option" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Customer-facing name").fill("Express");
  await dialog.getByLabel("Price (£, 0 for free)").fill("6.99");
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save shipping settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Shipping settings saved." })).toBeVisible();
  const zone = saved().config.profiles[1].groups[0].zones[0];
  expect(zone.destinations).toEqual([{ country: "GB", regions: ["ENG"] }]);
  expect(Number(zone.rates[0].price)).toBe(6.99);
});

test("locations preserve the default and save a new storefront address", async ({ page }) => {
  const saved = await open(page);
  await page.getByRole("link", { name: "Locations", exact: true }).click();
  await expect(page.getByLabel("Default fulfillment location")).toHaveValue("sutton");
  await page.getByRole("link", { name: "GrosGo Sutton", exact: true }).click();
  await expect(page.getByRole("switch", { name: "Use inventory at this location to fulfill online orders" })).toHaveCount(0);
  await page.getByRole("link", { name: "← Locations" }).click();
  await page.getByRole("link", { name: "Add location" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Test storefront");
  await page.getByRole("button", { name: "Edit location address" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit location address" });
  await dialog.getByLabel("Country/region").selectOption("IN");
  await expect(dialog.getByLabel("Calling code")).toHaveValue("IN");
  await page.route("**/api?q=*", async (route) => {
    expect(new URL(route.request().url()).searchParams.get("countrycode")).toBe("IN");
    await route.fulfill({ json: { features: [
      { properties: { countrycode: "GB", street: "Example Road", city: "Feltham", postcode: "TW13 5BS" } },
      { properties: { countrycode: "IN", housenumber: "10", street: "Example Road", city: "Mumbai", postcode: "400001" } },
    ] } });
  });
  await dialog.getByLabel("Address", { exact: true }).fill("Example Road");
  await dialog.getByRole("button", { name: "10 Example Road, Mumbai, 400001, India" }).click();
  await expect(dialog.getByRole("textbox", { name: "City", exact: true })).toHaveValue("Mumbai");
  await expect(dialog.getByRole("textbox", { name: "Postcode", exact: true })).toHaveValue("400001");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const storefront = page.getByRole("switch", { name: "Show storefront" });
  await storefront.click();
  await expect(storefront).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Save location" }).click();
  await expect(page.getByRole("heading", { name: "Test storefront", exact: true })).toBeVisible();
  expect(saved().config.locations.at(-1)).toMatchObject({ name: "Test storefront", storefront: true, country: "IN",
    addressFields: { address1: "10 Example Road", city: "Mumbai", postcode: "400001" } });
});

test("reference profile browses the live catalog with shipping profile names", async ({ page }) => {
  const saved = await open(page);
  await page.getByRole("button", { name: /Evri Only Groceries/ }).click();
  const response = page.waitForResponse((item) => item.url().includes("all=1"));
  await page.getByRole("button", { name: "Browse catalog products" }).click();
  await response;
  const dialog = page.getByRole("dialog", { name: "Manage products" });
  await expect(dialog.getByRole("row", { name: /Apples.*General/ })).toBeVisible();
  await expect(dialog.getByRole("row", { name: /Pears.*General/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Next", exact: true })).toHaveCount(0);
  await dialog.getByRole("checkbox", { name: "Select all matching products" }).check();
  await expect(dialog.getByRole("checkbox", { name: "Select Pears", exact: true })).toBeChecked();
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.getByRole("dialog", { name: "Create custom profile" }).getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Save shipping settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Shipping settings saved." })).toBeVisible();
  expect(saved().config.profiles.at(-1)).toMatchObject({ name: "Evri Only Groceries", items: [1, 21] });
});

test("reference shipping option opens the editor and can be saved to a custom profile", async ({ page }) => {
  const saved = await open(page);
  await page.getByRole("button", { name: /Evri Only Groceries/ }).click();
  await page.getByRole("button", { name: "Add shipping option" }).click();
  const editor = page.getByRole("dialog", { name: "Add shipping option" });
  await editor.getByLabel("Customer-facing name").fill("Local Express");
  await editor.getByLabel(/Price/).fill("6.99");
  await expect(editor.getByText(/6\.99$/)).toBeVisible();
  await editor.getByRole("button", { name: "Done" }).click();
  const destinations = page.getByRole("dialog", { name: "Choose destinations for the new shipping option" });
  await destinations.getByRole("checkbox", { name: "United Kingdom" }).check();
  await destinations.getByRole("button", { name: "Done" }).click();
  await page.getByRole("dialog", { name: "Create custom profile" }).getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Save shipping settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Shipping settings saved." })).toBeVisible();
  expect(saved().config.profiles.at(-1).groups[0].zones[0].rates[0].name).toBe("Local Express");
});
