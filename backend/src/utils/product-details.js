import { bad, money, parseJson, str } from "./http.js";

const TEXT_FIELDS = {
  description: 5000, productType: 120, vendor: 160, collections: 500, tags: 500,
  options: 1000, unitPriceLabel: 60, sku: 80, barcode: 80, packageName: 120,
  origin: 100, hsCode: 20, metafields: 3000, disclosures: 2000,
  seoTitle: 70, seoDescription: 320,
};
const NUMERIC_FIELDS = {
  compareAtPrice: "Compare-at price", costPerItem: "Cost per item", unitPrice: "Unit price",
  weight: "Weight", length: "Length", width: "Width", height: "Height",
};

export function productDetails(input, stored) {
  if (input !== undefined && (!input || typeof input !== "object" || Array.isArray(input))) {
    throw bad("Product details must be an object.");
  }
  const details = { ...parseJson(stored, {}) };
  for (const [key, max] of Object.entries(TEXT_FIELDS)) {
    if (Object.hasOwn(input ?? {}, key)) {
      if (typeof input[key] !== "string") throw bad("Product text fields must contain text.");
      details[key] = str(input[key], max);
    }
  }
  for (const [key, label] of Object.entries(NUMERIC_FIELDS)) {
    if (!Object.hasOwn(input ?? {}, key)) continue;
    const value = input[key];
    if (value === "" || value === null) {
      details[key] = null;
      continue;
    }
    const number = typeof value === "number" || typeof value === "string" && value.trim() ? Number(value) : NaN;
    if (!Number.isFinite(number) || number < 0 || number > 100000) throw bad(`Enter a valid ${label.toLowerCase()}.`);
    details[key] = ["compareAtPrice", "costPerItem", "unitPrice"].includes(key) ? money(number) : number;
  }
  for (const [key, choices] of [["weightUnit", ["g", "kg", "oz", "lb"]], ["dimensionUnit", ["cm", "in"]]]) {
    if (!Object.hasOwn(input ?? {}, key)) continue;
    if (!choices.includes(input[key])) throw bad("Choose a valid shipping unit.");
    details[key] = input[key];
  }
  for (const key of ["chargeTax", "requiresShipping"]) {
    if (!Object.hasOwn(input ?? {}, key)) continue;
    if (typeof input[key] !== "boolean") throw bad("Product settings must be true or false.");
    details[key] = input[key];
  }
  return details;
}
