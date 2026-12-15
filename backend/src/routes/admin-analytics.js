import { Router } from "express";
import { query, queryOne } from "../db.js";
import { bad, parseJson, str } from "../utils/http.js";

const r = Router();
const DAY = 86400000;
const HOUR = 3600000;
const sqlDate = (ms) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const money = (num) => Math.round(num * 100) / 100;
const count = (value) => Number(value ?? 0);

export function reportRange(start, end, now = Date.now(), comparisonStart) {
  const today = isoDay(now);
  const parse = (date) => {
    if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date)) throw bad("Enter a valid date range.");
    const timestamp = Date.parse(date + "T00:00:00Z");
    if (!Number.isFinite(timestamp) || isoDay(timestamp) !== date) throw bad("Enter a valid date range.");
    return timestamp;
  };
  const from = parse(start ?? isoDay(now - 6 * DAY));
  const through = parse(end ?? today);
  const span = through - from + DAY;
  if (span < DAY || span > 366 * DAY || through > parse(today)) throw bad("Choose a date range of up to 366 days ending today or earlier.");
  const to = Math.min(through + DAY, now);
  const previousFrom = comparisonStart ? parse(comparisonStart) : from - span;
  const previousTo = previousFrom + (to - from);
  if (comparisonStart && previousTo > now) throw bad("The comparison range cannot extend into the future.");
  const step = span === DAY ? HOUR : DAY;
  const period = (start, end) => ({ start, end,
    dates: [sqlDate(start), sqlDate(end)], label: isoDay(end - 1) === isoDay(start) ? isoDay(start) : `${isoDay(start)} – ${isoDay(end - 1)}` });
  return { current: period(from, to), previous: period(previousFrom, previousTo), step };
}

const ORDER_CTE = `WITH ranged_orders AS (
  SELECT o.*, COALESCE((
    SELECT SUM(d.amount) FROM JSON_TABLE(COALESCE(o.discounts,JSON_ARRAY()), '$[*]'
      COLUMNS(kind VARCHAR(20) PATH '$.kind', amount DECIMAL(10,2) PATH '$.amount')) d WHERE d.kind <> 'shipping'
  ),0) AS merchandise_discount,
  COALESCE((
    SELECT SUM(s.amount) FROM JSON_TABLE(COALESCE(o.discounts,JSON_ARRAY()), '$[*]'
      COLUMNS(kind VARCHAR(20) PATH '$.kind', amount DECIMAL(10,2) PATH '$.amount')) s WHERE s.kind = 'shipping'
  ),0) AS shipping_discount
  FROM orders o WHERE o.created_at >= ? AND o.created_at < ?
)`;
const dimensions = (field, from, where, dates) => query(
  `SELECT ${field} AS label, COUNT(*) AS value FROM ${from} WHERE ${where} GROUP BY label ORDER BY value DESC,label LIMIT 12`, dates);
const SOCIAL = `(s.channel='Social' OR (s.channel='Paid' AND s.referrer REGEXP '(^|\\\\.)(facebook|instagram|tiktok|pinterest|youtube|linkedin|reddit|x)\\\\.'))`;

async function periodStats(period, step) {
  const dateFormat = step === HOUR ? "%Y-%m-%d %H:00:00" : "%Y-%m-%d 00:00:00";
  const dates = period.dates;
  const [overview, buckets, traffic, trafficBuckets, devices, landings, referrers, socials, regions, channels, attributed, marketing, products, fulfillment, socialSales, sessionRegions] = await Promise.all([
    queryOne(`${ORDER_CTE} SELECT COUNT(*) AS orders, SUM(status <> 'cancelled') AS validOrders,
      SUM(status IN ('out_for_delivery','delivered')) AS fulfilled, SUM(status='cancelled') AS cancelled,
      SUM(subtotal) AS gross, SUM(merchandise_discount) AS discounts,
      SUM(IF(status='cancelled',subtotal-merchandise_discount,0)) AS reversals,
      SUM(IF(status<>'cancelled',subtotal-merchandise_discount,0)) AS net,
      SUM(IF(status<>'cancelled',fee,0)) AS grossShipping,
      SUM(IF(status<>'cancelled',shipping_discount,0)) AS shippingDiscounts,
      SUM(IF(status<>'cancelled',fee-shipping_discount,0)) AS shipping,
      SUM(IF(status<>'cancelled',total,0)) AS sales,
      COUNT(DISTINCT IF(status<>'cancelled',user_id,NULL)) AS customers,
      COUNT(DISTINCT IF(status<>'cancelled' AND EXISTS (
        SELECT 1 FROM orders history WHERE history.user_id=ranged_orders.user_id
          AND history.status<>'cancelled'
          AND (history.created_at < ranged_orders.created_at OR
            (history.created_at = ranged_orders.created_at AND history.id < ranged_orders.id))
      ),user_id,NULL)) AS returning FROM ranged_orders`, dates),
    query(`SELECT DATE_FORMAT(created_at, ?) AS bucket, COUNT(*) AS orders, SUM(status<>'cancelled') AS validOrders,
      SUM(IF(status<>'cancelled',total,0)) AS sales FROM orders
      WHERE created_at>=? AND created_at<? GROUP BY bucket ORDER BY bucket`, [dateFormat, ...dates]),
    queryOne(`SELECT COUNT(*) AS sessions, SUM(s.added_to_cart) AS added, SUM(s.reached_checkout) AS checkout,
      COALESCE(SUM(EXISTS(SELECT 1 FROM analytics_order_sessions os JOIN orders o ON o.id=os.order_id
        WHERE os.session_id=s.id AND o.status<>'cancelled')),0) AS converted
      FROM analytics_sessions s WHERE s.started_at>=? AND s.started_at<?`, dates),
    query(`SELECT DATE_FORMAT(s.started_at, ?) AS bucket, COUNT(*) AS sessions,
      SUM(EXISTS(SELECT 1 FROM analytics_order_sessions os JOIN orders o ON o.id=os.order_id
        WHERE os.session_id=s.id AND o.status<>'cancelled')) AS converted
      FROM analytics_sessions s WHERE s.started_at>=? AND s.started_at<? GROUP BY bucket ORDER BY bucket`, [dateFormat, ...dates]),
    dimensions("device", "analytics_sessions", "started_at>=? AND started_at<?", dates),
    dimensions("landing_path", "analytics_sessions", "started_at>=? AND started_at<?", dates),
    dimensions("COALESCE(NULLIF(referrer,''),channel)", "analytics_sessions", "started_at>=? AND started_at<?", dates),
    dimensions("s.referrer", "analytics_sessions s", `s.started_at>=? AND s.started_at<? AND s.referrer<>'' AND ${SOCIAL}`, dates),
    dimensions("delivery_city", "orders", "created_at>=? AND created_at<? AND status<>'cancelled' AND delivery_city<>''", dates),
    query(`SELECT IF(payment_method='manual','Manual orders','Online store') AS label, SUM(total) AS value FROM orders
      WHERE created_at>=? AND created_at<? AND status<>'cancelled' GROUP BY label ORDER BY value DESC`, dates),
    query(`SELECT COALESCE(NULLIF(s.referrer,''),s.channel,'Unattributed') AS label, SUM(o.total) AS value
      FROM orders o LEFT JOIN analytics_order_sessions os ON os.order_id=o.id LEFT JOIN analytics_sessions s ON s.id=os.session_id
      WHERE o.created_at>=? AND o.created_at<? AND o.status<>'cancelled' GROUP BY label ORDER BY value DESC LIMIT 12`, dates),
    query(`SELECT COALESCE(s.channel,'Unattributed') AS label,SUM(o.total) AS value,
      SUM(IF(COALESCE(${SOCIAL},0),o.total,0)) AS social
      FROM orders o LEFT JOIN analytics_order_sessions os ON os.order_id=o.id LEFT JOIN analytics_sessions s ON s.id=os.session_id
      WHERE o.created_at>=? AND o.created_at<? AND o.status<>'cancelled' GROUP BY label ORDER BY value DESC`, dates),
    query(`SELECT i.name AS label, SUM(i.qty) AS units, SUM(i.price*i.qty) AS value,
      MAX(p.stock) AS stock, COALESCE(MAX(JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.vendor'))),'') AS vendor
      FROM order_items i JOIN orders o ON o.id=i.order_id LEFT JOIN products p ON p.id=i.product_id
      WHERE o.created_at>=? AND o.created_at<? AND o.status<>'cancelled'
      GROUP BY i.product_id,i.name ORDER BY value DESC,label LIMIT 20`, dates),
    query(`SELECT status AS label, COUNT(*) AS value FROM orders WHERE created_at>=? AND created_at<? GROUP BY status ORDER BY value DESC`, dates),
    query(`SELECT s.referrer AS label,SUM(o.total) AS value FROM orders o JOIN analytics_order_sessions os ON os.order_id=o.id
      JOIN analytics_sessions s ON s.id=os.session_id WHERE o.created_at>=? AND o.created_at<? AND o.status<>'cancelled'
      AND s.referrer<>'' AND ${SOCIAL} GROUP BY label ORDER BY value DESC LIMIT 12`, dates),
    query(`SELECT o.delivery_city AS label,COUNT(DISTINCT s.id) AS value FROM analytics_sessions s
      JOIN analytics_order_sessions os ON os.session_id=s.id JOIN orders o ON o.id=os.order_id
      WHERE s.started_at>=? AND s.started_at<? AND o.status<>'cancelled' AND o.delivery_city<>''
      GROUP BY label ORDER BY value DESC LIMIT 12`, dates),
  ]);
  const salesBuckets = new Map(buckets.map((row) => [row.bucket, row]));
  const visitBuckets = new Map(trafficBuckets.map((row) => [row.bucket, row]));
  const points = Array.from({ length: Math.ceil((period.end - period.start) / step) }, (_, index) => {
    const key = sqlDate(period.start + index * step);
    const sales = salesBuckets.get(key) ?? {};
    const visit = visitBuckets.get(key) ?? {};
    return { time: key.replace(" ", "T") + "Z", sales: count(sales.sales), orders: count(sales.orders), sessions: count(visit.sessions),
      average: sales.validOrders ? money(Number(sales.sales) / Number(sales.validOrders)) : null,
      conversion: visit.sessions ? Number(visit.converted) / Number(visit.sessions) : null };
  });
  const metrics = Object.fromEntries(Object.entries({ ...overview, ...traffic }).map(([key, value]) => [key, count(value)]));
  metrics.average = metrics.validOrders ? money(metrics.sales / metrics.validOrders) : null;
  metrics.returningRate = metrics.customers ? metrics.returning / metrics.customers : null;
  metrics.conversion = metrics.sessions ? metrics.converted / metrics.sessions : null;
  const lists = { devices, landings, referrers, socials, regions, channels, attributed, marketing, products, fulfillment, socialSales, sessionRegions };
  for (const list of Object.values(lists)) for (const item of list) item.value = Number(item.value);
  for (const product of products) {
    product.units = Number(product.units);
    product.sellThrough = product.stock == null ? null : product.units / (product.units + Number(product.stock));
  }
  return { metrics, points, lists };
}

r.get("/overview", async (req, res) => {
  const range = reportRange(req.query.start, req.query.end, Date.now(), req.query.comparison);
  const [current, previous, tracking] = await Promise.all([
    periodStats(range.current, range.step), periodStats(range.previous, range.step),
    queryOne("SELECT DATE_FORMAT(MIN(started_at),'%Y-%m-%dT%H:%i:%sZ') AS since FROM analytics_sessions"),
  ]);
  const insights = ["sales","orders","fulfilled","sessions"].map((key) => ({
    key, current: current.metrics[key], previous: previous.metrics[key],
    change: previous.metrics[key] ? current.metrics[key] / previous.metrics[key] - 1 : null,
  })).filter((insight) => insight.current || insight.previous);
  res.set("Cache-Control", "no-store");
  res.json({ current: { ...current, label: range.current.label }, previous: { ...previous, label: range.previous.label },
    trackingSince: tracking.since, refreshedAt: new Date().toISOString(), currency: "GBP", timezone: "UTC", insights });
});

r.get("/cohorts", async (_req, res) => {
  const rows = await query(`WITH first_orders AS (
    SELECT user_id,DATE_FORMAT(MIN(created_at),'%Y-%m-01') AS cohort
      FROM orders WHERE status<>'cancelled' GROUP BY user_id
    ), recent_cohorts AS (
    SELECT user_id,cohort FROM first_orders
    WHERE cohort>=DATE_FORMAT(UTC_DATE() - INTERVAL 11 MONTH,'%Y-%m-01')
    ), sizes AS (
    SELECT cohort,COUNT(*) AS size FROM recent_cohorts GROUP BY cohort
    )
    SELECT c.cohort,s.size,TIMESTAMPDIFF(MONTH,c.cohort,DATE_FORMAT(o.created_at,'%Y-%m-01')) AS month,
      COUNT(DISTINCT c.user_id) AS customers FROM recent_cohorts c JOIN sizes s ON s.cohort=c.cohort
      JOIN orders o ON o.user_id=c.user_id AND o.status<>'cancelled' AND o.created_at>=c.cohort
    GROUP BY c.cohort,s.size,month ORDER BY c.cohort,month`);
  const cohorts = new Map();
  for (const row of rows) {
    if (!cohorts.has(row.cohort)) cohorts.set(row.cohort, { month: row.cohort, size: Number(row.size), rates: {} });
    cohorts.get(row.cohort).rates[row.month] = Number(row.customers) / Number(row.size);
  }
  res.json({ items: [...cohorts.values()], through: isoDay(Date.now()) });
});

r.get("/live", async (_req, res) => {
  const [rollup, devices, sources, pages] = await Promise.all([
    queryOne(`SELECT COUNT(*) AS sessions,SUM(added_to_cart) AS added,SUM(reached_checkout) AS checkout
      FROM analytics_sessions WHERE last_seen >= UTC_TIMESTAMP() - INTERVAL 5 MINUTE`),
    dimensions("device", "analytics_sessions", "last_seen >= UTC_TIMESTAMP() - INTERVAL 5 MINUTE", []),
    dimensions("channel", "analytics_sessions", "last_seen >= UTC_TIMESTAMP() - INTERVAL 5 MINUTE", []),
    dimensions("landing_path", "analytics_sessions", "last_seen >= UTC_TIMESTAMP() - INTERVAL 5 MINUTE", []),
  ]);
  res.set("Cache-Control", "no-store");
  res.json({ metrics: Object.fromEntries(Object.entries(rollup).map(([key,value]) => [key,count(value)])),
    devices, sources, pages, refreshedAt: new Date().toISOString() });
});

r.get("/settings", async (req, res) => {
  const row = await queryOne("SELECT settings FROM analytics_workspace WHERE user_id=?", [req.user.id]);
  res.json({ settings: parseJson(row?.settings, {}) });
});

r.put("/settings", async (req, res) => {
  const { salesTarget, orderTarget, reports } = req.body ?? {};
  const sales = Number(salesTarget ?? 0), orders = Number(orderTarget ?? 0);
  if (!Number.isFinite(sales) || sales < 0 || sales > 100000000 || !Number.isInteger(orders) || orders < 0 || orders > 10000000 ||
    !Array.isArray(reports) || reports.length > 30) throw bad("Enter valid targets and save up to 30 reports.");
  const settings = { salesTarget: money(sales), orderTarget: orders, reports: reports.map((report) => {
    const name = str(report?.name, 100);
    if (!name || !["sales", "orders", "average", "sessions", "conversion"].includes(report.metric)) throw bad("Name the report and choose a valid metric.");
    reportRange(report.start, report.end, Date.now(), report.comparison);
    return { name, metric: report.metric, start: report.start, end: report.end, comparison: report.comparison || "" };
  }) };
  await query("INSERT INTO analytics_workspace (user_id,settings) VALUES (?,?) ON DUPLICATE KEY UPDATE settings=VALUES(settings)",
    [req.user.id, JSON.stringify(settings)]);
  res.json({ settings });
});

export default r;
