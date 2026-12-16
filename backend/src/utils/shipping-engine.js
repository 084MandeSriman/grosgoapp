import { grams, pence } from "./shipping-config.js";
import { parseJson } from "./http.js";

const day = 86400000;
const eligible = (location) => location?.active && location.online;
const normalized = (value) => String(value ?? "").toUpperCase().trim().replace(/\s+/g, " ");

export function postcodeMatches(pattern, postcode, country) {
  const code = normalized(postcode);
  const test = normalized(pattern);
  if (!code || !test) return false;
  if (!test.endsWith("*")) return test.replace(/ /g, "") === code.replace(/ /g, "");
  const prefix = test.slice(0, -1).trim().replace(/ /g, "");
  const compact = code.replace(/ /g, "");
  if (!prefix || !compact) return false;
  if (country !== "GB") return compact.startsWith(prefix);
  const outward = compact.match(/^([A-Z]{1,2}\d[A-Z\d]?)(?:\d[A-Z]{2})?$/)?.[1];
  if (!outward) return false;
  return /^\p{Lu}+$/u.test(prefix) ? outward.match(/^[A-Z]+/)?.[0] === prefix : outward === prefix;
}

export function distanceKm(a, b) {
  const rad = (x) => x * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function estimate(calendar, time, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: calendar.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  const first = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  const date = (value) => new Date(value).toISOString().slice(0, 10);
  const businessDay = (value) => calendar.days.includes(new Date(value).getUTCDay()) && !calendar.holidays.includes(date(value));
  let start = first + (`${parts.hour}:${parts.minute}` >= calendar.cutoff ? day : 0);
  while (!businessDay(start)) start += day;
  function addBusinessDays(count) {
    let cursor = start;
    while (count > 0) {
      cursor += day;
      if (businessDay(cursor)) count--;
    }
    return date(cursor);
  }
  return { earliest: addBusinessDays(calendar.min + (time?.min ?? 0)), latest: addBusinessDays(calendar.max + (time?.max ?? 0)),
    processing: { min: calendar.min, max: calendar.max }, transit: time };
}

export function adjustedPence(base, percent, fixed) {
  return Math.max(0, Math.round(base * (10000 + Math.round(percent * 100)) / 10000) + pence(fixed));
}

export function matchTier(tiers, value, weight = false) {
  return tiers.find((row) => {
    const bound = (number) => weight ? grams(number, row.unit) : pence(number);
    return value >= bound(row.min) && (row.max === null || value < bound(row.max));
  });
}

function allocate(items, locations) {
  const allocation = {};
  for (const item of items) {
    let remaining = item.qty;
    allocation[item.id] = {};
    for (const location of locations) {
      if (!remaining) break;
      const quantity = Math.min(remaining, item.inventory[location.id] ?? 0);
      if (quantity > 0) allocation[item.id][location.id] = quantity;
      remaining -= quantity;
    }
    if (remaining) return null;
  }
  return allocation;
}

function packageFor(config, items, override) {
  const productPackage = items.length === 1 && items[0].qty === 1 && config.variantPackages[items[0].id];
  return config.packages.find(({ id }) => id === (override || productPackage)) ?? config.packages.find((item) => item.default);
}

async function evaluateRate(rate, context) {
  const { amount, weight, adapter, destination, locations, pack, items } = context;
  const applyFree = (price) => rate.free !== null && amount >= pence(rate.free) ? 0 : price;
  const result = (price, extra = {}) => ({ ...extra, name: extra.name || rate.name, price: applyFree(price), basePrice: price,
    freeQualified: price !== applyFree(price), transit: extra.transit ?? rate.transit, details: rate.details });
  if (rate.type === "flat") return [result(pence(rate.price), { key: rate.id })];
  if (rate.type === "amount" || rate.type === "weight") {
    if (rate.type === "weight" && weight === null) return [{ reason: "Missing product weight" }];
    const tier = matchTier(rate.ranges, rate.type === "weight" ? weight : amount, rate.type === "weight");
    return tier ? [result(pence(tier.price), { key: rate.id, tier, transit: tier.transit })] : [{ reason: "No eligible rate tier" }];
  }
  const response = await adapter({ provider: rate.carrier.provider, destination, locations, weight, package: pack,
    items: items.map(({ id, qty }) => ({ id, qty })) });
  const services = response.services?.filter((service) => rate.carrier.automatic || rate.carrier.services.includes(service.id)) ?? [];
  if (services.length) return services.map((service) => result(adjustedPence(service.pence, rate.carrier.percent, rate.carrier.fixed), {
    key: rate.id + "-" + service.id, name: service.name, transit: context.transitSource === "provider" ? service.transit : rate.transit, provider: rate.carrier.provider,
    providerPence: service.pence, percent: rate.carrier.percent, fixed: pence(rate.carrier.fixed),
  }));
  const reason = response.status === "ok" ? "no eligible services" : response.status;
  return [{ reason: `${rate.carrier.provider}: ${reason}` },
    ...(rate.carrier.backup === null ? [] : [result(pence(rate.carrier.backup), { key: rate.id + "-backup", backup: true })])];
}

// Each shipment must offer the same service name. Where several origins offer that
// service, select the lowest charge for that profile and add all component charges.
export function combineShipments(shipments) {
  const alternatives = shipments.map((shipment) => {
    const byService = new Map();
    for (const option of shipment) {
      const key = normalized(option.name);
      if (!byService.has(key) || byService.get(key).price > option.price) byService.set(key, option);
    }
    return byService;
  });
  if (!alternatives.length) return [];
  return [...alternatives[0]].filter(([key]) => alternatives.every((entries) => entries.has(key))).map(([key, first]) => {
    const components = alternatives.map((entries) => entries.get(key));
    return {
      id: JSON.stringify(components.map((entry) => entry.id)), kind: "shipping", name: first.name,
      price: components.reduce((sum, entry) => sum + entry.price, 0), components,
      allocation: Object.assign({}, ...components.map((entry) => entry.allocation)),
      estimate: components.every((entry) => entry.estimate) ? {
        earliest: components.map((entry) => entry.estimate.earliest).sort().at(-1),
        latest: components.map((entry) => entry.estimate.latest).sort().at(-1),
      } : null,
    };
  });
}

export function shippingItems(lines) {
  return lines.map((row) => {
    const details = parseJson(row.details, {});
    const weight = details.weight == null ? NaN : grams(details.weight, details.weightUnit || "kg");
    return { id: Number(row.id), name: row.name, qty: row.qty, category: Number(row.category_id),
      collections: row.collections ?? [], price: pence(row.price), physical: details.requiresShipping !== false,
      weight: Number.isFinite(weight) && weight >= 0 ? weight : null,
      inventory: { shop: Number(row.shop_stock), sutton: Number(row.stock) - Number(row.shop_stock) } };
  });
}

export async function calculateShipping(config, input, services = {}) {
  const { destination = {}, items, now, packageId } = input;
  const amount = input.amount ?? items.reduce((sum, row) => sum + row.price * row.qty, 0);
  const physical = items.filter((row) => row.physical);
  if (!physical.length) return { methods: [{ id: "digital", kind: "digital", name: "No delivery required", price: 0 }], reasons: [], amount };
  const reasons = [];
  const methods = [];
  const profiles = new Map();
  const dates = (time) => time ? estimate(config.calendar, time, now) : null;
  const liveRate = services.carrier ?? (async () => ({ status: "unavailable" }));
  const geocode = services.geocode ?? (async () => null);
  const active = config.locations.filter(eligible).sort((a, b) =>
    Number(b.id === config.defaultLocation) - Number(a.id === config.defaultLocation));
  const sellable = config.markets.includes(destination.country);
  const weightBreakdown = physical.map(({ id, name, qty, weight }) => ({ id, name, qty, grams: weight }));
  if (weightBreakdown.some((item) => item.grams === null)) reasons.push("At least one physical product lacks a saved weight.");
  const shipments = [];
  if (sellable) {
    for (const item of physical) {
      const profile = config.profiles.find((entry) => entry.items.includes(item.id)) ?? config.profiles.find((entry) => entry.id === "general");
      if (!profiles.has(profile)) profiles.set(profile, []);
      profiles.get(profile).push(item);
    }
    for (const [profile, contents] of profiles) {
      const options = [];
      const pack = packageFor(config, contents, packageId);
      const tare = pack ? grams(pack.weight, pack.unit) : 0;
      const weight = contents.some((item) => item.weight === null) ? null : contents.reduce((sum, item) => sum + item.weight * item.qty, tare);
      for (const group of profile.groups) {
        const locations = active.filter((location) => group.locations.includes(location.id));
        const allocation = allocate(contents, locations);
        if (!allocation) { reasons.push(`${profile.name} / ${group.name}: insufficient stock at eligible locations`); continue; }
        const zone = group.zones.find((zone) => zone.destinations.some(({ country, regions }) =>
          country === destination.country && (regions === null || regions.includes(destination.region))));
        if (!zone) { reasons.push(`${profile.name} / ${group.name}: destination is outside configured zones`); continue; }
        for (const rate of zone.rates) {
          for (const option of await evaluateRate(rate, { amount, weight, adapter: liveRate, destination, locations, pack,
            items: contents, transitSource: config.calendar.source })) {
            if (option.reason) reasons.push(`${profile.name} / ${rate.name}: ${option.reason}`);
            else options.push({ ...option, id: [profile.id, group.id, zone.id, option.key], profile: profile.name,
              group: group.name, zone: zone.name, allocation, weight, tare, package: pack?.name, estimate: dates(option.transit) });
          }
        }
      }
      if (!options.length) reasons.push(`${profile.name}: no eligible shipping option`);
      shipments.push(options);
    }
    methods.push(...combineShipments(shipments));
    if (shipments.length > 1 && shipments.every((options) => options.length) && !methods.length) reasons.push("The required shipments have no shared service name.");
  } else reasons.push("The destination country is outside the enabled markets.");

  for (const location of active) {
    const local = location.local;
    const localAllocation = allocate(physical, [location]);
    if (local?.enabled) {
      if (!sellable || destination.country !== location.country || !localAllocation || String(destination.phone ?? "").replace(/\D/g, "").length < 7) {
        reasons.push(`${location.name}: local delivery requires an eligible country, phone number and stock for the full order`);
      } else {
        const origin = local.mode === "radius" ? await geocode(location.address) : null;
        const point = local.mode === "radius" ? input.testCoordinates ?? await geocode(destination) : null;
        const canMeasure = origin && point && origin.country === location.country && point.country === destination.country &&
          (local.neighbours || (origin.region && origin.region === point.region));
        const distance = canMeasure ? distanceKm(origin, point) : null;
        if (local.mode === "radius" && distance === null) reasons.push(`${location.name}: verified address coordinates or region are unavailable`);
        const matches = local.zones.filter((zone) => amount >= pence(zone.minimum) && (local.mode === "postcode"
          ? zone.postcodes.split(/[\n,]/).some((pattern) => postcodeMatches(pattern, destination.postcode, destination.country))
          : distance !== null && distance <= zone.radius * (local.unit === "mi" ? 1.609344 : 1)));
        const best = matches.map((zone) => ({
          zone, price: pence(zone.rules.findLast((rule) => amount >= pence(rule.min))?.price ?? zone.price),
        })).sort((a, b) => a.price - b.price)[0];
        if (best) methods.push({ id: `local-${location.id}-${best.zone.id}`, name: best.zone.name, kind: "local", price: best.price,
          details: best.zone.instructions, location: location.name, allocation: localAllocation, estimate: dates({ min: 0, max: 0 }) });
        else reasons.push(`${location.name}: no local delivery zone or minimum matched`);
      }
    }
    const pickup = location.pickup;
    if (!pickup?.enabled) continue;
    const transfers = physical.filter((item) => (item.inventory[location.id] ?? 0) < item.qty);
    const excluded = transfers.some((item) => pickup.exclusions.some((collection) => item.collections.includes(collection) || item.category === collection));
    const allocation = localAllocation ?? (excluded ? null : allocate(physical, [location, ...active.filter(({ id }) => pickup.sources.includes(id))]));
    if (allocation) {
      const time = transfers.length && pickup.transferProcessing ? pickup.transferProcessing : pickup.processing;
      methods.push({ id: `pickup-${location.id}`, name: `Pickup at ${location.name}`, kind: "pickup", price: 0,
        location: location.name, address: location.address, transfer: transfers.length > 0, details: pickup.instructions, allocation,
        estimate: estimate({ ...config.calendar, ...(time || {}) }, null, now) });
    } else reasons.push(`${location.name}: pickup stock or an eligible transfer path is unavailable`);
  }
  return { methods, reasons: [...new Set(reasons)], amount, weightBreakdown };
}
