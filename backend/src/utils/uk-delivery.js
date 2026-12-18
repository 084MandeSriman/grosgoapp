import { distanceKm } from "./shipping-engine.js";
import { referenceShipping } from "./shipping-config.js";
import { bad, HttpError } from "./http.js";

const postcodePattern = /\b(?:GIR|[A-Z]{1,2}\d[A-Z\d]?)\s*\d[A-Z]{2}\b/i;
const cache = new Map();
const postcodeRegions = { England: "ENG", Scotland: "SCT", Wales: "WLS", "Northern Ireland": "NIR" };

export function shopPostcode(settings, general) {
  const address = settings.locations?.find(location => location.id === "shop")?.address;
  const origin = address?.trim() || general.storePostcode?.trim() || referenceShipping.origin.address;
  const postcode = origin.match(postcodePattern)?.[0];
  if (!postcode) throw new HttpError(503, "The shop postcode is missing. Please contact the store.");
  return postcode;
}

function normalise(value) {
  const code = String(value ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (code.match(postcodePattern)?.[0] !== code) throw bad("Enter a full UK postcode, for example TW13 5BS.");
  return code;
}

async function lookup(code) {
  const cached = cache.get(code);
  if (cached && cached.until > Date.now()) return cached.point;
  try {
    const response = await fetch("https://api.postcodes.io/postcodes/" + encodeURIComponent(code), {
      signal: AbortSignal.timeout(4500),
    });
    if (response.status === 404) throw bad("Postcode not found. Check your UK postcode.");
    if (!response.ok) throw new Error();
    const { result } = await response.json();
    const point = { lat: result.latitude, lon: result.longitude, region: postcodeRegions[result.country] ?? "" };
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) throw new Error();
    if (cache.size >= 1000) cache.delete(cache.keys().next().value);
    cache.set(code, { point, until: Date.now() + 86400000 });
    return point;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(503, "Unable to check delivery distance. Please try again.");
  }
}

export async function ukPostcodeRegion(postcode) {
  return (await lookup(normalise(postcode))).region;
}

export async function deliveryMiles(origin, destination, geocode = lookup) {
  const from = normalise(origin);
  const to = normalise(destination);
  const [shop, customer] = await Promise.all([geocode(from), from === to ? null : geocode(to)]);
  return distanceKm(shop, customer ?? shop) / 1.609344;
}

export function deliveryRate(subtotal, miles) {
  if (!Number.isFinite(miles) || miles < 0) throw bad("Unable to calculate delivery distance.");
  const free = miles <= 3 && Math.round(subtotal * 100) > 3500;
  return {
    id: free ? "free-local" : "standard",
    kind: free ? "local" : "shipping",
    name: free ? "Free Delivery" : "Standard Delivery",
    price: free ? 0 : 699,
    details: free ? "Local delivery within 3 miles" : "Delivery in 1–3 days",
    distanceMiles: miles,
  };
}

export function checkoutPhone(value) {
  const phone = String(value ?? "").trim();
  if (!/^\+44\d{10}$/.test(phone)) throw bad("Enter exactly 10 digits after +44.");
  return phone;
}

