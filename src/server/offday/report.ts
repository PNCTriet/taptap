import "server-only";
import { ANIMALS } from "@/data/offday/animals";
import { projectionFor, type OffdayAdminMapDocument } from "@/features/offday/admin/schema";
import { projectLatLng } from "@/features/offday/admin/affine";
import { haversine, trackStats, trackSegments, type TrackPoint } from "@/lib/offday/track";
import type { OffdayTrackLog } from "@/lib/offday/tracklog";
import type { StoredDrawing, StoredState } from "@/server/offday/media-store";

/**
 * One-page A4 testflight report (HTML, print to PDF): routes on the Off Day drawing, timeline,
 * per-person numbers, drawings / photos and auto-written behaviour notes.
 */
export type ReportInput = {
  date: string; // YYYY-MM-DD, Asia/Ho_Chi_Minh
  logs: OffdayTrackLog[];
  doc: OffdayAdminMapDocument | null;
  drawings: StoredDrawing[];
  states: StoredState[];
};

const VN_OFFSET = 7 * 3600_000;
/** Thảo Cầm Viên, used only when the map has no GPS fit yet. */
const ZOO_CENTER = { lat: 10.7876, lng: 106.7058 };
export function vnDay(t: number) {
  return new Date(t + VN_OFFSET).toISOString().slice(0, 10);
}

export function renderReportHtml(input: ReportInput): string {
  const { date, doc } = input;
  const DATE = date.split("-").reverse().join("/");
  const projection = doc ? projectionFor(doc) : null;
  // Only fixes inside the zoo count: signing in at home or on the way must not add kilometres.
  const onMap = (p: { lat: number; lng: number }) => {
    if (projection) {
      const q = projectLatLng(projection, p.lat, p.lng);
      return q.mapX >= -4 && q.mapX <= 104 && q.mapY >= -4 && q.mapY <= 104;
    }
    return haversine(p, ZOO_CENTER) <= 900;
  };
  let droppedOff = 0;
  const dayLogs = input.logs
    .map((l) => {
      const today = l.points.filter((p) => vnDay(p.t) === date);
      const kept = today.filter(onMap);
      droppedOff += today.length - kept.length;
      return { ...l, points: kept.sort((a, b) => a.t - b.t) };
    })
    .filter((l) => l.points.length > 1);
  const logs = dayLogs.map((l) => ({ name: l.name || l.email || "?", userId: l.userId, source: l.source, startedAt: l.startedAt, points: l.points as TrackPoint[] }));
  const dayDrawings = input.drawings.filter((d) => vnDay(Date.parse(d.createdAt)) === date);
const COLORS = ["#FF9500", "#007AFF", "#34C759", "#AF52DE", "#FF2D55", "#32ADE6"];
const fmtTime = (t: number) => new Date(t).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
const hours = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.round((s % 3600) / 60)).padStart(2, "0")}` : `${Math.round(s / 60)}′`);
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);

// Enclosure GPS (field-surveyed) or, failing that, the drawn cell mapped back through the fit.
const enclosures = ANIMALS.map((a) => {
  const e = doc?.enclosures.find((x) => x.animalId === a.id);
  return { id: a.id, name: a.name.vi, emoji: a.emoji, x: e?.mapX ?? a.cell.x, y: e?.mapY ?? a.cell.y, lat: e?.lat ?? null, lng: e?.lng ?? null };
});
const mpp = projection?.metersPerPercent ?? 6;
function nearestEnclosure(p: { lat: number; lng: number }) {
  let best: { id: string; m: number } | null = null;
  for (const e of enclosures) {
    let m: number;
    if (e.lat !== null && e.lng !== null) m = haversine(p, { lat: e.lat, lng: e.lng });
    else if (projection) {
      const q = projectLatLng(projection, p.lat, p.lng);
      m = Math.hypot(q.mapX - e.x, ((q.mapY - e.y) * 1085) / 1715) * mpp;
    } else continue;
    if (!best || m < best.m) best = { id: e.id, m };
  }
  return best;
}

/** Stops: stayed within 25 m for ≥ 2 min. */
function stops(points: TrackPoint[]) {
  const out: { lat: number; lng: number; start: number; end: number }[] = [];
  let i = 0;
  while (i < points.length) {
    let j = i;
    while (j + 1 < points.length && haversine(points[i]!, points[j + 1]!) <= 25 && (points[j + 1]!.t - points[j]!.t) / 1000 <= 300) j++;
    if ((points[j]!.t - points[i]!.t) / 1000 >= 120) {
      const slice = points.slice(i, j + 1);
      out.push({ lat: slice.reduce((s, p) => s + p.lat, 0) / slice.length, lng: slice.reduce((s, p) => s + p.lng, 0) / slice.length, start: points[i]!.t, end: points[j]!.t });
      i = j + 1;
    } else i++;
  }
  return out;
}

const people = logs.map((log, index) => {
  const track = { startedAt: log.startedAt, finishedAt: null, points: log.points };
  const st = trackStats(track);
  const segs = trackSegments(track);
  const sp = stops(log.points);
  const visited = new Map<string, number>();
  for (const s of sp) {
    const n = nearestEnclosure(s);
    if (n && n.m <= 40) visited.set(n.id, (visited.get(n.id) ?? 0) + (s.end - s.start) / 1000);
  }
  // passed by (within 30 m at any fix)
  const passed = new Set<string>();
  for (const p of log.points) {
    const n = nearestEnclosure(p);
    if (n && n.m <= 30) passed.add(n.id);
  }
  let gaps = 0;
  for (let i = 1; i < log.points.length; i++) if ((log.points[i]!.t - log.points[i - 1]!.t) / 1000 > 120) gaps += (log.points[i]!.t - log.points[i - 1]!.t) / 1000;
  const acc = log.points.map((p) => p.acc).sort((a, b) => a - b);
  let outside = 0;
  const lines = segs.map((seg) =>
    seg.map((p) => {
      if (!projection) return null;
      const q = projectLatLng(projection, p.lat, p.lng);
      if (q.mapX < 0 || q.mapX > 100 || q.mapY < 0 || q.mapY > 100) outside++;
      return { x: Math.min(100, Math.max(0, q.mapX)), y: Math.min(100, Math.max(0, q.mapY)) };
    }).filter((q): q is { x: number; y: number } => !!q)
  );
  const stopsOnMap = projection ? sp.map((s) => ({ ...projectLatLng(projection, s.lat, s.lng), min: (s.end - s.start) / 60000 })) : [];
  return {
    ...log, color: COLORS[index % COLORS.length]!, st, sp, visited, passed, gaps, lines, stopsOnMap,
    first: log.points[0]!.t, last: log.points[log.points.length - 1]!.t,
    accMedian: acc[Math.floor(acc.length / 2)] ?? 0, outsidePct: log.points.length ? (outside / log.points.length) * 100 : 0,
  };
});

const drawingsBy: Record<string, StoredDrawing[]> = {};
// A 1-second sketch with no photo is an accidental save (blank canvas): leave it out.
for (const d of dayDrawings) if (d.photoDataUrl || d.durationSec >= 2) (drawingsBy[d.userId] ??= []).push(d);
for (const list of Object.values(drawingsBy)) list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
const totalKm = people.reduce((s, p) => s + p.st.distanceMeters, 0) / 1000;
const totalMoving = people.reduce((s, p) => s + p.st.movingSec, 0);
const uniqueNames = new Set(people.map((p) => p.name)).size;
const allVisited = new Map<string, number>();
for (const p of people) for (const [id, sec] of p.visited) allVisited.set(id, (allVisited.get(id) ?? 0) + sec);
const topStops = [...allVisited.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
const dayStart = people.length ? Math.min(...people.map((p) => p.first)) : Date.parse(`${date}T00:00:00+07:00`);
const dayEnd = people.length ? Math.max(...people.map((p) => p.last)) : dayStart + 3600_000;
const span = Math.max(1, dayEnd - dayStart);
const avgAcc = people.length ? people.reduce((s, p) => s + p.accMedian, 0) / people.length : 0;

const insights: string[] = [];
if (people.length) {
  const longest = [...people].sort((a, b) => b.st.distanceMeters - a.st.distanceMeters)[0]!;
  insights.push(`<b>${esc(longest.name)}</b> đi xa nhất: ${(longest.st.distanceMeters / 1000).toFixed(2)} km trong ${hours(longest.st.elapsedSec)}.`);
  const movRatio = totalMoving / Math.max(1, people.reduce((s, p) => s + p.st.elapsedSec, 0));
  insights.push(`Thời gian thực sự di chuyển chiếm <b>${Math.round(movRatio * 100)}%</b>; phần còn lại là đứng xem, vẽ, chụp ảnh.`);
  if (topStops.length) insights.push(`Điểm dừng lâu nhất: ${topStops.slice(0, 3).map(([id, s]) => { const e = enclosures.find((x) => x.id === id)!; return `${e.emoji} ${e.name} (${Math.round(s / 60)}′)`; }).join(", ")}.`);
  const gapTotal = people.reduce((s, p) => s + p.gaps, 0);
  if (gapTotal > 600) insights.push(`Mất GPS tổng <b>${hours(gapTotal)}</b> (khoá màn hình hoặc tắt app). Web chỉ ghi được khi app đang mở.`);
  insights.push(`Sai số GPS trung vị ~<b>${Math.round(avgAcc)} m</b>${people.some((p) => p.outsidePct > 5) ? `; một số đoạn rơi ra ngoài tranh, cần thêm mốc căn ở các góc sở thú` : ""}.`);
}
const recs = [
  dayDrawings.length ? "Dùng tranh vẽ đã lưu để làm recap / triển lãm cuối buổi." : "Chưa có tranh nào lên server: khách cần đăng nhập và mở lại app để gửi tranh đã vẽ.",
  "Thêm mốc căn ở những đoạn đường bị lệch khỏi lối vẽ; chụp ảnh chỗ dán NFC (chưa có ảnh nào).",
  "Nhắc khách giữ màn hình mở khi đi giữa các chuồng để tracklog liền mạch.",
];

const card = (p: (typeof people)[number]) => {
  const v = [...p.visited.keys()].map((id) => `<span>${enclosures.find((e) => e.id === id)!.emoji}</span>`).join("") || "—";
  const pics = (drawingsBy[p.userId] ?? []).map((d) => {
    const a = enclosures.find((e) => e.id === d.animalId);
    const at = fmtTime(Date.parse(d.createdAt));
    return `<figure><span class="pic">${d.photoDataUrl ? `<img src="${d.photoDataUrl}">` : ""}<img src="${d.dataUrl}"></span><figcaption>${a ? `${a.emoji} ${esc(a.name)}` : esc(d.animalId)}<small>${at} · ${d.durationSec}s</small></figcaption></figure>`;
  }).join("");
  return `<div class="card person" style="--c:${p.color}">
    <div class="ph"><i></i><b>${esc(p.name)}</b>${p.source === "admin" ? '<span class="tag">admin</span>' : ""}<span class="time">${fmtTime(p.first)}–${fmtTime(p.last)}</span></div>
    <div class="nums"><div><em>${(p.st.distanceMeters / 1000).toFixed(2)}</em><small>km</small></div><div><em>${hours(p.st.movingSec)}</em><small>di chuyển</small></div><div><em>${p.sp.length}</em><small>điểm dừng</small></div><div><em>${p.passed.size}</em><small>chuồng đi qua</small></div></div>
    <div class="row"><span>Dừng lại ở</span><span class="emo">${v}</span></div>
    <div class="row"><span>Tranh đã vẽ</span><span>${(drawingsBy[p.userId] ?? []).length}${(drawingsBy[p.userId] ?? []).length ? ` · TB ${Math.round((drawingsBy[p.userId] ?? []).reduce((s, d) => s + d.durationSec, 0) / (drawingsBy[p.userId] ?? []).length)}s/tranh` : ""}</span></div>
    ${pics ? `<div class="pics">${pics}</div>` : ""}
  </div>`;
};

const routes = people.map((p) => p.lines.map((l) => `<polyline points="${l.map((q) => `${(q.x * 17.15).toFixed(1)},${(q.y * 10.85).toFixed(1)}`).join(" ")}" stroke="${p.color}"/>`).join("")).join("");
const stopDots = people.map((p) => p.stopsOnMap.map((s) => `<circle cx="${(s.mapX * 17.15).toFixed(1)}" cy="${(s.mapY * 10.85).toFixed(1)}" r="${(14 + Math.min(40, Math.sqrt(s.min) * 9)).toFixed(1)}" fill="${p.color}" fill-opacity=".22" stroke="${p.color}" stroke-width="4"/>`).join("")).join("");
const ends = people.map((p) => { const l = p.lines.flat(); if (!l.length) return ""; const a = l[0]!, b = l[l.length - 1]!; return `<circle cx="${a.x * 17.15}" cy="${a.y * 10.85}" r="16" fill="#fff" stroke="${p.color}" stroke-width="8"/><circle cx="${b.x * 17.15}" cy="${b.y * 10.85}" r="16" fill="${p.color}"/>`; }).join("");

const ticks: string[] = [];
for (let h = new Date(dayStart).getUTCHours() + 7; h <= new Date(dayEnd).getUTCHours() + 8; h++) {
  const t = Date.UTC(2026, 11, 6, h - 7);
  const x = ((t - dayStart) / span) * 100;
  if (x >= -1 && x <= 101) ticks.push(`<span style="left:${x}%">${h}h</span>`);
}
const timeline = people.map((p) => {
  const bars: string[] = [];
  for (let i = 1; i < p.points.length; i++) {
    const a = p.points[i - 1]!, b = p.points[i]!;
    const dt = (b.t - a.t) / 1000;
    if (dt > 120) continue;
    const moving = haversine(a, b) / Math.max(1, dt) >= 0.35;
    bars.push(`<i class="${moving ? "m" : "s"}" style="left:${((a.t - dayStart) / span) * 100}%;width:${Math.max(0.15, ((b.t - a.t) / span) * 100)}%"></i>`);
  }
  return `<div class="tl" style="--c:${p.color}"><label title="${esc(p.name)}">${esc(p.name)}${p.source === "admin" ? " · admin" : ""}</label><div class="bar">${bars.join("")}</div></div>`;
}).join("");

const hot = enclosures
  .map((e) => ({ e, people: people.filter((p) => p.passed.has(e.id)).length, min: Math.round((allVisited.get(e.id) ?? 0) / 60) }))
  .filter((h) => h.people > 0 || h.min > 0)
  .sort((a, b) => b.min - a.min || b.people - a.people)
  ;
const hotMax = Math.max(1, ...hot.map((h) => h.min));
const hotHtml = hot.length
  ? hot.map((h) => `<div class="hot"><label>${h.e.emoji} ${esc(h.e.name)}</label><div class="hb"><i style="width:${(h.min / hotMax) * 100}%"></i></div><span>${h.min}′ · ${h.people} người</span></div>`).join("")
  : '<p class="muted">Chưa có ai dừng ở chuồng nào (cần GPS chuồng trên bản đồ admin).</p>';
const ICON = {
  map: '<svg viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><path d="M16 4.6a3 3 0 0 1 0 6M17.5 15c2 .5 3.2 2 3.5 5"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
};
const weekday = new Date(`${date}T12:00:00+07:00`).toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Off Day · Testflight ${DATE}</title>
<style>
@page{size:A4;margin:9mm}*{box-sizing:border-box;margin:0;padding:0}
html{background:#F2F2F7}
body{max-width:1120px;margin:0 auto;padding:36px 32px 48px;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",Helvetica,Arial,sans-serif;color:#1D1D1F;font-size:14px;line-height:1.4;display:flex;flex-direction:column;gap:18px;-webkit-font-smoothing:antialiased;-webkit-print-color-adjust:exact;print-color-adjust:exact}
header{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}
.k{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#6E6E73;font-weight:600}
h1{font-size:36px;line-height:1.1;font-weight:700;letter-spacing:-.02em;margin-top:4px}
.sub{color:#6E6E73;font-size:13px;text-align:right}
.card{background:#fff;border-radius:18px;padding:20px 22px;break-inside:avoid}
.ct{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:600;color:var(--t,#0071E3);margin-bottom:14px}.ct svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}.ct small{margin-left:auto;color:#6E6E73;font-weight:400;font-size:12px}
.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:14px}
.kpi{background:#fff;border-radius:18px;padding:16px 18px}
.kpi small{display:block;font-weight:600;font-size:13px}
.kpi em{display:block;font-style:normal;font-size:34px;font-weight:700;letter-spacing:-.02em;line-height:1.1;margin-top:2px;color:var(--t)}.kpi em span{font-size:15px;font-weight:600;margin-left:3px}
.two{display:grid;grid-template-columns:1.7fr 1fr;gap:18px;align-items:start}
.map{position:relative;border-radius:12px;overflow:hidden;background:#fff;border:1px solid #E3E3E8}
.map img{display:block;width:100%;opacity:.45;filter:grayscale(1)}.map svg{position:absolute;inset:0;width:100%;height:100%}
.map polyline{fill:none;stroke-width:9;stroke-linecap:round;stroke-linejoin:round;stroke-opacity:.85}
.legend{display:flex;gap:8px 18px;flex-wrap:wrap;margin-top:12px;color:#6E6E73;font-size:13px}.legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}.legend b{color:#1D1D1F;font-weight:600}
.ticks{position:relative;height:18px;margin-left:178px;color:#6E6E73;font-size:11px}.ticks span{position:absolute;transform:translateX(-50%)}
.tl{display:flex;align-items:center;gap:10px;margin-top:7px}.tl label{width:168px;font-weight:600;font-size:13px;text-align:right;color:var(--c);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar{position:relative;flex:1;height:14px;background:#F2F2F7;border-radius:7px;overflow:hidden}.bar i{position:absolute;top:0;bottom:0}.bar i.m{background:var(--c)}.bar i.s{background:var(--c);opacity:.3}
.hot{display:flex;align-items:center;gap:10px;margin-top:9px;font-size:13px}.hot label{width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hb{flex:1;height:10px;background:#F2F2F7;border-radius:5px;overflow:hidden}.hb i{display:block;height:100%;background:#0071E3;border-radius:5px}.hot span{width:96px;text-align:right;color:#6E6E73;font-size:12px}.muted{color:#6E6E73}
.people{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.person{border-top:4px solid var(--c)}
.ph{display:flex;align-items:center;gap:8px}.ph i{width:11px;height:11px;border-radius:50%;background:var(--c);flex:none}.ph b{font-size:17px;font-weight:600}.ph .time{margin-left:auto;color:#6E6E73;font-size:13px;white-space:nowrap}
.tag{font-size:11px;font-weight:600;background:#E6E6EB;border-radius:6px;padding:1px 7px}
.nums{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px;padding-bottom:12px;border-bottom:1px solid #E3E3E8}.nums em{display:block;font-style:normal;font-weight:700;font-size:24px;letter-spacing:-.02em;line-height:1.1}.nums div:first-child em{color:var(--c)}.nums small{color:#6E6E73;font-size:12px}
.row{display:flex;gap:12px;align-items:center;margin-top:10px;color:#6E6E73;font-size:13px}.row>span:first-child{flex:none}.row>span:last-child{margin-left:auto;text-align:right;color:#1D1D1F}.emo{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;font-size:17px}
.pics{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px;margin-top:14px}
figure{break-inside:avoid}.pic{position:relative;display:block;aspect-ratio:1;border-radius:10px;overflow:hidden;background:#F2F2F7}.pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
figcaption{font-size:11.5px;margin-top:4px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}figcaption small{display:block;color:#6E6E73;font-size:10.5px}
.stack{display:flex;flex-direction:column;gap:18px}
ul{list-style:none}li{position:relative;padding-left:16px;margin:7px 0}li:before{content:"";position:absolute;left:2px;top:8px;width:6px;height:6px;border-radius:50%;background:var(--t,#0071E3)}
.print{position:fixed;right:24px;bottom:24px;font:600 15px -apple-system,"Helvetica Neue",Arial,sans-serif;background:#0071E3;color:#fff;border:0;border-radius:99px;padding:12px 22px;cursor:pointer;box-shadow:0 4px 14px rgba(0,113,227,.3)}
.note{color:#8E8E93;font-size:11.5px;display:flex;justify-content:space-between;gap:16px}
@media screen and (max-width:820px){.kpis{grid-template-columns:repeat(2,1fr)}.two,.people{grid-template-columns:1fr}.tl label,.ticks{width:auto}.ticks{margin-left:98px}.tl label{width:88px}h1{font-size:28px}}
@media print{html{background:#F2F2F7}body{width:1120px;max-width:none;zoom:.62;padding:0}.print{display:none}.people .card,.two>.card{break-inside:avoid}}
</style></head><body>
<button class="print" onclick="window.print()">In / Lưu PDF</button>
<header><div><p class="k">${esc(weekday)}</p><h1>Báo cáo buổi test Off Day</h1></div>
<div class="sub">Thảo Cầm Viên · ${fmtTime(dayStart)}–${fmtTime(dayEnd)}<br>offday.howlslab.com · GPS ghi tự động</div></header>
<section class="kpis">
<div class="kpi" style="--t:#FF9500"><small>Người tham gia</small><em>${uniqueNames}</em></div>
<div class="kpi" style="--t:#248A3D"><small>Tổng quãng đường</small><em>${totalKm.toFixed(2)}<span>km</span></em></div>
<div class="kpi" style="--t:#0071E3"><small>Thời gian di chuyển</small><em>${hours(totalMoving)}</em></div>
<div class="kpi" style="--t:#AF52DE"><small>Tranh vẽ / ảnh</small><em>${dayDrawings.length}</em></div>
<div class="kpi" style="--t:#FF2D55"><small>Chuồng có người ghé</small><em>${new Set(people.flatMap((p) => [...p.passed])).size}<span>/${ANIMALS.length}</span></em></div>
</section>
<section class="two">
<div class="card"><div class="ct" style="--t:#0071E3">${ICON.map}Lộ trình trên bản đồ<small>○ bắt đầu · ● kết thúc · vòng = điểm dừng</small></div>
<div class="map"><img src="/offday/map-v7.png"><svg viewBox="0 0 1715 1085">${routes}${stopDots}${ends}</svg></div>
<div class="legend">${people.map((p) => `<span><i style="background:${p.color}"></i><b>${esc(p.name)}</b>${p.source === "admin" ? " · admin" : ""}</span>`).join("")}</div>
</div>
<div class="stack"><div class="card"><div class="ct" style="--t:#FF2D55">${ICON.flag}Chuồng được ghé<small>phút dừng · người đi qua</small></div>${hotHtml}</div>
<div class="card" style="--t:#AF52DE"><div class="ct">${ICON.spark}Hành vi ghi nhận</div><ul>${insights.map((i) => `<li>${i}</li>`).join("")}</ul></div>
</div>
</section>
<section class="card"><div class="ct" style="--t:#248A3D">${ICON.spark}Dòng thời gian<small>đậm = đang đi · nhạt = đứng lại · trống = mất GPS</small></div><div class="ticks">${ticks.join("")}</div>${timeline}</section>
<div class="ct" style="--t:#FF9500;margin:6px 0 -4px">${ICON.people}Từng người<small>${people.length} lượt · ${Object.values(drawingsBy).reduce((n, l) => n + l.length, 0)} tranh / ảnh</small></div>
<section class="people">${people.map(card).join("")}</section>
<section>
<div class="card" style="--t:#248A3D"><div class="ct">${ICON.flag}Đề xuất</div><ul>${recs.map((r) => `<li>${r}</li>`).join("")}</ul></div>
</section>
<p class="note"><span>Nguồn: tracklog (offday-tracks), tranh/ảnh (offday-media), bản đồ admin-map.json. Chỉ tính điểm GPS trong sở thú${droppedOff ? ` (đã bỏ ${droppedOff} điểm ở ngoài)` : ""}; bỏ các cú nhảy GPS. Điểm dừng = ở trong 25 m ≥ 2 phút.</span><span>Generated with Claude</span></p>
</body></html>`;
  return html;
}
