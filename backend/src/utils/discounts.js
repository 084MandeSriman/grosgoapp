import { bad, parseJson, str } from "./http.js";
import { collectionConfig, collectionProducts } from "./collections.js";

export const TYPES = ["product", "order", "buy_get", "shipping"];
const CLASSES = ["product", "order", "shipping"];
const pence = (value) => Math.round(Number(value) * 100);

function quantity(value, label, max = 1000000) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max) throw bad(`Enter a valid ${label}.`);
  return number;
}

function amount(value, label, max = 1000000) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > max || pence(number) < 1) throw bad(`Enter a valid ${label}.`);
  return pence(number) / 100;
}

function ids(values) {
  if (!Array.isArray(values) || !values.length || values.length > 200 ||
    values.some((id) => !/^[1-9]\d{0,19}$/.test(String(id)))) throw bad("Select 1 to 200 eligible records.");
  return [...new Set(values.map(String))];
}

function target(input) {
  const scope = input?.scope;
  if (!["all", "products", "collections"].includes(scope)) throw bad("Choose which products are eligible.");
  return { scope, ids: scope === "all" ? [] : ids(input.ids) };
}

function minimum(input, required = false) {
  const type = input?.type ?? "none";
  if (type === "quantity") return { type, value: quantity(input.value, "minimum quantity") };
  if (type === "spend") return { type, value: amount(input.value, "minimum spend") };
  if (type !== "none" || required) throw bad("Set a qualifying quantity or spend.");
  return { type, value: null };
}

export function utcSql(value) {
  return new Date(value).toISOString().slice(0, 19).replace("T", " ");
}

function schedule(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) ||
    !Number.isFinite(Date.parse(value))) throw bad(`Enter a valid ${label}.`);
  return utcSql(value);
}

export function readDiscount(body) {
  const title = str(body?.title, 160);
  const kind = body?.kind;
  if (!title || !TYPES.includes(kind) || !["code", "automatic"].includes(body.method)) throw bad("Enter a name, type and method.");
  const code = body.method === "code" ? str(body.code, 40).toUpperCase() : null;
  if (code !== null && !/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code)) throw bad("Use a code with 2 to 40 letters, numbers, hyphens or underscores.");
  const start = schedule(body.startsAt, "start date");
  const end = body.endsAt ? schedule(body.endsAt, "end date") : null;
  if (end && end <= start) throw bad("The end date must be after the start date.");
  if (typeof body.enabled !== "boolean") throw bad("Choose whether the discount is enabled.");
  const input = body.config ?? {};
  const config = {
    tags: str(input.tags, 500),
    customers: input.eligibility === "selected" ? ids(input.customers) : [],
    limit: input.limit ? quantity(input.limit, "total usage limit") : null,
    once: input.once === true,
    combines: Array.isArray(input.combines) ? CLASSES.filter((value) => input.combines.includes(value)) : [],
    minimum: minimum(input.minimum, kind === "buy_get"),
  };
  if (kind !== "shipping") {
    const permitted = kind === "buy_get" ? ["percent", "fixed", "free"] : ["percent", "fixed"];
    if (!permitted.includes(input.valueType)) throw bad("Choose a discount value type.");
    config.valueType = input.valueType;
    config.value = input.valueType === "free" ? 0 : amount(input.value, "discount value", input.valueType === "percent" ? 100 : undefined);
  }
  if (kind === "shipping") config.maxFee = input.maxFee ? amount(input.maxFee, "maximum shipping rate") : null;
  if (kind === "product" && config.valueType === "fixed") config.fixedOnce = input.fixedOnce === true;
  if (kind === "product" || kind === "buy_get") config.target = target(input.target);
  if (kind === "buy_get") {
    config.reward = target(input.reward);
    config.rewardQty = quantity(input.rewardQty, "reward quantity", 99);
    config.maxPerOrder = input.maxPerOrder ? quantity(input.maxPerOrder, "uses per order", 10000) : null;
  }
  return [title, code, kind, body.enabled, start, end, JSON.stringify(config)];
}

const classOf = (discount) => discount.kind === "buy_get" ? "product" : discount.kind;
function meets(rule, lines) {
  if (rule.type === "quantity") return lines.reduce((sum, line) => sum + line.qty, 0) >= rule.value;
  if (rule.type === "spend") return lines.reduce((sum, line) => sum + line.cents * line.qty, 0) >= pence(rule.value);
  return true;
}

function saving(config, cents) {
  if (config.valueType === "free") return cents;
  if (config.valueType === "percent") return Math.min(cents, Math.round(cents * config.value / 100));
  return Math.min(cents, pence(config.value));
}

function buyGet(config, buyLines, rewardLines) {
  const stock = new Map([...buyLines, ...rewardLines].map((line) => [String(line.id), line.qty]));
  const buys = new Set(buyLines.map((line) => String(line.id)));
  const rewards = new Set(rewardLines.map((line) => String(line.id)));
  const rewardOrder = rewardLines.filter((line) => saving(config, line.cents) > 0)
    .sort((a, b) => Number(buys.has(String(a.id))) - Number(buys.has(String(b.id))) || a.cents - b.cents);
  const buyOrder = [...buyLines].sort((a, b) => Number(rewards.has(String(a.id))) - Number(rewards.has(String(b.id))) ||
    (config.minimum.type === "spend" ? b.cents - a.cents : 0));
  let total = 0;
  for (let use = 0; use < (config.maxPerOrder ?? Infinity); use++) {
    let remaining = config.rewardQty, discount = 0;
    for (const line of rewardOrder) {
      const id = String(line.id), take = Math.min(remaining, stock.get(id));
      stock.set(id, stock.get(id) - take);
      remaining -= take;
      discount += take * saving(config, line.cents);
      if (!remaining) break;
    }
    if (remaining || !discount) break;
    const bySpend = config.minimum.type === "spend";
    remaining = bySpend ? pence(config.minimum.value) : config.minimum.value;
    for (const line of buyOrder) {
      const id = String(line.id), units = bySpend ? line.cents : 1;
      if (!units) continue;
      const take = Math.min(stock.get(id), Math.ceil(remaining / units));
      stock.set(id, stock.get(id) - take);
      remaining -= take * units;
      if (remaining <= 0) break;
    }
    if (remaining > 0) break;
    total += discount;
  }
  return total;
}

export function priceDiscounts(lines, baseFee, discounts, collections, requestedCode) {
  const basket = lines.map((line) => ({ ...line, cents: pence(line.price) }));
  const subtotal = basket.reduce((sum, line) => sum + line.cents * line.qty, 0);
  const fee = pence(baseFee);
  const byClass = { product: [null], order: [null], shipping: [null] };
  const collectionIds = new Map(collections.map((row) => [String(row.id),
    new Set(collectionProducts(row.id, collectionConfig(row), basket).map((item) => String(item.id)))]));
  const matching = (scope) => scope.scope === "all" ? basket : basket.filter((line) => scope.scope === "products"
    ? scope.ids.includes(String(line.id)) : scope.ids.some((id) => collectionIds.get(id)?.has(String(line.id))));

  for (const row of discounts) {
    const config = row.config;
    const kind = classOf(row);
    const eligible = config.target ? matching(config.target) : basket;
    if (row.kind !== "buy_get" && !meets(config.minimum, eligible)) continue;
    let benefit;
    if (row.kind === "buy_get") benefit = buyGet(config, eligible, matching(config.reward));
    else if (row.kind === "product") {
      benefit = config.fixedOnce ? saving(config, eligible.reduce((sum, line) => sum + line.qty * line.cents, 0))
        : eligible.reduce((sum, line) => sum + line.qty * saving(config, line.cents), 0);
    }
    else if (row.kind === "shipping") benefit = config.maxFee != null && fee > pence(config.maxFee) ? 0 : fee;
    else benefit = saving(config, subtotal);
    if (benefit > 0) byClass[kind].push({ ...row, benefit, kind });
  }

  let best = [], bestAmount = -1;
  for (const product of byClass.product) for (const order of byClass.order) for (const shipping of byClass.shipping) {
    const group = [product, order, shipping].filter(Boolean);
    if (requestedCode && !group.some((row) => row.code === requestedCode)) continue;
    if (!group.every((row) => group.every((other) => row === other || row.config.combines.includes(other.kind)))) continue;
    const actual = group.map((row) => ({ id: row.id, title: row.title, code: row.code, kind: row.kind,
      amount: row.kind === "order" ? saving(row.config, subtotal - (product?.benefit ?? 0)) : row.benefit }))
      .filter((row) => row.amount > 0);
    if (requestedCode && !actual.some((row) => row.code === requestedCode)) continue;
    const sum = actual.reduce((total, row) => total + row.amount, 0);
    if (sum > bestAmount) { best = actual; bestAmount = sum; }
  }
  if (bestAmount < 0) throw bad("This discount code is unavailable or your basket does not meet its requirements.");
  return {
    subtotal: subtotal / 100,
    fee: fee / 100,
    total: (subtotal + fee - bestAmount) / 100,
    discount: bestAmount / 100,
    discounts: best.map((row) => ({ ...row, amount: row.amount / 100 })),
  };
}

export async function checkoutDiscounts(dbQuery, userId, lines, fee, input, lock = false) {
  const code = String(input ?? "").trim().toUpperCase();
  if (code && !/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code)) throw bad("Enter a valid discount code.");
  const [rows] = await dbQuery(`SELECT id,title,code,kind,config FROM discounts
    WHERE enabled=1 AND archived_at IS NULL AND starts_at <= UTC_TIMESTAMP()
      AND (ends_at IS NULL OR ends_at > UTC_TIMESTAMP()) AND (code IS NULL OR code=?)
    ORDER BY id ${lock ? "FOR UPDATE" : ""}`, [code]);
  const eligible = rows.map((row) => ({ ...row, config: parseJson(row.config, {}) }))
    .filter(({ config }) => !config.customers.length || config.customers.includes(String(userId)));
  const ids = eligible.filter(({ config }) => config.limit || config.once).map(({ id }) => id);
  const [counts] = ids.length ? await dbQuery(`SELECT discount_id, COUNT(*) AS used, SUM(user_id = ?) AS usedByCustomer
    FROM discount_redemptions WHERE discount_id IN (?) GROUP BY discount_id`, [userId, ids]) : [[]];
  const used = new Map(counts.map((row) => [String(row.discount_id), row]));
  const available = eligible.filter(({ id, config }) => {
    const count = used.get(String(id));
    return (!config.limit || Number(count?.used ?? 0) < config.limit) && (!config.once || !Number(count?.usedByCustomer ?? 0));
  });
  const collectionIds = [...new Set(available.flatMap(({ config }) => [config.target, config.reward]
    .filter((scope) => scope?.scope === "collections").flatMap((scope) => scope.ids)))];
  const [collections] = collectionIds.length ? await dbQuery("SELECT id,collection_config FROM categories WHERE id IN (?)", [collectionIds]) : [[]];
  return priceDiscounts(lines, fee, available, collections, code);
}
