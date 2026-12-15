import { useEffect, useRef, useState } from "react";
import { Activity, BarChart3, CalendarDays, Download, Plus, RefreshCw, Target, Trash2 } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../api.js";
import { Confirm, Field, Modal, Spinner, money, useToast } from "../ui.jsx";
import "./analytics.css";

const PATH = "/admin/analytics";
const API = "/admin/analytics";
const DAY = 86400000;
const iso = (value) => new Date(value).toISOString().slice(0, 10);
const whole = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });
const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const shortTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const METRICS = {
  sales: ["Total sales", money], orders: ["Orders", whole.format],
  average: ["Average order value", money], sessions: ["Sessions", whole.format],
  conversion: ["Conversion rate", percent.format], fulfilled: ["Orders fulfilled", whole.format],
  gross: ["Gross sales", money], returningRate: ["Returning customer rate", percent.format],
};
const EMPTY_SETTINGS = { salesTarget: 0, orderTarget: 0, reports: [] };
const preset = (days) => ({ start: iso(Date.now() - (days - 1) * DAY), end: iso(Date.now()), comparison: "" });
const formatAmount = (format, value) => value == null ? "—" : format(value);

function useAnalytics(path, revision) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!path) return;
    let active = true;
    api(API + path).then((data) => { if (active) setResult({ path, revision, data }); })
      .catch((error) => { if (active) setResult({ path, revision, error: error.message }); });
    return () => { active = false; };
  }, [path, revision]);
  const current = path && result?.path === path ? result : null;
  return { ...current, pending: !!path && current?.revision !== revision };
}

function Panel({ title, children, className = "" }) {
  return <section className={`ad-card analytics-panel ${className}`}><h2>{title}</h2>{children}</section>;
}

function NoData({ text = "No activity in this date range." }) {
  return <p className="analytics-empty">{text}</p>;
}

function Difference({ value, previous, formatter = percent.format }) {
  if (value == null || previous == null) return null;
  const difference = value - previous;
  const text = previous === 0 ? (difference > 0 ? "New activity" : "No change")
    : `${difference > 0 ? "+" : ""}${formatter(difference / previous)}`;
  return <small className={`analytics-change ${difference < 0 ? "negative" : ""}`}>{text}</small>;
}

function LineChart({ current, previous, metric, title }) {
  const canvas = useRef(null);
  const [label, format] = METRICS[metric];
  const data = current.points;
  const comparison = previous.points;
  const hourly = data[0] && data[1] && Date.parse(data[1].time) - Date.parse(data[0].time) === 3600000;
  const formatTime = (time) => (hourly ? shortTime : dateLabel).format(new Date(time));
  const hasData = [...data, ...comparison].some((point) => point[metric] != null && point[metric] !== 0);
  useEffect(() => {
    if (!canvas.current) return;
    const node = canvas.current;
    function draw() {
      const ctx = node.getContext("2d");
      if (!ctx) return;
      const width = node.clientWidth, height = node.clientHeight;
      if (width < 100 || height < 100) return;
      const dpr = window.devicePixelRatio || 1;
      node.width = width * dpr; node.height = height * dpr; ctx.scale(dpr, dpr);
      const widthPad = metric === "sales" || metric === "average" ? 61 : 49;
      const bottom = height - 27, top = 14, right = width - 12;
      const maximum = Math.max(...[...data, ...comparison].map((point) => point[metric] ?? 0), metric === "conversion" ? .01 : 1);
      const length = Math.max(data.length, comparison.length);
      const x = (index) => widthPad + (right - widthPad) * (length <= 1 ? .5 : index / (length - 1));
      const y = (value) => bottom - value / maximum * (bottom - top);
      ctx.font = "11px DM Sans, sans-serif";
      ctx.fillStyle = "#51624b";
      ctx.strokeStyle = "#e3eadf";
      ctx.textBaseline = "middle";
      for (let index = 0; index <= 3; index++) {
        const level = maximum * index / 3;
        ctx.beginPath(); ctx.moveTo(widthPad, y(level)); ctx.lineTo(right, y(level)); ctx.stroke();
        ctx.fillText(format(level), 2, y(level), widthPad - 6);
      }
      ctx.textAlign = "center";
      const ticks = Math.max(1, Math.floor(width / 95));
      const indices = new Set(Array.from({ length: Math.min(ticks + 1, data.length) }, (_, index) =>
        Math.round(index * (data.length - 1) / Math.max(1, Math.min(ticks, data.length - 1)))));
      for (const index of indices) ctx.fillText(formatTime(data[index].time), x(index), bottom + 17);
      function plot(points, color, dashed) {
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
        ctx.setLineDash(dashed ? [5, 4] : []);
        ctx.beginPath();
        let connected = false;
        const dots = [];
        for (const [index, point] of points.entries()) {
          const value = point[metric];
          if (value == null) { connected = false; continue; }
          const coords = [x(index), y(value)];
          if (connected) ctx.lineTo(...coords);
          else ctx.moveTo(...coords);
          connected = true;
          if (points.length <= 15) dots.push(coords);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        for (const point of dots) { ctx.beginPath(); ctx.arc(...point, 2.5, 0, Math.PI * 2); ctx.fill(); }
      }
      plot(comparison, "#b57247", true);
      plot(data, "#507343", false);
    }
    const observer = new ResizeObserver(draw);
    observer.observe(node);
    draw();
    return () => observer.disconnect();
  }, [data, comparison, metric, format, hourly]);

  return <Panel title={title || `${label} over time`}>
    <div className="analytics-chart-total"><strong>{formatAmount(format, current.metrics[metric])}</strong>
      <Difference value={current.metrics[metric]} previous={previous.metrics[metric]} /></div>
    {hasData ? <>
      <canvas ref={canvas} className="analytics-line" role="img" aria-label={`${label} from ${current.label}, compared with ${previous.label}. Data is available in the table below.`} />
      <div className="analytics-chart-key"><span>{current.label}</span><span>{previous.label}</span></div>
      <details className="analytics-data-table"><summary>View chart data</summary>
        <div className="ad-table-wrap"><table className="ad-table">
          <thead><tr><th scope="col">Current (UTC)</th><th scope="col">{label}</th><th scope="col">Comparison (UTC)</th><th scope="col">{label}</th></tr></thead>
          <tbody>{Array.from({ length: Math.max(data.length, comparison.length) }, (_, index) => <tr key={index}>
            <td>{data[index] ? formatTime(data[index].time) : "—"}</td><td>{formatAmount(format, data[index]?.[metric])}</td>
            <td>{comparison[index] ? formatTime(comparison[index].time) : "—"}</td><td>{formatAmount(format, comparison[index]?.[metric])}</td>
          </tr>)}</tbody>
        </table></div>
      </details>
    </> : <NoData />}
  </Panel>;
}

function Ranked({ title, items = [], previous = [], format = whole.format, empty }) {
  const prior = new Map(previous.map((row) => [row.label, Number(row.value)]));
  const rows = items.map((row) => ({ label: row.label, value: Number(row.value), before: prior.get(row.label) }));
  const current = new Set(rows.map((row) => row.label));
  const values = [...rows, ...previous.filter((row) => !current.has(row.label)).map((row) => ({ label: row.label, value: 0, before: Number(row.value) }))]
    .sort((a, b) => b.value - a.value || (b.before || 0) - (a.before || 0)).slice(0, 8);
  const max = Math.max(1, ...values.map((row) => Math.max(row.value, row.before || 0)));
  return <Panel title={title}>
    {values.length ? <ul className="analytics-ranked">{values.map((row) => <li key={row.label}>
      <div><span>{row.label}</span><strong>{format(row.value)}</strong></div>
      <span className="analytics-bar" aria-hidden="true"><i style={{ width: `${row.value / max * 100}%` }} /></span>
      {row.before != null && <small>Previous period · {format(row.before)}</small>}
    </li>)}</ul> : <NoData text={empty} />}
  </Panel>;
}

function Cohorts({ data, error }) {
  const now = data && new Date(data.through + "T00:00:00Z");
  const lastMonth = now ? now.getUTCFullYear() * 12 + now.getUTCMonth() : 0;
  return <Panel title="Customer cohorts" className="analytics-span-two">
    <p className="ad-muted">Repeat purchasing by month after a customer’s first order.</p>
    {error ? <p role="alert">{error}</p> : !data ? <Spinner /> : !data.items.length ? <NoData text="No purchasing cohorts in the last 12 months." />
      : <div className="ad-table-wrap"><table className="analytics-cohorts">
        <thead><tr><th scope="col">First order</th><th scope="col">Customers</th>{Array.from({ length: 12 }, (_, n) => <th key={n} scope="col">M{n}</th>)}</tr></thead>
        <tbody>{data.items.map((row) => {
          const date = new Date(row.month + "T00:00:00Z");
          const cohortMonth = date.getUTCFullYear() * 12 + date.getUTCMonth();
          return <tr key={row.month}><th scope="row">{monthLabel.format(date)}</th><td>{row.size}</td>
            {Array.from({ length: 12 }, (_, n) => {
              const rate = n + cohortMonth <= lastMonth ? row.rates[n] ?? 0 : null;
              return <td key={n} style={rate == null ? undefined : { backgroundColor: `rgba(93,129,76,${.07 + rate * .29})` }}>
                {rate == null ? "—" : percent.format(rate)}
              </td>;
            })}
          </tr>;
        })}</tbody>
      </table></div>}
  </Panel>;
}

function Funnel({ current, previous }) {
  const { metrics } = current;
  const stages = [["sessions", "Sessions"], ["added", "Added to cart"], ["checkout", "Reached checkout"], ["converted", "Ordered"]];
  return <Panel title="Conversion funnel">
    <div className="analytics-chart-total"><strong>{formatAmount(percent.format, metrics.conversion)}</strong></div>
    {metrics.sessions ? <ul className="analytics-ranked">{stages.map(([key, title]) => <li key={key}>
      <div><span>{title}</span><strong>{whole.format(metrics[key])} · {percent.format(metrics[key] / metrics.sessions)}</strong></div>
      <span className="analytics-bar"><i style={{ width: `${metrics[key] / metrics.sessions * 100}%` }} /></span>
      <small>Previous period · {whole.format(previous.metrics[key])}</small>
    </li>)}</ul> : <NoData text="No recorded storefront sessions in this date range." />}
  </Panel>;
}

function Breakdown({ current, previous }) {
  const rows = [["gross", "Gross sales"], ["discounts", "Merchandise discounts", -1], ["reversals", "Cancellations", -1],
    ["net", "Net merchandise sales"], ["grossShipping", "Delivery charges"], ["shippingDiscounts", "Delivery discounts", -1],
    ["sales", "Total sales"]];
  return <Panel title="Sales breakdown">
    <dl className="analytics-breakdown">{rows.map(([key, name, sign = 1]) => <div key={key}>
      <dt>{name}</dt><dd>{money(current.metrics[key] * sign)}<small>{money(previous.metrics[key] * sign)}</small></dd>
    </div>)}</dl>
    <small className="ad-muted">Amounts reflect recorded orders. Cancellations are attributed to the original order date.</small>
  </Panel>;
}

function Dashboard({ overview, settings, cohorts, cohortError }) {
  const { current, previous, insights, trackingSince } = overview;
  const previousLists = previous.lists;
  const list = (key) => ({ items: current.lists[key], previous: previousLists[key] });
  return <>
    {insights.length > 0 && <section className="analytics-insights" aria-label="Period highlights">
      {insights.map((row) => <article key={row.key}><span>{METRICS[row.key][0]}</span><strong>{METRICS[row.key][1](row.current)}</strong>
        <Difference value={row.current} previous={row.previous} /></article>)}
    </section>}
    <div className="analytics-grid">
      <div className="analytics-kpis analytics-span-all">{["gross","returningRate","fulfilled","orders"].map((key) => <Panel key={key} title={METRICS[key][0]}>
        <strong>{formatAmount(METRICS[key][1], current.metrics[key])}</strong>
        <Difference value={current.metrics[key]} previous={previous.metrics[key]} />
      </Panel>)}</div>
      {(settings.salesTarget > 0 || settings.orderTarget > 0) && <div className="analytics-span-all">
        <Panel title="Progress toward targets">
          <ul className="analytics-ranked">{[["sales", "Sales", settings.salesTarget, money], ["orders", "Orders", settings.orderTarget, whole.format]]
            .filter(([, , target]) => target > 0).map(([key, title, target, format]) => <li key={key}>
              <div><span>{title}</span><strong>{format(current.metrics[key])} / {format(target)}</strong></div>
              <progress value={Math.min(target, current.metrics[key])} max={target} aria-label={`${title} target progress`} />
            </li>)}</ul>
        </Panel>
      </div>}
      <div className="analytics-span-two"><LineChart current={current} previous={previous} metric="sales" /></div>
      <Breakdown current={current} previous={previous} />
      <Ranked title="Sales by order channel" {...list("channels")} format={money} />
      <LineChart current={current} previous={previous} metric="average" />
      <Ranked title="Gross sales by product" {...list("products")} format={money} />
      <LineChart current={current} previous={previous} metric="sessions" />
      <LineChart current={current} previous={previous} metric="conversion" />
      <Funnel current={current} previous={previous} />
      <Ranked title="Sessions by device" {...list("devices")} />
      <Ranked title="Sessions with a recorded delivery city" {...list("sessionRegions")} empty="Delivery cities are available for sessions linked to an order." />
      <Ranked title="Sales from social referrers" {...list("socialSales")} format={money} />
      <Cohorts data={cohorts} error={cohortError} />
      <Ranked title="Sessions by landing page" {...list("landings")} />
      <Ranked title="Sessions by social referrer" {...list("socials")} />
      <Ranked title="Sales by referrer" {...list("attributed")} format={money} />
      <Ranked title="Sessions by referrer" {...list("referrers")} />
      <Ranked title="Sales by attributed marketing channel" {...list("marketing")} format={money} />
      <Ranked title="Estimated product sell-through" items={list("products").items.filter((row) => row.sellThrough != null)
        .map((row) => ({ ...row, value: row.sellThrough }))} previous={list("products").previous.filter((row) => row.sellThrough != null)
        .map((row) => ({ ...row, value: row.sellThrough }))} format={percent.format} />
      <Ranked title="Orders by delivery city" {...list("regions")} />
      <Ranked title="Orders by current status" {...list("fulfillment")} />
    </div>
    <p className="analytics-source">Sales use recorded orders. Traffic uses production storefront sessions{trackingSince ? ` recorded since ${dateLabel.format(new Date(trackingSince))}` : " as they are recorded"}. Attribution is recorded prospectively.</p>
  </>;
}

function Dates({ initial, onApply }) {
  const [draft, setDraft] = useState(initial);
  return <form className="analytics-dates" onSubmit={(event) => { event.preventDefault(); onApply(draft); }}>
    <div className="analytics-presets" aria-label="Date presets">{[[1,"Today"],[7,"Last 7 days"],[30,"Last 30 days"]].map(([days, title]) =>
      <button key={days} type="button" className="ad-btn ghost" onClick={() => { const value = preset(days); setDraft(value); onApply(value); }}>{title}</button>)}</div>
    <Field label="From (UTC)"><input type="date" required value={draft.start} max={draft.end}
      onChange={(event) => setDraft({ ...draft, start: event.target.value })} /></Field>
    <Field label="Through (UTC)"><input type="date" required value={draft.end} min={draft.start} max={iso(Date.now())}
      onChange={(event) => setDraft({ ...draft, end: event.target.value })} /></Field>
    <Field label="Compare from (optional)"><input type="date" value={draft.comparison}
      onChange={(event) => setDraft({ ...draft, comparison: event.target.value })} /></Field>
    <button type="submit" className="ad-btn primary">Apply dates</button>
  </form>;
}

function Targets({ settings, onClose, onSave }) {
  const [salesTarget, setSales] = useState(settings.salesTarget || "");
  const [orderTarget, setOrders] = useState(settings.orderTarget || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event) {
    event.preventDefault(); setBusy(true); setError("");
    try { await onSave({ ...settings, salesTarget, orderTarget }); onClose(); }
    catch (error) { setError(error.message); setBusy(false); }
  }
  return <Modal title="Analytics targets" onClose={() => { if (!busy) onClose(); }}
    footer={<button form="analytics-targets" className="ad-btn primary" disabled={busy}>Save targets</button>}>
    <form id="analytics-targets" className="ad-form analytics-stack" onSubmit={save}>
      <p>Targets are compared with the period selected on the dashboard.</p>
      <Field label="Sales target (£)"><input type="number" min={0} max={100000000} step=".01" value={salesTarget} onChange={(event) => setSales(event.target.value)} /></Field>
      <Field label="Order target"><input type="number" min={0} max={10000000} step={1} value={orderTarget} onChange={(event) => setOrders(event.target.value)} /></Field>
      {error && <p className="ad-alert error" role="alert">{error}</p>}
    </form>
  </Modal>;
}

function LiveView({ refreshSignal }) {
  const [revision, setRevision] = useState(0);
  const [paused, setPaused] = useState(false);
  const live = useAnalytics("/live", revision + refreshSignal);
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setRevision((value) => value + 1), 20000);
    return () => clearInterval(timer);
  }, [paused]);
  return <>
    <div className="analytics-live-head">
      <small>Activity in the last five minutes{live.data ? ` · Updated ${shortTime.format(new Date(live.data.refreshedAt))} UTC` : ""}</small>
      <button className="ad-btn ghost" onClick={() => setPaused((value) => !value)}>{paused ? "Resume live updates" : "Pause live updates"}</button>
    </div>
    {live.error ? <p className="ad-alert error" role="alert">{live.error}</p> : !live.data ? <Spinner /> : <div className="analytics-grid">
      <div className="analytics-kpis analytics-span-all">{[["sessions","Active sessions"],["added","Sessions with basket activity"],["checkout","Sessions that reached checkout"]]
        .map(([key,title]) => <Panel key={key} title={title}><strong>{whole.format(live.data.metrics[key])}</strong></Panel>)}</div>
      <Ranked title="Live devices" items={live.data.devices} />
      <Ranked title="Live sources" items={live.data.sources} />
      <Ranked title="Live session entry pages" items={live.data.pages} />
    </div>}
  </>;
}

function exportChart(data, metric) {
  const [label] = METRICS[metric];
  const { current, previous } = data;
  const lines = [["Current UTC", label, "Comparison UTC", label], ...Array.from(
    { length: Math.max(current.points.length, previous.points.length) }, (_, i) => [
      current.points[i]?.time, current.points[i]?.[metric], previous.points[i]?.time, previous.points[i]?.[metric],
    ],
  )];
  const blob = new Blob([lines.map((row) => row.map((cell) => cell ?? "").join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = `grosgo-${metric}-report.csv`; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Analytics() {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const view = location.pathname.endsWith("/live") ? "live" : location.pathname.endsWith("/reports") ? "reports" : "overview";
  const [range, setRange] = useState(() => preset(7));
  const [metric, setMetric] = useState("sales");
  const [revision, setRevision] = useState(0);
  const [datesKey, setDatesKey] = useState(0);
  const [settings, setSettings] = useState(EMPTY_SETTINGS);
  const [targets, setTargets] = useState(false);
  const [saveReport, setSaveReport] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsReady, setSettingsReady] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState(null);
  const report = useAnalytics(view === "live" ? null : "/overview?" + new URLSearchParams(range), revision);
  const cohorts = useAnalytics(view === "overview" ? "/cohorts" : null, revision);
  const preferences = useAnalytics("/settings", revision);
  const reports = settings.reports ?? [];

  useEffect(() => {
    if (preferences.data) {
      setSettings({ ...EMPTY_SETTINGS, ...preferences.data.settings });
      setSettingsReady(true);
    }
  }, [preferences.data]);

  async function updateSettings(next) {
    const { settings: saved } = await api(API + "/settings", { method: "PUT", body: next });
    setSettings({ ...EMPTY_SETTINGS, ...saved });
  }

  async function saveExploration(event) {
    event.preventDefault();
    setSaving(true);
    setSettingsError("");
    try {
      await updateSettings({ ...settings, reports: [...reports, { ...range, metric, name: name.trim() }] });
      setSaveReport(false); setName(""); toast("Report saved");
    } catch (error) { setSettingsError(error.message); }
    finally { setSaving(false); }
  }

  async function deleteReport() {
    setSaving(true);
    try {
      await updateSettings({ ...settings, reports: reports.filter((_, index) => index !== recordToDelete) });
      setRecordToDelete(null);
    } catch (error) { toast(error.message, "error"); }
    finally { setSaving(false); }
  }

  return <div className="analytics-workspace">
    <header className="ad-page-head analytics-heading">
      <div><h1><BarChart3 size={23} />Analytics</h1>
        {view !== "live" && report.data && <p>Updated {shortTime.format(new Date(report.data.refreshedAt))} UTC · GBP</p>}</div>
      <div className="analytics-actions">
        <button className="ad-btn ghost" onClick={() => setRevision((n) => n + 1)}><RefreshCw size={16} />Refresh</button>
        <button className="ad-btn ghost" disabled={!settingsReady} onClick={() => setTargets(true)}><Target size={16} />Targets</button>
        <button className="ad-btn primary" onClick={() => {setMetric("sales");navigate(PATH + "/reports");}}><Plus size={16} />New exploration</button>
      </div>
    </header>
    <nav className="customer-nav analytics-nav" aria-label="Analytics workspace">
      <NavLink to={PATH} end>Overview</NavLink><NavLink to={PATH + "/reports"}>Reports</NavLink><NavLink to={PATH + "/live"}>Live view</NavLink>
    </nav>
    {preferences.error && <p className="ad-alert error" role="alert">{preferences.error}</p>}
    {view === "live" ? <LiveView refreshSignal={revision} /> : <>
      <div className="ad-card analytics-controls"><Dates key={datesKey} initial={range} onApply={(value) => setRange(value)} /></div>
      {view === "reports" && <Panel title="Report exploration">
        <div className="analytics-report-options">
          <Field label="Metric"><select value={metric} onChange={(event) => setMetric(event.target.value)}>
            {["sales","orders","average","sessions","conversion"].map((key) => <option key={key} value={key}>{METRICS[key][0]}</option>)}
          </select></Field>
          <button className="ad-btn ghost" disabled={!report.data || report.error} onClick={() => exportChart(report.data,metric)}><Download size={16} />Export CSV</button>
          <button className="ad-btn primary" disabled={!settingsReady || !report.data || reports.length >= 30} onClick={() => {setSettingsError("");setSaveReport(true);}}>Save report</button>
        </div>
        {reports.length > 0 && <ul className="analytics-saved">{reports.map((item, index) => <li key={index}>
          <button className="products-name" onClick={() => {
            setMetric(item.metric); setRange({ start:item.start,end:item.end,comparison:item.comparison }); setDatesKey((n) => n + 1);
          }}>{item.name}</button>
          <button className="ad-icon-btn danger" aria-label={`Delete ${item.name}`} onClick={() => setRecordToDelete(index)}><Trash2 size={16} /></button>
        </li>)}</ul>}
      </Panel>}
      {report.error ? <div className="ad-alert error" role="alert">{report.error}</div>
        : !report.data ? <Spinner label="Loading analytics…" />
        : view === "reports" ? <LineChart current={report.data.current} previous={report.data.previous} metric={metric} />
        : <Dashboard overview={report.data} cohorts={cohorts.data} cohortError={cohorts.error} settings={settings} />}
    </>}
    {targets && <Targets settings={settings} onClose={() => setTargets(false)} onSave={updateSettings} />}
    {saveReport && <Modal title="Save exploration" onClose={() => { if (!saving) setSaveReport(false); }}
      footer={<button type="submit" form="analytics-save-report" className="ad-btn primary" disabled={saving}>Save report</button>}>
      <form id="analytics-save-report" onSubmit={saveExploration}><Field label="Report name"><input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></Field>
        {settingsError && <p className="ad-alert error" role="alert">{settingsError}</p>}</form>
    </Modal>}
    {recordToDelete !== null && <Confirm title="Delete saved report?" message={reports[recordToDelete]?.name}
      busy={saving} onConfirm={deleteReport} onClose={() => { if (!saving) setRecordToDelete(null); }} />}
  </div>;
}
