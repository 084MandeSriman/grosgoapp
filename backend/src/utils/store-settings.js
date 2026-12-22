import { pool } from "../db.js";
import { bad, emailOk, parseJson, str } from "./http.js";
import { paymentDefaults, readPaymentSettings } from "./payment-settings.js";

const addressFields = { Address1: 150, Address2: 150, City: 80, Region: 80, Postcode: 20, Country: 80 };
const generalFields = {
  businessNickname: 120, businessPhone: 40, businessPhoneCountry: 2,
  businessName: 120, businessType: 80, phone: 40, storeAddressName: 120,
  ...Object.fromEntries(["business", "store"].flatMap((prefix) =>
    Object.entries(addressFields).map(([field, length]) => [prefix + field, length]))),
};
const defaults = {
  payments: paymentDefaults,
  general: {
    ...Object.fromEntries(Object.keys(generalFields).map((key) => [key, ""])),
    name: "GrosGo", supportEmail: "GrosGo.london@outlook.com", orderPrefix: "GG-", orderSuffix: "",
  },
  shipping: { fee: 2.5, freeFrom: 35, deliverySlots: ["Today, 6pm – 8pm", "Tomorrow, 10am – 12pm", "Tomorrow, 2pm – 4pm"] },
  checkout: { note: "" },
  accounts: { registration: true },
  privacy: { analytics: true },
  locations: { sutton: "GrosGo Sutton", shop: "Shop location" },
  policies: { privacy: "", terms: "", returns: "" },
};

export const settingSections = Object.keys(defaults);

export async function storeSettings(sections = settingSections, dbQuery = pool.query.bind(pool)) {
  const [rows] = await dbQuery("SELECT section,value FROM store_settings WHERE section IN (?)", [sections]);
  const values = new Map(rows.map((row) => [row.section, parseJson(row.value, {})]));
  return Object.fromEntries(sections.map((section) => [section, { ...defaults[section], ...values.get(section) }]));
}

export function mergeStoreAddress(current, input) {
  const next = { ...current };
  for (const key of ["storeAddress1", "storeAddress2", "storeCity", "storePostcode"]) {
    const raw = input?.[key] ?? (key === "storeAddress2" ? "" : null);
    if (typeof raw !== "string" || raw.trim().length > generalFields[key] || (key !== "storeAddress2" && !raw.trim())) {
      throw bad("Check the store address, city and postcode.");
    }
    next[key] = raw.trim();
  }
  next.storeRegion = "";
  next.storeCountry = current.businessCountry || current.storeCountry || "United Kingdom";
  next.storeAddressName = current.businessName || current.storeAddressName || current.name;
  next.storeAddressPublished = true;
  return next;
}

export function publicStoreAddress(settings) {
  if (!settings.storeAddressPublished) return "";
  return [settings.storeAddress1, settings.storeAddress2, settings.storeCity, settings.storePostcode, settings.storeCountry]
    .filter(Boolean).join(", ");
}

export function readSetting(section, input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw bad("Enter valid settings.");
  switch (section) {
    case "payments": return readPaymentSettings(input);
    case "general": {
      const name = str(input.name, 80), supportEmail = str(input.supportEmail, 190);
      if (!name || !emailOk(supportEmail)) throw bad("Enter a store name and valid support email.");
      const orderPrefix = input.orderPrefix ?? defaults.general.orderPrefix;
      const orderSuffix = input.orderSuffix ?? defaults.general.orderSuffix;
      if (![orderPrefix, orderSuffix].every((value) => typeof value === "string" && /^[a-z0-9#_-]*$/i.test(value))
        || orderPrefix.length + orderSuffix.length > 14) {
        throw bad("Use up to 14 characters across the order prefix and suffix. Allowed characters are letters, numbers, #, hyphens and underscores.");
      }
      const details = Object.fromEntries(Object.entries(generalFields).map(([key, length]) => {
        const value = input[key] ?? "";
        if (typeof value !== "string" || value.trim().length > length) throw bad("Check the length of your business and contact details.");
        return [key, value.trim()];
      }));
      const required = {
        businessCountry: "business country", businessType: "business type", businessName: "registered legal business name",
        businessNickname: "nickname", businessAddress1: "business address", businessCity: "city",
        businessPostcode: "postcode", businessPhoneCountry: "phone country", businessPhone: "business phone number",
      };
      for (const [key, label] of Object.entries(required)) {
        if (!details[key]) throw bad(`Please provide a ${label}.`);
      }
      if (!/^[A-Z]{2}$/.test(details.businessPhoneCountry) || !/^\+[1-9]\d{6,14}$/.test(details.businessPhone)) {
        throw bad("Enter a valid international business phone number.");
      }
      if (details.phone && (!/^\+?[0-9(). -]+$/.test(details.phone) || details.phone.replace(/\D/g, "").length < 7)) {
        throw bad("Enter a valid store phone number.");
      }
      return { ...details, name, supportEmail, orderPrefix, orderSuffix };
    }
    case "shipping": {
      const fee = Number(input.fee), freeFrom = Number(input.freeFrom);
      if (input.fee === "" || input.freeFrom === "" || input.fee == null || input.freeFrom == null ||
        ![fee, freeFrom].every((value) => Number.isFinite(value) && value >= 0 && value <= 10000)) {
        throw bad("Enter a valid delivery fee and free delivery threshold.");
      }
      const slots = input.deliverySlots;
      if (!Array.isArray(slots) || slots.length < 1 || slots.length > 12 || slots.some((slot) => typeof slot !== "string" || !slot.trim() || slot.length > 80)) {
        throw bad("Enter 1 to 12 delivery windows, up to 80 characters each.");
      }
      return { fee: Math.round(fee * 100) / 100, freeFrom: Math.round(freeFrom * 100) / 100,
        deliverySlots: [...new Set(slots.map((slot) => slot.trim()))] };
    }
    case "checkout": return { note: str(input.note, 300) };
    case "accounts":
    case "privacy": {
      const field = section === "accounts" ? "registration" : "analytics";
      if (typeof input[field] !== "boolean") throw bad("Choose whether the setting is enabled.");
      return { [field]: input[field] };
    }
    case "locations": {
      const sutton = str(input.sutton, 80), shop = str(input.shop, 80);
      if (!sutton || !shop || sutton.toLowerCase() === shop.toLowerCase()) throw bad("Enter two distinct location names.");
      return { sutton, shop };
    }
    case "policies": return { privacy: str(input.privacy, 12000), terms: str(input.terms, 12000), returns: str(input.returns, 12000) };
    default: throw bad("Choose a valid settings section.");
  }
}
