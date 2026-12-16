import assert from "node:assert/strict";
import test from "node:test";
import { defaultShipping, defaultCalendar, pence, referenceShipping, validateShipping } from "../src/utils/shipping-config.js";
import { adjustedPence, calculateShipping, distanceKm, estimate, matchTier, postcodeMatches } from "../src/utils/shipping-engine.js";
import { shippingAdapters } from "../src/utils/shipping-store.js";

const destination = { country: "GB", region: "ENG", postcode: "EH1 1AA", phone: "07123456789" };
const item = (overrides = {}) => ({ id: 1, qty: 1, physical: true, weight: 800, price: 2000,
  inventory: { shop: 2, sutton: 0 }, category: 1, collections: [], ...overrides });
const rate = (overrides = {}) => ({ id: "express", name: "Express", details: "", type: "flat", price: 6.99,
  free: null, transit: { min: 1, max: 3 }, ...overrides });
const group = (rates = [rate()], locations = ["shop"]) => ({ id: "group", name: "Shop", locations,
  zones: [{ id: "gb", name: "UK", destinations: [{ country: "GB", regions: ["ENG", "SCT"] }], rates }] });
const setup = (rates) => {
  const config = defaultShipping();
  config.profiles[0].groups = [group(rates)];
  return config;
};
const calculate = (config, items = [item()], extra = {}, adapters) =>
  calculateShipping(validateShipping(config), { destination, items, ...extra }, adapters);

test("reference data is isolated from live configuration", () => {
  assert.equal(referenceShipping.name, "Evri Only Groceries");
  assert.equal(referenceShipping.productCount, 453);
  assert.equal(referenceShipping.calculated.provider, "DPD UK");
  assert.deepEqual(defaultShipping().profiles[0].groups, []);
});

test("flat £6.99, partial country selection and selling market eligibility", async () => {
  const config = setup();
  assert.equal((await calculate(config)).methods[0].price, 699);
  assert.equal((await calculate(config, [item()], { destination: { ...destination, region: "WLS" } })).methods.length, 0);
  config.markets = ["IE"];
  assert.match((await calculate(config)).reasons[0], /outside the enabled markets/);
});

test("duplicate destination within a group and duplicate assignment are rejected", () => {
  const config = setup();
  const origin = config.profiles[0].groups[0];
  origin.zones.push({ ...origin.zones[0], id: "whole", destinations: [{ country: "GB", regions: null }] });
  assert.throws(() => validateShipping(config), /overlaps/);
  origin.zones.pop();
  config.profiles.push({ id: "custom", name: "Custom", items: [1], groups: [] }, { id: "second", name: "Second", items: [1], groups: [] });
  assert.throws(() => validateShipping(config), /product assignments/);
  config.profiles[1].items = [];
  assert.deepEqual(validateShipping(config).profiles[2].items, [1]);
});

test("locations may move across groups while the original zones remain intact", async () => {
  const config = setup();
  const origin = config.profiles[0].groups[0];
  config.profiles[0].groups.push({ ...group([rate({ price: 4 })], ["shop"]), id: "second" });
  assert.throws(() => validateShipping(config), /memberships/);
  origin.locations = [];
  assert.equal((await calculate(config)).methods[0].price, 400);
  assert.equal(origin.zones[0].rates[0].price, 6.99);
  config.locations.find(({ id }) => id === "shop").active = false;
  config.defaultLocation = "sutton";
  assert.equal((await calculate(config)).methods.length, 0);
});

test("locations persist storefront fields and protect the default fulfillment location", async () => {
  const config = setup();
  const shop = config.locations.find(({ id }) => id === "shop");
  const extra = { id: "additional-store", name: "Test branch", address: "", country: "GB",
    active: true, online: true, storefront: true, local: null, pickup: null,
    addressFields: { address1: "Test road", city: "Test town", postcode: "TW13 5BS", phone: "+44 7000 000000" } };
  config.locations.push(extra);
  assert.match(validateShipping(config).locations.at(-1).address, /Test town, TW13 5BS, United Kingdom/);
  shop.online = false;
  assert.throws(() => validateShipping(config), /another active online location/);
  config.defaultLocation = "sutton";
  assert.equal(validateShipping(config).defaultLocation, "sutton");
  config.profiles[0].groups[0].locations = [extra.id];
  assert.equal((await calculate(config)).methods.length, 0);
  extra.addressFields.city = "";
  assert.throws(() => validateShipping(config), /before publishing/);
});

test("money tiers use exclusive upper bounds and blank maximum is unbounded", async () => {
  const config = setup([rate({ type: "amount", ranges: [
    { min: 0, max: 20, price: 6.99 }, { min: 20, max: "", price: 4 },
  ] })]);
  const ranges = validateShipping(config).profiles[0].groups[0].zones[0].rates[0].ranges;
  assert.equal(matchTier(ranges, pence(19.99)).price, 6.99);
  assert.equal(matchTier(ranges, pence(20)).price, 4);
  assert.equal(matchTier(ranges, pence(500)).price, 4);
  config.profiles[0].groups[0].zones[0].rates[0].ranges[1].min = 19.99;
  assert.throws(() => validateShipping(config), /overlap/);
});

test("weight tiers include packaging and free threshold never bypasses missing tier", async () => {
  const config = setup([rate({ type: "weight", free: 20, ranges: [
    { min: 0, max: 1, unit: "kg", price: 5 }, { min: 1000, max: 1100, unit: "g", price: 8 },
  ] })]);
  config.packages.push({ id: "p1", name: "Box", type: "Box", length: 20, width: 10, height: 5, dimensionUnit: "cm", weight: 200, unit: "g", default: true });
  let result = await calculate(config, [item({ price: 1999 })]);
  assert.equal(result.methods[0].price, 800);
  assert.equal(result.methods[0].components[0].tare, 200);
  result = await calculate(config);
  assert.equal(result.methods[0].price, 0);
  assert.equal(result.methods[0].components[0].freeQualified, true);
  assert.equal((await calculate(config, [item({ weight: 900 })])).methods.length, 0);
  assert.equal((await calculate(config, [item({ weight: null })])).methods.length, 0);
  assert.throws(() => validateShipping(setup([rate({ price: 0, free: 10 })])), /free option/i);
});

test("packages require one default and single-item override changes tare", async () => {
  const config = setup();
  const pack = { name: "Box", type: "Box", length: 20, width: 10, height: 5, dimensionUnit: "cm", weight: 200, unit: "g" };
  config.packages = [{ ...pack, id: "p1", default: true }, { ...pack, id: "p2", default: false, weight: 100 }];
  config.variantPackages = { 1: "p2" };
  assert.equal((await calculate(config)).methods[0].components[0].tare, 100);
  assert.equal((await calculate(config, [item({ qty: 2 })])).methods[0].components[0].tare, 200);
  config.packages.shift();
  assert.throws(() => validateShipping(config), /exactly one default/);
});

test("carrier timeout uses only its configured fallback; zero rate remains a valid service", async () => {
  const carrier = { provider: "Test adapter", services: ["next"], automatic: false, percent: 2, fixed: -0.25, backup: 7 };
  const config = setup([rate({ type: "carrier", carrier })]);
  assert.equal(adjustedPence(699, 2, -0.25), 688);
  const timeout = await calculate(config, [item()], {}, { carrier: async () => ({ status: "timeout" }) });
  assert.equal(timeout.methods[0].price, 700);
  assert.match(timeout.reasons[0], /timeout/);
  const response = await calculate(config, [item()], {}, { carrier: async () => ({
    status: "ok", services: [{ id: "next", name: "Next day", pence: 0, transit: null }],
  }) });
  assert.equal(response.methods.length, 1);
  assert.equal(response.methods[0].price, 0);
  carrier.backup = null;
  assert.equal((await calculate(config)).methods.length, 0);
});

test("server carrier adapter distinguishes timeout, empty and zero-price responses", async () => {
  const config = setup();
  config.integrations.carrier = true;
  const previous = process.env.SHIPPING_CARRIER_URL;
  process.env.SHIPPING_CARRIER_URL = "https://example.invalid/rate";
  try {
    const timeout = shippingAdapters(config, { fetcher: async () => { throw new DOMException("Timeout", "TimeoutError"); } });
    assert.equal((await timeout.carrier({})).status, "timeout");
    const empty = shippingAdapters(config, { fetcher: async () => ({ ok: true, json: async () => ({ services: [] }) }) });
    assert.deepEqual(await empty.carrier({}), { status: "ok", services: [] });
    const zero = shippingAdapters(config, { fetcher: async () => ({ ok: true, json: async () => ({ services: [
      { id: "test", name: "Test", pence: 0, currency: "GBP" },
    ] }) }) });
    assert.equal((await zero.carrier({})).services[0].pence, 0);
  } finally {
    if (previous === undefined) delete process.env.SHIPPING_CARRIER_URL;
    else process.env.SHIPPING_CARRIER_URL = previous;
  }
});

test("mixed profiles combine charges by shared service without dropping any shipment", async () => {
  const config = setup();
  config.profiles.push({ id: "custom", name: "Custom", items: [2], groups: [group([rate({ price: 2 })], ["sutton"])] });
  const items = [item(), item({ id: 2, inventory: { sutton: 2, shop: 0 } })];
  assert.equal((await calculate(config, items)).methods[0].price, 899);
  config.profiles[1].groups[0].zones[0].rates[0].name = "Standard";
  assert.equal((await calculate(config, items)).methods.length, 0);
  assert.equal((await calculate(config, [item({ physical: false })])).methods[0].kind, "digital");
});

test("UK area, outward and exact postcode rules preserve boundaries", () => {
  assert.equal(postcodeMatches("E*", "E1 6AN", "GB"), true);
  assert.equal(postcodeMatches("E*", "EH1 1AA", "GB"), false);
  assert.equal(postcodeMatches("EH1*", "EH1 1AA", "GB"), true);
  assert.equal(postcodeMatches("EH1*", "EH11 4BP", "GB"), false);
  assert.equal(postcodeMatches("eh1 1aa", "EH11AA", "GB"), true);
});

const localZone = (id, price, overrides = {}) => ({ id, name: id, postcodes: "EH1*", minimum: 15, price, instructions: "",
  rules: [], ...overrides });
test("local delivery takes the lowest applicable zone price and checks stock and phone", async () => {
  const config = setup();
  const shop = config.locations.find(({ id }) => id === "shop");
  shop.local = { enabled: true, mode: "postcode", unit: "mi", neighbours: false,
    zones: [localZone("First", 4), localZone("Second", 5, { rules: [{ min: 20, price: 1.5 }] })] };
  assert.equal((await calculate(config)).methods.find(({ kind }) => kind === "local").price, 150);
  assert.equal((await calculate(config, [item({ price: 1499 })])).methods.some(({ kind }) => kind === "local"), false);
  assert.equal((await calculate(config, [item({ inventory: { shop: 0, sutton: 1 } })])).methods.some(({ kind }) => kind === "local"), false);
  assert.equal((await calculate(config, [item()], { destination: { ...destination, phone: "" } })).methods.some(({ kind }) => kind === "local"), false);
});

test("radius checks verified coordinates, country and the distance boundary", async () => {
  const config = setup();
  const shop = config.locations.find(({ id }) => id === "shop");
  shop.address = "Origin";
  shop.local = { enabled: true, mode: "radius", unit: "km", neighbours: false,
    zones: [localZone("Radius", 3, { radius: 10 })] };
  const origin = { lat: 0, lon: 0, country: "GB", region: "ENG" };
  const inside = { ...origin, lat: 0.0899 };
  assert.ok(distanceKm(origin, inside) < 10);
  assert.ok(distanceKm(origin, { ...inside, lat: 0.09 }) > 10);
  const geocode = async (value) => value === "Origin" ? origin : inside;
  assert.equal((await calculate(config, [item()], {}, { geocode })).methods.some(({ kind }) => kind === "local"), true);
  assert.equal((await calculate(config, [item()], { testCoordinates: { ...inside, lat: 0.09 } }, { geocode })).methods.some(({ kind }) => kind === "local"), false);
  assert.equal((await calculate(config, [item()], { testCoordinates: { ...inside, country: "IE" } }, { geocode })).methods.some(({ kind }) => kind === "local"), false);
  assert.equal((await calculate(config)).methods.some(({ kind }) => kind === "local"), false);
});

test("pickup transfer reserves source stock and honors collection exclusions", async () => {
  const config = setup();
  const shop = config.locations.find(({ id }) => id === "shop");
  shop.pickup = { enabled: true, processing: { min: 0, max: 0 }, transferProcessing: { min: 2, max: 2 },
    sources: ["sutton"], instructions: "", exclusions: [4] };
  const contents = [item({ inventory: { shop: 0, sutton: 1 } })];
  const result = await calculate(config, contents, { now: new Date("2026-03-30T10:00:00Z") });
  const pickup = result.methods.find(({ kind }) => kind === "pickup");
  assert.equal(pickup.price, 0);
  assert.equal(pickup.transfer, true);
  assert.equal(pickup.estimate.earliest, "2026-04-01");
  assert.deepEqual(pickup.allocation[1], { sutton: 1 });
  contents[0].collections = [4];
  assert.equal((await calculate(config, contents)).methods.some(({ kind }) => kind === "pickup"), false);
});

test("London cutoff uses daylight saving, weekends and blackout days", () => {
  const calendar = { ...defaultCalendar, min: 0, max: 0, holidays: ["2026-04-06"] };
  assert.equal(estimate(calendar, null, new Date("2026-04-03T13:59:00Z")).earliest, "2026-04-03");
  assert.equal(estimate(calendar, null, new Date("2026-04-03T14:00:00Z")).earliest, "2026-04-07");
  assert.equal(estimate(calendar, null, new Date("2026-03-27T14:00:00Z")).earliest, "2026-03-27");
});
