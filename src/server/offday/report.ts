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
export function vnDay(t: number) {
  return new Date(t + VN_OFFSET).toISOString().slice(0, 10);
}

export function renderReportHtml(input: ReportInput): string {
  const { date, doc } = input;
  const DATE = date.split("-").reverse().join("/");
  const projection = doc ? projectionFor(doc) : null;
  const dayLogs = input.logs
    .map((l) => ({ ...l, points: l.points.filter((p) => vnDay(p.t) === date).sort((a, b) => a.t - b.t) }))
    .filter((l) => l.points.length > 1);
  const logs = dayLogs.map((l) => ({ name: l.name || l.email || "?", userId: l.userId, source: l.source, startedAt: l.startedAt, points: l.points as TrackPoint[] }));
  const dayDrawings = input.drawings.filter((d) => vnDay(Date.parse(d.createdAt)) === date);
const COLORS = ["#ff5a36", "#2f6bff", "#12a150", "#b23bd6", "#f2a900", "#00a3b4"];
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
for (const d of dayDrawings) (drawingsBy[d.userId] ??= []).push(d);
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
  const v = [...p.visited.keys()].map((id) => enclosures.find((e) => e.id === id)!.emoji).join(" ") || "—";
  const pics = (drawingsBy[p.userId] ?? []).slice(0, 5).map((d) => `<span class="pic">${d.photoDataUrl ? `<img src="${d.photoDataUrl}">` : ""}<img src="${d.dataUrl}"></span>`).join("");
  return `<div class="person" style="--c:${p.color}">
    <div class="ph"><i></i><b>${esc(p.name)}</b>${p.source === "admin" ? '<span class="tag">admin · thực địa</span>' : ""}<span class="time">${fmtTime(p.first)}–${fmtTime(p.last)}</span></div>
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
  return `<div class="tl" style="--c:${p.color}"><label>${esc(p.name.split(" ").slice(-1)[0] ?? p.name)}</label><div class="bar">${bars.join("")}</div></div>`;
}).join("");

const hot = enclosures
  .map((e) => ({ e, people: people.filter((p) => p.passed.has(e.id)).length, min: Math.round((allVisited.get(e.id) ?? 0) / 60) }))
  .filter((h) => h.people > 0 || h.min > 0)
  .sort((a, b) => b.min - a.min || b.people - a.people)
  .slice(0, 8);
const hotMax = Math.max(1, ...hot.map((h) => h.min));
const hotHtml = hot.length
  ? hot.map((h) => `<div class="hot"><label>${h.e.emoji} ${esc(h.e.name)}</label><div class="hb"><i style="width:${(h.min / hotMax) * 100}%"></i></div><span>${h.min}′ · ${h.people} người</span></div>`).join("")
  : '<p class="muted">Chưa có ai dừng ở chuồng nào (cần GPS chuồng trên bản đồ admin).</p>';
const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Off Day · Testflight ${DATE}</title>
<link href="https://fonts.googleapis.com/css2?family=Quicksand:wght@500;600;700&display=swap" rel="stylesheet">
<style>
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}
body{width:210mm;height:297mm;font-family:Quicksand,system-ui,sans-serif;color:#1d1b20;background:#f6f3ee;padding:9mm 9mm 7mm;display:flex;flex-direction:column;gap:3.2mm;font-size:8.6pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}
header{display:flex;justify-content:space-between;align-items:flex-end}
.k{font-size:7pt;letter-spacing:.18em;text-transform:uppercase;color:#8a8478;font-weight:700}
h1{font-size:21pt;line-height:1;font-weight:700;letter-spacing:-.01em}h1 span{color:#ff5a36}
.sub{color:#6b665e;font-size:8.4pt;margin-top:1mm}
.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:2.4mm}
.kpi{background:#fff;border-radius:3.5mm;padding:2.6mm 3mm;border:1px solid #ebe5da}
.kpi em{display:block;font-style:normal;font-size:16pt;font-weight:700;line-height:1.05}.kpi small{color:#8a8478;font-weight:600}
.grid{display:grid;grid-template-columns:1.55fr 1fr;gap:3mm;flex:1;min-height:0}
.panel{background:#fff;border-radius:4mm;border:1px solid #ebe5da;padding:3mm;display:flex;flex-direction:column;min-height:0}
.panel h2{font-size:9.5pt;font-weight:700;margin-bottom:1.6mm;display:flex;justify-content:space-between;align-items:baseline}.panel h2 small{color:#8a8478;font-weight:600;font-size:7pt}
.map{position:relative;border-radius:2.5mm;overflow:hidden;background:#fff}
.map img{display:block;width:100%;opacity:.55}.map svg{position:absolute;inset:0;width:100%;height:100%}
.map polyline{fill:none;stroke-width:13;stroke-linecap:round;stroke-linejoin:round;stroke-opacity:.9}
.legend{display:flex;gap:3mm;flex-wrap:wrap;margin-top:1.6mm;color:#6b665e;font-weight:600;font-size:7.4pt}.legend i{display:inline-block;width:5mm;height:1.6mm;border-radius:1mm;margin-right:1mm;vertical-align:middle}
.tlw{margin-top:2.4mm}.ticks{position:relative;height:3.4mm;margin-left:14mm;color:#8a8478;font-size:6.6pt;font-weight:700}.ticks span{position:absolute;transform:translateX(-50%)}
.tl{display:flex;align-items:center;gap:1.5mm;margin-top:1.1mm}.tl label{width:12.5mm;font-weight:700;font-size:7.4pt;text-align:right;color:var(--c)}
.bar{position:relative;flex:1;height:3mm;background:#f3efe8;border-radius:1.5mm;overflow:hidden}.bar i{position:absolute;top:0;bottom:0}.bar i.m{background:var(--c)}.bar i.s{background:var(--c);opacity:.28}
.people{display:flex;flex-direction:column;gap:2mm;overflow:hidden}
.person{border-left:1.4mm solid var(--c);background:#fbf9f6;border-radius:2.5mm;padding:2mm 2.6mm}
.ph{display:flex;align-items:center;gap:1.6mm;flex-wrap:wrap}.ph i{width:2.4mm;height:2.4mm;border-radius:50%;background:var(--c)}.ph b{font-size:9pt}.ph .time{margin-left:auto;color:#8a8478;font-weight:600;font-size:7.4pt}
.tag{font-size:6.4pt;font-weight:700;background:#1d1b20;color:#fff;border-radius:2mm;padding:.2mm 1.4mm}
.nums{display:grid;grid-template-columns:repeat(4,1fr);gap:1mm;margin-top:1.2mm}.nums em{display:block;font-style:normal;font-weight:700;font-size:11pt;line-height:1.05}.nums small{color:#8a8478;font-weight:600;font-size:6.6pt}
.row{display:flex;justify-content:space-between;margin-top:1mm;color:#6b665e;font-weight:600;font-size:7.4pt}.emo{font-size:9pt;letter-spacing:.5mm}
.pics{display:flex;gap:1.2mm;margin-top:1.4mm}.pic{position:relative;width:13mm;height:13mm;border-radius:1.6mm;border:1px solid #e3ddd2;overflow:hidden;background:#fff}.pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.bottom{display:grid;grid-template-columns:1.55fr 1fr;gap:3mm}
ul{padding-left:3.6mm}li{margin:.8mm 0;line-height:1.35}
.print{position:fixed;right:6mm;top:6mm;font:700 9pt Quicksand,sans-serif;background:#1d1b20;color:#fff;border:0;border-radius:4mm;padding:2mm 4mm;cursor:pointer}@media print{.print{display:none}}
.hot{display:flex;align-items:center;gap:2mm;margin-top:1mm;font-size:7.6pt}.hot label{width:30mm;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hb{flex:1;height:2.6mm;background:#f3efe8;border-radius:1.3mm;overflow:hidden}.hb i{display:block;height:100%;background:linear-gradient(90deg,#ff5a36,#f2a900);border-radius:1.3mm}.hot span{width:20mm;text-align:right;color:#6b665e;font-weight:600}.muted{color:#8a8478}
.note{color:#8a8478;font-size:6.8pt;display:flex;justify-content:space-between}
</style></head><body>
<header><div><p class="k">Off Day · Thảo Cầm Viên · Testflight</p><h1>Báo cáo buổi test <span>${DATE}</span></h1><button class="print" onclick="window.print()">In / Lưu PDF</button><p class="sub">${uniqueNames} người thử · ${fmtTime(dayStart)}–${fmtTime(dayEnd)} · dữ liệu GPS ghi tự động từ app</p></div>
<div style="text-align:right"><p class="k">offday.howlslab.com</p></div></header>
<section class="kpis">
<div class="kpi"><em>${uniqueNames}</em><small>người tham gia</small></div>
<div class="kpi"><em>${totalKm.toFixed(2)}<span style="font-size:9pt"> km</span></em><small>tổng quãng đường</small></div>
<div class="kpi"><em>${hours(totalMoving)}</em><small>tổng thời gian di chuyển</small></div>
<div class="kpi"><em>${dayDrawings.length}</em><small>tranh vẽ / ảnh lưu lại</small></div>
<div class="kpi"><em>${new Set(people.flatMap((p) => [...p.passed])).size}<span style="font-size:9pt">/${ANIMALS.length}</span></em><small>chuồng có người ghé</small></div>
</section>
<section class="grid">
<div class="panel"><h2>Lộ trình trên bản đồ Off Day <small>○ bắt đầu · ● kết thúc · vòng tròn = điểm dừng</small></h2>
<div class="map"><img src="/offday/map-v7.png"><svg viewBox="0 0 1715 1085">${routes}${stopDots}${ends}</svg></div>
<div class="legend">${people.map((p) => `<span><i style="background:${p.color}"></i>${esc(p.name)}${p.source === "admin" ? " (admin)" : ""}</span>`).join("")}</div>
<div class="tlw"><h2 style="margin:0">Dòng thời gian <small>đậm = đang đi · nhạt = đứng lại · trống = mất GPS</small></h2><div class="ticks">${ticks.join("")}</div>${timeline}</div>
<div class="tlw"><h2 style="margin:0 0 1mm">Chuồng được ghé <small>phút dừng lại · số người đi qua</small></h2>${hotHtml}</div>
</div>
<div class="panel"><h2>Từng người <small>quãng đường · thời gian · điểm dừng</small></h2><div class="people">${people.map(card).join("")}</div></div>
</section>
<section class="bottom">
<div class="panel"><h2>Hành vi ghi nhận</h2><ul>${insights.map((i) => `<li>${i}</li>`).join("")}</ul></div>
<div class="panel"><h2>Đề xuất</h2><ul>${recs.map((r) => `<li>${r}</li>`).join("")}</ul></div>
</section>
<p class="note"><span>Nguồn: tracklog (offday-tracks), tranh/ảnh (offday-media), bản đồ admin-map.json. Quãng đường theo GPS đã lọc nhiễu; điểm dừng = ở trong 25 m ≥ 2 phút.</span><span>Generated with Claude</span></p>
</body></html>`;
  return html;
}
