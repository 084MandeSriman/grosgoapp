import { pool } from "../db.js";
import { storeSettings } from "./store-settings.js";
import { defaultShipping, preferredLocation, transit } from "./shipping-config.js";
import { parseJson } from "./http.js";
import { collectionConfig, collectionProducts } from "./collections.js";

export async function loadShipping(query = pool.query.bind(pool)) {
  const [[row]] = await query("SELECT version,configuration,created_at,updated_at FROM shipping_configuration WHERE id=1");
  if (row) {
    const config = parseJson(row.configuration, {});
    if (!Object.hasOwn(config, "defaultLocation")) config.defaultLocation = preferredLocation(config.locations);
    return { version: row.version, config, createdAt: row.created_at, updatedAt: row.updated_at };
  }
  const { locations } = await storeSettings(["locations"], query);
  return { version: 0, config: defaultShipping(locations) };
}

export async function shippingCollections(lines, config, query) {
  const ids = [...new Set(config.locations.flatMap((location) => location.pickup?.exclusions ?? []))];
  if (!ids.length) return lines;
  const [collections] = await query("SELECT * FROM categories WHERE id IN (?)", [ids]);
  const products = lines.map((line) => ({ ...line, tag: line.tag ?? "", c_title: line.c_title ?? line.category }));
  const groups = new Map(collections.map((collection) => [
    collection.id, new Set(collectionProducts(collection.id, collectionConfig(collection), products).map(({ id }) => Number(id))),
  ]));
  return lines.map((line) => ({ ...line, collections: [...groups].filter(([, entries]) => entries.has(Number(line.id))).map(([id]) => Number(id)) }));
}

const endpoint = (name) => {
  try {
    const value = new URL(process.env[name]);
    return value.protocol === "https:" ? value : null;
  } catch { return null; }
};

export function shippingCapabilities(config) {
  const raw = parseJson(process.env.SHIPPING_CARRIER_CATALOG, []);
  const providers = (Array.isArray(raw) ? raw : []).slice(0, 25).flatMap((provider) => {
    if (typeof provider?.name !== "string" || !provider.name.trim()) return [];
    const services = (Array.isArray(provider.services) ? provider.services : []).slice(0, 30).flatMap((service) =>
      typeof service?.id === "string" && service.id && typeof service.name === "string" && service.name
        ? [{ id: service.id.slice(0, 100), name: service.name.slice(0, 100) }] : []);
    return [{ name: provider.name.slice(0, 80), services }];
  });
  return {
    carrier: Boolean(config.integrations.carrier && endpoint("SHIPPING_CARRIER_URL")),
    geocoding: Boolean(config.integrations.geocoding && endpoint("SHIPPING_GEOCODER_URL")),
    providers,
  };
}

export function shippingAdapters(config, { fetcher = fetch } = {}) {
  const capabilities = shippingCapabilities(config);
  const deadline = Date.now() + 5000;
  async function post(url, token, payload) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return { status: "timeout" };
    try {
      const response = await fetcher(url, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(Math.min(2500, remaining)),
        headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify(payload),
      });
      return response.ok ? { status: "ok", data: await response.json() } : { status: "unavailable" };
    } catch (error) { return { status: error.name === "TimeoutError" ? "timeout" : "unavailable" }; }
  }
  return {
    carrier: async (input) => {
      if (!capabilities.carrier) return { status: "unavailable" };
      if (capabilities.providers.length && !capabilities.providers.some(({ name }) => name === input.provider)) return { status: "unavailable" };
      const result = await post(endpoint("SHIPPING_CARRIER_URL"), process.env.SHIPPING_CARRIER_TOKEN, input);
      if (result.status !== "ok") return result;
      const services = [];
      for (const row of Array.isArray(result.data?.services) ? result.data.services.slice(0, 100) : []) {
        if (!row || row.currency !== "GBP" || !Number.isSafeInteger(row.pence) || row.pence < 0 || row.pence > 10000000 ||
            typeof row.id !== "string" || typeof row.name !== "string" || !row.id || !row.name.trim()) continue;
        let timing;
        try { timing = transit(row.transit); } catch { timing = null; }
        services.push({ id: row.id.slice(0, 100), name: row.name.slice(0, 128), pence: row.pence, transit: timing });
      }
      return { status: "ok", services };
    },
    geocode: async (address) => {
      if (!capabilities.geocoding || !address) return null;
      const { data } = await post(endpoint("SHIPPING_GEOCODER_URL"), process.env.SHIPPING_GEOCODER_TOKEN, { address });
      if (!data?.verified || !Number.isFinite(data.lat) || !Number.isFinite(data.lon) || Math.abs(data.lat) > 90 || Math.abs(data.lon) > 180 ||
          typeof data.country !== "string") return null;
      return { lat: data.lat, lon: data.lon, country: data.country, region: data.region };
    },
  };
}
