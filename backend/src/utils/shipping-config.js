import { bad, str } from "./http.js";

export const countries = { GB: "United Kingdom", IE: "Ireland", FR: "France", DE: "Germany", ES: "Spain", NL: "Netherlands", US: "United States" };
export const subdivisions = { GB: { ENG: "England", SCT: "Scotland", WLS: "Wales", NIR: "Northern Ireland" } };
export const weightUnits = { kg: 1000, g: 1, lb: 453.59237, oz: 28.349523125 };
export const pence = (value) => Math.round(Number(value) * 100);
export const grams = (value, unit) => Math.round(Number(value) * weightUnits[unit]);
export const defaultCalendar = { min: 0, max: 1, days: [1, 2, 3, 4, 5], timeZone: "Europe/London", cutoff: "15:00", holidays: [], source: "manual" };

export function defaultShipping(labels = { sutton: "GrosGo Sutton", shop: "Shop location" }) {
  return {
    enabled: false,
    defaultLocation: "shop",
    markets: ["GB"],
    profiles: [{ id: "general", name: "General", items: [], groups: [] }],
    locations: Object.entries(labels).map(([id, name]) => ({ id, name, address: "", country: "GB", active: true, online: true, local: null, pickup: null })),
    packages: [], variantPackages: {}, calendar: defaultCalendar,
    integrations: { carrier: false, geocoding: false },
  };
}

export const referenceShipping = {
  name: "Evri Only Groceries", productCount: 453, zone: "Europe", destination: "United Kingdom (4 of 5 regions)",
  origin: { name: "Shop location", address: "66B Hereford Road, Feltham, TW13 5BS, United Kingdom" },
  inactive: { name: "GrosGo Chelmsford", address: "Victoria Road, Chelmsford, CM1 1NY, United Kingdom" },
  express: { name: "Express", price: 6.99, min: 1, max: 3 },
  calculated: { provider: "DPD UK", service: "DPD UK Next Day", percent: 2 },
};

const list = (value, label, max = 100) => {
  if (!Array.isArray(value) || value.length > max) throw bad(`Enter a valid ${label} list (maximum ${max}).`);
  return value;
};
const unique = (values, label) => {
  if (new Set(values).size !== values.length) throw bad(`Duplicate ${label}.`);
  return values;
};
const text = (value, label, limit = 128, required = true) => {
  if (typeof value !== "string" || value.trim().length > limit || (required && !value.trim())) throw bad(`Enter a valid ${label}.`);
  return value.trim();
};
const id = (value) => {
  if (typeof value !== "string" || !/^[a-z0-9_-]{1,45}$/i.test(value)) throw bad("Invalid shipping record identifier.");
  return value;
};
const choice = (value, choices, label) => {
  if (!choices.includes(value)) throw bad(`Choose a valid ${label}.`);
  return value;
};
const num = (value, label, max = 100000, min = 0, precision = 2) => {
  if (!["number", "string"].includes(typeof value) || !String(value).trim()) throw bad(`Enter a valid ${label}.`);
  const number = Number(value);
  const scale = 10 ** precision;
  if (!Number.isFinite(number) || number < min || number > max || Math.abs(number * scale - Math.round(number * scale)) > 1e-6) throw bad(`Enter a valid ${label}.`);
  return number;
};
const optional = (value, read) => value === "" || value == null ? null : read(value);
const flag = (value) => {
  if (typeof value !== "boolean") throw bad("Choose an enabled or disabled status.");
  return value;
};
const productId = (value) => num(value, "product identifier", Number.MAX_SAFE_INTEGER, 1, 0);
const country = (value) => {
  if (typeof value !== "string" || !/^[A-Z]{2}$/.test(value)) throw bad("Use a two-letter uppercase country code.");
  return value;
};
export function transit(input) {
  if (!input) return null;
  const min = num(input.min, "minimum business days", 365, 0, 0);
  return { min, max: num(input.max === "" ? min : input.max, "maximum business days", 365, min, 0) };
}

export function tiers(rows, type) {
  const bounds = type === "weight" ? (value, unit) => grams(value, unit) : pence;
  const entries = list(rows, "rate tiers", 40).map((row) => {
    const unit = type === "weight" ? choice(row.unit, Object.keys(weightUnits), "weight unit") : null;
    const min = num(row.min, "tier minimum", 100000, 0, type === "weight" ? 3 : 2);
    const max = optional(row.max, (value) => num(value, "tier maximum", 100000, min, type === "weight" ? 3 : 2));
    return { min, max, unit, price: num(row.price, "tier price"), transit: transit(row.transit) };
  }).sort((a, b) => bounds(a.min, a.unit) - bounds(b.min, b.unit));
  if (!entries.length) throw bad("Add at least one rate tier.");
  for (let i = 0; i < entries.length; i++) {
    const row = entries[i];
    const max = row.max === null ? Infinity : bounds(row.max, row.unit);
    if (bounds(row.min, row.unit) >= max) throw bad("Tier maximum must be greater than the minimum.");
    if (entries[i + 1] && max > bounds(entries[i + 1].min, entries[i + 1].unit)) throw bad("Rate tiers overlap. Maximums are exclusive.");
  }
  return entries;
}

function rate(row) {
  const type = choice(row.type, ["flat", "amount", "weight", "carrier"], "rate type");
  const price = type === "flat" ? num(row.price, "shipping price") : null;
  const ranges = ["amount", "weight"].includes(type) ? tiers(row.ranges, type) : [];
  const free = optional(row.free, (value) => num(value, "free shipping threshold"));
  if (free !== null && (price === 0 || (ranges.length && ranges.every((entry) => entry.price === 0)))) throw bad("A free option cannot have a free-shipping threshold.");
  return {
    id: id(row.id), name: text(row.name, "shipping option name"), details: text(row.details ?? "", "delivery details", 500, false),
    type, price, ranges, free, transit: transit(row.transit),
    carrier: type === "carrier" ? {
      provider: text(row.carrier?.provider, "provider", 80), services: unique(list(row.carrier.services, "service", 30)
        .filter((value) => value !== "" && (typeof value !== "string" || value.trim())).map((v) => text(v, "service", 100)), "services"),
      automatic: flag(row.carrier.automatic), percent: num(row.carrier.percent, "percentage adjustment", 1000, -100),
      fixed: num(row.carrier.fixed, "fixed adjustment", 100000, -100000),
      backup: optional(row.carrier.backup, (value) => num(value, "backup rate")),
    } : null,
  };
}

function zones(input) {
  const destinations = new Map();
  return list(input, "shipping zones", 50).map((zone) => {
    const countries = list(zone.destinations, "destinations", 250).map((destination) => {
      const code = country(destination.country);
      const regions = destination.regions === null ? null : unique(list(destination.regions, "regions", 100).map(id), "regions");
      if (regions && !regions.length) throw bad("Select a whole country or at least one subdivision.");
      const previous = destinations.get(code);
      if (destinations.has(code) && (!previous || !regions || regions.some((region) => previous.includes(region)))) throw bad("A destination overlaps another zone in this location group.");
      destinations.set(code, regions ? [...(previous ?? []), ...regions] : null);
      return { country: code, regions };
    });
    if (!countries.length) throw bad("Select at least one destination for each zone.");
    const rates = list(zone.rates, "shipping options", 50).map(rate);
    unique(rates.map((entry) => entry.id), "shipping option IDs");
    return { id: id(zone.id), name: text(zone.name, "zone name"), destinations: countries, rates };
  });
}

function local(input) {
  if (!input) return null;
  const mode = choice(input.mode, ["postcode", "radius"], "delivery area mode");
  const unit = choice(input.unit, ["mi", "km"], "radius unit");
  const rows = list(input.zones, "local delivery zones", 10).map((entry) => {
    const minimum = num(entry.minimum, "minimum order amount");
    const rules = list(entry.rules, "local pricing rules", 3).map((row) => ({
      min: num(row.min, "conditional minimum", 100000, minimum), price: num(row.price, "local delivery price"),
    })).sort((a, b) => a.min - b.min);
    unique([minimum, ...rules.map((rule) => rule.min)], "local pricing thresholds");
    const postcodes = text(entry.postcodes ?? "", "postal codes", 3000, mode === "postcode");
    if (mode === "postcode" && !postcodes.split(/[\n,]/).filter((v) => v.trim()).every((v) => /^[a-z0-9 ]+\*?$/i.test(v.trim()))) throw bad("Use postal codes or prefixes ending with *.");
    return { id: id(entry.id), name: text(entry.name, "local delivery zone name"), postcodes, minimum,
      radius: mode === "radius" ? num(entry.radius, "delivery radius", unit === "mi" ? 100 : 160, 0.01) : null,
      price: num(entry.price, "local delivery price"), instructions: text(entry.instructions ?? "", "delivery information", 1000, false), rules };
  });
  unique(rows.map((entry) => entry.id), "local delivery zones");
  const enabled = flag(input.enabled);
  if (enabled && !rows.length) throw bad("Add a zone before enabling local delivery.");
  return { enabled, mode, unit, neighbours: flag(input.neighbours), zones: rows };
}

function pickup(input, location, locationIds) {
  if (!input) return null;
  const sources = unique(list(input.sources, "transfer sources", 30).map(id), "transfer sources");
  if (sources.some((source) => source === location || !locationIds.includes(source))) throw bad("Choose another inventory location as the transfer source.");
  return { enabled: flag(input.enabled), processing: transit(input.processing),
    transferProcessing: transit(input.transferProcessing), sources,
    exclusions: unique(list(input.exclusions, "collection exclusions", 200).map(productId), "collection exclusions"),
    instructions: text(input.instructions ?? "", "pickup instructions", 1000, false) };
}

function readShipping(input, locationIds) {
  if (!input || typeof input !== "object") throw bad("Enter shipping settings.");
  const allIds = unique(list(input.locations, "location", 50).map((row) => id(row.id)), "location IDs");
  if (locationIds.some((key) => !allIds.includes(key))) throw bad("Keep the existing inventory locations.");
  const locations = input.locations.map((row) => {
    const addressFields = Object.fromEntries(Object.entries({ address1: 150, address2: 150, city: 80, region: 80, postcode: 24, phone: 40 })
      .map(([key, limit]) => [key, text(row.addressFields?.[key] ?? "", key, limit, false)]));
    if (addressFields.phone && !/^\+?[0-9 ().-]{7,40}$/.test(addressFields.phone)) throw bad("Enter a valid location phone number.");
    const storefront = flag(row.storefront ?? false);
    if (storefront && (!addressFields.address1 || !addressFields.city || !addressFields.postcode)) {
      throw bad("Enter a street address, town and postcode before publishing a storefront.");
    }
    const locationCountry = country(row.country);
    const address = addressFields.address1 ? [
      addressFields.address1, addressFields.address2, addressFields.city, addressFields.region, addressFields.postcode,
      new Intl.DisplayNames("en-GB", { type: "region" }).of(locationCountry),
    ].filter(Boolean).join(", ") : text(row.address ?? "", "address", 300, false);
    return { id: row.id, name: text(row.name, "location name"), address,
      country: locationCountry, active: flag(row.active), online: flag(row.online),
      addressFields, storefront, local: local(row.local), pickup: pickup(row.pickup, row.id, allIds) };
  });
  unique(locations.map((row) => row.name.toLowerCase()), "location names");
  const defaultLocation = Object.hasOwn(input, "defaultLocation") ? input.defaultLocation : preferredLocation(locations);
  if (defaultLocation !== null && !locations.some((row) => row.id === defaultLocation && row.active && row.online)) {
    throw bad("Choose another active online location before turning off fulfillment or deactivating the default.");
  }
  if (defaultLocation === null && preferredLocation(locations)) throw bad("Choose a default location.");
  const assigned = [];
  const profiles = list(input.profiles, "profiles", 50).map((profile) => {
    const items = list(profile.items, "product assignments", 10000).map(productId);
    if (profile.id === "general" && items.length) throw bad("General includes products that have no custom assignment.");
    assigned.push(...items);
    const memberships = [];
    const groups = list(profile.groups, "location groups", 30).map((group) => {
      const ids = list(group.locations, "group locations", 30).map(id);
      if (ids.some((entry) => !allIds.includes(entry))) throw bad("Choose an existing location.");
      memberships.push(...ids);
      const entries = zones(group.zones);
      unique(entries.map((entry) => entry.id), "zone IDs");
      return { id: id(group.id), name: text(group.name, "group name"), locations: ids, zones: entries };
    });
    unique(memberships, "location group memberships");
    unique(groups.map((group) => group.id), "group IDs");
    return { id: id(profile.id), name: text(profile.name, "profile name"), items, groups };
  });
  if (!unique(profiles.map((profile) => profile.id), "profile IDs").includes("general")) throw bad("Keep the General profile.");
  unique(assigned, "product assignments across profiles");
  const packages = list(input.packages, "packages", 50).map((row) => ({
    id: id(row.id), name: text(row.name, "package name"), type: choice(row.type, ["Box", "Envelope", "Soft pack"], "package type"),
    length: num(row.length, "package length", 10000, 0.01), width: num(row.width, "package width", 10000, 0.01),
    height: num(row.height, "package height", 10000, row.type === "Envelope" ? 0 : 0.01),
    dimensionUnit: choice(row.dimensionUnit, ["cm", "in"], "dimension unit"),
    weight: num(row.weight, "package weight", 10000, 0, 3), unit: choice(row.unit, Object.keys(weightUnits), "weight unit"), default: flag(row.default),
  }));
  const packageIds = unique(packages.map((row) => row.id), "package IDs");
  if (packages.length && packages.filter((row) => row.default).length !== 1) throw bad("Choose exactly one default package.");
  const variantPackages = Object.fromEntries(list(Object.entries(input.variantPackages ?? {}), "product packages", 10000)
    .map(([key, value]) => [productId(key), choice(value, packageIds, "product package")]));
  const c = input.calendar;
  if (!c) throw bad("Enter processing settings.");
  try { new Intl.DateTimeFormat("en-GB", { timeZone: c.timeZone }); } catch { throw bad("Enter a valid IANA timezone."); }
  const timeZone = text(c.timeZone, "timezone", 80);
  const days = unique(list(c.days, "business days", 7).map((day) => num(day, "business day", 6, 0, 0)), "business days");
  if (!days.length || !/^([01]\d|2[0-3]):[0-5]\d$/.test(c.cutoff)) throw bad("Select business days and enter a cutoff time.");
  const holidays = unique(list(c.holidays, "blackout dates", 400).filter((value) => value !== "").map((day) => {
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || new Date(day).toJSON()?.slice(0, 10) !== day) throw bad("Use valid blackout dates.");
    return day;
  }), "blackout dates");
  return { enabled: flag(input.enabled), defaultLocation, markets: unique(list(input.markets, "markets", 250)
    .filter((value) => value !== "").map((value) => country(typeof value === "string" ? value.trim() : value)), "markets"),
    profiles, locations, packages, variantPackages,
    calendar: { ...transit(c), days, timeZone, cutoff: c.cutoff, holidays, source: choice(c.source, ["manual", "provider"], "transit source") },
    integrations: { carrier: flag(input.integrations?.carrier), geocoding: flag(input.integrations?.geocoding) } };
}

export function preferredLocation(locations) {
  const active = locations.filter((location) => location.active && location.online);
  return active.find(({ id }) => id === "shop")?.id ?? active[0]?.id ?? null;
}

export function validateShipping(input, locationIds = ["sutton", "shop"]) {
  try { return readShipping(input, locationIds); }
  catch (error) {
    if (error instanceof TypeError) throw bad("Shipping settings contain an invalid record.");
    throw error;
  }
}
