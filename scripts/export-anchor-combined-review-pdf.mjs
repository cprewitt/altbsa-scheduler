/**
 * Single draft PDF for Greg: Anchor cages + court, baseball and softball together.
 * Reads live schedule_events.
 *
 * Usage: node scripts/export-anchor-combined-review-pdf.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { fromZonedTime } from "date-fns-tz";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const env = Object.fromEntries(
  fs
    .readFileSync(path.join(root, ".env.local"), "utf8")
    .split(/\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const TZ = env.NEXT_PUBLIC_TIMEZONE || "America/New_York";
const OUT = "/Users/cprewitt/Downloads/ALTBSA-Anchor-Gym";
const FORMS =
  "/Users/cprewitt/Library/CloudStorage/GoogleDrive-tryouts@altbsa.org/Shared drives/ALTBSA/Forms";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = "ALTBSA-Anchor-Cages-Court-Baseball-Softball-2027-DRAFT";

const CSS = `
:root{--maroon:#862633;--ink:#1c1412;--muted:#6a5c55;--line:#ddd2c8;--bb-bg:#f3e4e6;--sb-bg:#e3ece8;--hold-bg:#ece7e1}
*{box-sizing:border-box}body{margin:0;font-family:"Avenir Next","Segoe UI",system-ui,sans-serif;color:var(--ink);background:#f7f2ec}
.wrap{max-width:1200px;margin:0 auto;padding:20px 14px 48px}
header{background:var(--maroon);color:#fff;padding:22px 20px;border-radius:10px;margin-bottom:16px}
header h1{margin:0 0 4px;font-size:1.45rem}header p{margin:0;opacity:.95;font-size:.95rem}
.badge{display:inline-block;margin-top:10px;background:#ffbf3f;color:#1c1412;font-weight:700;font-size:.72rem;letter-spacing:.04em;text-transform:uppercase;padding:3px 9px;border-radius:999px}
h2{color:var(--maroon);font-size:1.15rem;margin:28px 0 8px;page-break-before:always}h2:first-of-type{page-break-before:auto}
h3{margin:0 0 8px;font-size:1rem}
.card{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:10px 0 16px;font-size:.92rem}
.legend{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0 14px}
.lg{font-size:.78rem;padding:4px 8px;border-radius:6px;border:1px solid var(--line)}
.lg.bb{background:var(--bb-bg);color:var(--maroon);font-weight:600}
.lg.sb{background:var(--sb-bg);color:#2f5a4a;font-weight:600}
.lg.hold{background:var(--hold-bg);color:#7a6f66}
.week{margin:0 0 22px;page-break-inside:avoid}
.cal-wrap{overflow-x:auto;background:#fff;border:1px solid var(--line);border-radius:10px}
table.cal{width:100%;border-collapse:collapse;table-layout:fixed;min-width:860px;font-size:.72rem}
table.cal th,table.cal td{border:1px solid var(--line);vertical-align:top;padding:0}
table.cal thead th,table.cal th{background:#f3ebe3;color:var(--maroon);text-align:center;padding:6px 2px}
table.cal th.time{width:54px;background:#faf6f1;color:var(--muted);font-weight:600;text-align:right;padding:4px 6px;font-size:.68rem}
.dname{font-weight:700;font-size:.78rem}.ddate{color:var(--muted);font-weight:500;font-size:.68rem}
td.cell{height:34px;background:#fff;padding:2px}td.cell.out{background:#f4f1ed}
td.cell.bb{background:var(--bb-bg)}td.cell.sb{background:var(--sb-bg)}td.cell.hold{background:var(--hold-bg)}
td.cell.mix{background:linear-gradient(135deg,var(--bb-bg) 50%,var(--sb-bg) 50%)}
.ev-bb,.ev-sb,.ev-hold{padding:3px 4px;line-height:1.2;font-weight:600}
.ev-bb{color:var(--maroon)}.ev-sb{color:#2f5a4a}.ev-hold{color:#7a6f66;font-weight:500;font-size:.68rem}
ul{margin:6px 0;padding-left:18px}li{margin:4px 0}footer{margin-top:20px;color:var(--muted);font-size:.8rem}
@media print{body{background:#fff}.wrap{max-width:none;padding:0}table.cal{min-width:0;font-size:.65rem}td.cell{height:28px}
header,.cal-wrap,td.cell.bb,td.cell.sb,td.cell.hold,td.cell.mix,.ev-bb,.ev-sb,.lg{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
`;

function sb() {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function fmtStamp() {
  return new Date().toLocaleString("en-US", {
    timeZone: TZ,
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function toLocalParts(iso) {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short",
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  let hour = Number(get("hour"));
  if (hour === 24) hour = 0;
  return {
    y: Number(get("year")),
    m: Number(get("month")),
    d: Number(get("day")),
    hour,
    weekday: get("weekday"),
  };
}

function ymd(p) {
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

function sundayOf(p) {
  const dt = new Date(Date.UTC(p.y, p.m - 1, p.d));
  const day = dt.getUTCDay();
  dt.setUTCDate(dt.getUTCDate() - day);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function addDays(p, n) {
  const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function hourLabel(h) {
  if (h === 0) return "12 AM";
  if (h < 12) return `${h} AM`;
  if (h === 12) return "12 PM";
  return `${h - 12} PM`;
}

function monthDay(p) {
  return new Date(Date.UTC(p.y, p.m - 1, p.d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function teamsOf(ev) {
  const rows = ev.schedule_event_teams || [];
  const out = [];
  for (const row of rows) {
    const t = row.teams;
    if (!t) continue;
    if (Array.isArray(t)) out.push(...t);
    else out.push(t);
  }
  return out;
}

function eventLabel(ev) {
  const teams = teamsOf(ev);
  if (teams.length === 1) return teams[0].name;
  if (teams.length > 1) {
    return teams.map((t) => t.name).join(", ");
  }
  const notes = (ev.notes || "").replace(/^auto-backfill\s*·\s*/i, "");
  const parts = notes.split(/\s*·\s*/);
  return (parts[parts.length - 1] || ev.title || "Blocked").trim();
}

function eventSport(ev) {
  const sports = new Set(
    teamsOf(ev)
      .map((t) => (t.sport || "").toLowerCase())
      .filter(Boolean)
  );
  if (sports.has("baseball") && !sports.has("softball")) return "baseball";
  if (sports.has("softball") && !sports.has("baseball")) return "softball";
  if (sports.size === 0) {
    const n = `${ev.title || ""} ${ev.notes || ""}`.toLowerCase();
    if (n.includes("softball")) return "softball";
    if (n.includes("baseball")) return "baseball";
  }
  return sports.size ? "mixed" : null;
}

function isHold(notes) {
  const n = (notes || "").toLowerCase();
  return (
    n.startsWith("hold") ||
    n.includes("facility hold") ||
    n.includes("soccer") ||
    n.includes("neo") ||
    n.includes("drop-in") ||
    n.startsWith("[")
  );
}

function buildWeekSections({ events, rangeStart, rangeEnd, hours }) {
  const weeks = new Map();
  let cur = sundayOf(rangeStart);
  const end = rangeEnd;
  while (
    cur.y < end.y ||
    (cur.y === end.y && cur.m < end.m) ||
    (cur.y === end.y && cur.m === end.m && cur.d <= end.d)
  ) {
    weeks.set(ymd(cur), { start: { ...cur }, cells: new Map() });
    cur = addDays(cur, 7);
    if (weeks.size > 20) break;
  }
  for (const ev of events) {
    const ws = sundayOf({
      y: Number(ev.ymd.slice(0, 4)),
      m: Number(ev.ymd.slice(5, 7)),
      d: Number(ev.ymd.slice(8, 10)),
    });
    const week = weeks.get(ymd(ws));
    if (!week) continue;
    const dt = new Date(
      Date.UTC(Number(ev.ymd.slice(0, 4)), Number(ev.ymd.slice(5, 7)) - 1, Number(ev.ymd.slice(8, 10)))
    );
    const dow = dt.getUTCDay();
    const ck = `${dow}-${ev.hour}`;
    if (!week.cells.has(ck)) week.cells.set(ck, []);
    week.cells.get(ck).push(ev);
  }

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let html = "";
  for (const [, week] of [...weeks.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const we = addDays(week.start, 6);
    html += `<section class="week"><h3>Week of ${monthDay(week.start)} – ${monthDay(we)}, ${we.y}</h3><div class="cal-wrap"><table class="cal"><thead><tr><th class="time">Time</th>`;
    for (let i = 0; i < 7; i++) {
      const d = addDays(week.start, i);
      html += `<th><div class="dname">${dayNames[i]}</div><div class="ddate">${monthDay(d)}</div></th>`;
    }
    html += `</tr></thead><tbody>`;
    for (const h of hours) {
      html += `<tr><th class="time">${hourLabel(h)}</th>`;
      for (let dow = 0; dow < 7; dow++) {
        const d = addDays(week.start, dow);
        const dy = ymd(d);
        const out = dy < ymd(rangeStart) || dy >= ymd(rangeEnd);
        const cell = week.cells.get(`${dow}-${h}`) || [];
        let cls = "cell";
        if (out) cls += " out";
        else if (cell.some((e) => e.kind === "hold")) cls += " hold";
        else if (cell.some((e) => e.kind === "baseball") && cell.some((e) => e.kind === "softball"))
          cls += " mix";
        else if (cell.some((e) => e.kind === "softball")) cls += " sb";
        else if (cell.some((e) => e.kind === "baseball")) cls += " bb";
        html += `<td class="${cls}">`;
        for (const e of cell) {
          const evCls =
            e.kind === "hold" ? "ev-hold" : e.kind === "softball" ? "ev-sb" : "ev-bb";
          html += `<div class="${evCls}">${escapeHtml(e.label)}</div>`;
        }
        html += `</td>`;
      }
      html += `</tr>`;
    }
    html += `</tbody></table></div></section>`;
  }
  return html;
}

async function loadEvents(client, slug, startIso, endIso) {
  const { data: res, error: rErr } = await client.from("resources").select("id").eq("slug", slug).single();
  if (rErr) throw rErr;
  const { data, error } = await client
    .from("schedule_events")
    .select(
      "id,resource_id,title,starts_at,ends_at,status,notes,schedule_event_teams(team_id,teams(id,name,age_group,sport,color))"
    )
    .eq("resource_id", res.id)
    .eq("status", "confirmed")
    .gte("starts_at", startIso)
    .lt("starts_at", endIso)
    .order("starts_at");
  if (error) throw error;
  return data || [];
}

async function loadBlocks(client, slug, startIso, endIso) {
  const { data: res, error: rErr } = await client.from("resources").select("id").eq("slug", slug).single();
  if (rErr) throw rErr;
  const { data, error } = await client
    .from("resource_blocks")
    .select("starts_at,ends_at,reason")
    .eq("resource_id", res.id)
    .lt("starts_at", endIso)
    .gt("ends_at", startIso)
    .order("starts_at");
  if (error) throw error;
  return data || [];
}

function pushBlockHours(events, block) {
  let t = new Date(block.starts_at).getTime();
  const end = new Date(block.ends_at).getTime();
  const label = (block.reason || "Facility hold").slice(0, 80);
  while (t < end) {
    const p = toLocalParts(new Date(t).toISOString());
    events.push({ ymd: ymd(p), hour: p.hour, label, kind: "hold" });
    t += 60 * 60 * 1000;
  }
}

function printPdf(htmlPath, pdfPath) {
  const r = spawnSync(
    CHROME,
    ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${pdfPath}`, `file://${htmlPath}`],
    { encoding: "utf8" }
  );
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error(`Chrome PDF failed for ${pdfPath}`);
  }
  console.log("pdf", pdfPath, fs.statSync(pdfPath).size);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(FORMS, { recursive: true });
  const client = sb();
  const stamp = fmtStamp();
  const hours = [...Array(12).keys()].map((i) => i + 9);

  const cageStart = fromZonedTime("2026-12-27 00:00:00", TZ).toISOString();
  const cageEnd = fromZonedTime("2027-04-16 00:00:00", TZ).toISOString();
  const cages = await loadEvents(client, "cages", cageStart, cageEnd);
  const cageEvents = [];
  let cageBb = 0;
  let cageSb = 0;
  for (const ev of cages) {
    const sport = eventSport(ev);
    if (sport !== "baseball" && sport !== "softball") continue;
    const p = toLocalParts(ev.starts_at);
    cageEvents.push({ ymd: ymd(p), hour: p.hour, label: eventLabel(ev), kind: sport });
    if (sport === "baseball") cageBb++;
    else cageSb++;
  }

  // Include early makeups / Jan–early-Feb court (e.g. Michaels Sat 5–6, Feb 9/11 moves)
  const courtStart = fromZonedTime("2027-01-02 00:00:00", TZ).toISOString();
  const courtEnd = fromZonedTime("2027-04-12 00:00:00", TZ).toISOString();
  const court = await loadEvents(client, "court", courtStart, courtEnd);
  const courtEvents = [];
  let courtBb = 0;
  let courtSb = 0;
  for (const ev of court) {
    const notes = ev.notes || "";
    // Omit gray facility holds from this Greg-facing packet (resource_blocks + hold events).
    if (isHold(notes) || (teamsOf(ev).length === 0 && isHold(ev.title))) continue;
    const sport = eventSport(ev);
    if (sport !== "baseball" && sport !== "softball") continue;
    const p = toLocalParts(ev.starts_at);
    courtEvents.push({ ymd: ymd(p), hour: p.hour, label: eventLabel(ev), kind: sport });
    if (sport === "baseball") courtBb++;
    else courtSb++;
  }

  let html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>ALTBSA · Anchor Cages + Court (Draft)</title><style>${CSS}</style></head><body><div class="wrap">`;
  html += `<header><h1>ALTBSA · Anchor Cages + Court</h1><p>Baseball &amp; softball · one calendar · America/New_York</p><span class="badge">Locked — live schedule</span></header>`;
  html += `<div class="card"><strong>Locked schedule.</strong> Combined view of the live scheduler at <strong>schedule.altbsa.org</strong> — cages through mid-April and gym (court) Jan–Apr (includes early-winter / makeup sessions). Baseball and softball share the same grids. T3 and Shoremen are not in this packet. Facility holds are omitted.</div>`;
  html += `<div class="legend"><span class="lg bb">Baseball</span><span class="lg sb">Softball</span><span class="lg">Open</span></div>`;

  html += `<h2>1 · Anchor cages · Jan – mid-April 2027</h2>`;
  html += `<div class="card">${cageBb} baseball + ${cageSb} softball cage sessions (pooled cages · ~1 hour/team/week).</div>`;
  html += buildWeekSections({
    events: cageEvents,
    rangeStart: { y: 2026, m: 12, d: 27 },
    rangeEnd: { y: 2027, m: 4, d: 16 },
    hours,
  });

  html += `<h2>2 · Anchor court (gym) · Jan 2 – Apr 11, 2027</h2>`;
  html += `<div class="card">${courtBb} baseball + ${courtSb} softball gym sessions (team bookings only). Includes early-winter Sat court and weekday makeups before the main Feb 13 gym block.</div>`;
  html += buildWeekSections({
    events: courtEvents,
    rangeStart: { y: 2027, m: 1, d: 2 },
    rangeEnd: { y: 2027, m: 4, d: 12 },
    hours,
  });

  html += `<h2>Caveats</h2><div class="card"><ul>`;
  html += `<li>Locked to live schedule.altbsa.org as of ${stamp}.</li>`;
  html += `<li>Maroon cells = baseball; green cells = softball. Facility holds are not shown.</li>`;
  html += `<li>T3 and Shoremen / ShoreGals are not in this packet.</li>`;
  html += `</ul></div>`;
  html += `<footer>ALTBSA · tryouts@altbsa.org · Generated ${stamp} · ${TZ}</footer></div></body></html>`;

  const htmlPath = path.join(OUT, `${BASE}.html`);
  const pdfPath = path.join(OUT, `${BASE}.pdf`);
  fs.writeFileSync(htmlPath, html);
  printPdf(htmlPath, pdfPath);
  fs.copyFileSync(htmlPath, path.join(FORMS, path.basename(htmlPath)));
  fs.copyFileSync(pdfPath, path.join(FORMS, path.basename(pdfPath)));
  console.log("Done.", stamp, `cages ${cageBb}+${cageSb}`, `court ${courtBb}+${courtSb}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
