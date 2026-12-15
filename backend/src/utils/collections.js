import { bad, parseJson, str } from "./http.js";

const NUMERIC = new Set(["price", "compareAtPrice", "stock"]);
const TEXT = new Set(["category", "tag", "title", "productType", "unit", "vendor"]);
const OPERATORS = {
  number: ["eq", "lt", "lte", "gt", "gte"],
  text: ["eq", "contains", "starts"],
};

export const collectionConfig = (row) => parseJson(row.collection_config, null) || { mode: "assigned" };

export function readCollectionConfig(input) {
  if (!["assigned", "manual", "automatic"].includes(input?.mode)) throw bad("Choose a collection membership type.");
  const config = { mode: input.mode, seoTitle: str(input.seoTitle, 70), seoDescription: str(input.seoDescription, 320) };
  if (input.mode === "manual") {
    if (!Array.isArray(input.productIds) || input.productIds.length > 1000 ||
      input.productIds.some((id) => !/^[1-9]\d{0,19}$/.test(String(id)))) throw bad("Choose up to 1,000 valid products.");
    config.productIds = [...new Set(input.productIds.map(String))];
  }
  if (input.mode === "automatic") {
    if (!Array.isArray(input.rules) || !input.rules.length || input.rules.length > 20) throw bad("Add 1 to 20 conditions.");
    config.match = input.match === "any" ? "any" : "all";
    config.rules = input.rules.map((rule, index) => {
      const { field, operator } = rule ?? {};
      const value = str(rule?.value, 160);
      const numeric = NUMERIC.has(field);
      const supported = numeric ? OPERATORS.number : TEXT.has(field) ? OPERATORS.text : field === "status" ? ["eq"] : [];
      if (!supported.includes(operator) || !value ||
        (numeric && (!/^\d+(?:\.\d+)?$/.test(value) || Number(value) > 2147483647)) ||
        (field === "status" && !["active", "hidden"].includes(value))) {
        throw bad(`Complete condition ${index + 1} with a valid value.`);
      }
      return { field, operator, value };
    });
  }
  return config;
}

export function collectionProducts(collectionId, config, products) {
  if (config.mode === "manual") {
    const positions = new Map(config.productIds.map((id, index) => [String(id), index]));
    return products.filter((product) => positions.has(String(product.id)))
      .sort((a, b) => positions.get(String(a.id)) - positions.get(String(b.id)));
  }
  if (config.mode !== "automatic") return products.filter((product) => String(product.category_id) === String(collectionId));
  return products.filter((product) => {
    const details = parseJson(product.details, {}) || {};
    const values = {
      category: product.c_title, title: product.name, price: product.price, stock: product.stock,
      tag: [product.tag, ...String(details.tags ?? "").split(",")].map((tag) => tag.trim().toLowerCase()),
      unit: product.unit, status: product.is_active && product.c_is_active ? "active" : "hidden",
      compareAtPrice: details.compareAtPrice, productType: details.productType, vendor: details.vendor,
    };
    const results = config.rules.map(({ field, operator, value }) => {
      const actual = values[field];
      if (actual == null || actual === "") return false;
      if (NUMERIC.has(field)) {
        const a = Number(actual), b = Number(value);
        return { eq: a === b, lt: a < b, lte: a <= b, gt: a > b, gte: a >= b }[operator];
      }
      const expected = value.toLowerCase();
      const candidates = Array.isArray(actual) ? actual : [String(actual).toLowerCase()];
      return candidates.some((candidate) => operator === "contains" ? candidate.includes(expected)
        : operator === "starts" ? candidate.startsWith(expected) : candidate === expected);
    });
    return config.match === "any" ? results.some(Boolean) : results.every(Boolean);
  });
}
