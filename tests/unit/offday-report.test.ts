import { writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { renderReportHtml } from "@/server/offday/report";
import { createEmptyAdminMap, applyCalibration } from "@/features/offday/admin/schema";

const LAT0 = 10.7885, LNG0 = 106.7035, kx = 111_320 * Math.cos((LAT0 * Math.PI) / 180);
const ground = (x: number, y: number) => ({ lat: LAT0 - ((y / 100) * 380) / 111_320, lng: LNG0 + ((x / 100) * 600) / kx });

function walk(start: number, path: [number, number][], stepSec = 20) {
  const pts = [];
  let t = start;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1]!, [bx, by] = path[i]!;
    for (let k = 0; k < 12; k++) {
      const g = ground(ax + ((bx - ax) * k) / 12, ay + ((by - ay) * k) / 12);
      pts.push({ ...g, t, acc: 8 });
      t += stepSec * 1000;
    }
    for (let k = 0; k < 8; k++) { const g = ground(bx, by); pts.push({ ...g, t, acc: 9 }); t += 20_000; }
  }
  return pts;
}

describe("testflight report", () => {
  it("renders one page with routes, people and notes", () => {
    const doc = createEmptyAdminMap();
    doc.calibration.anchors = [
      { id: "a1", mapX: 10, mapY: 15, ...ground(10, 15), accuracyMeters: 5, samples: 3 },
      { id: "a2", mapX: 85, mapY: 20, ...ground(85, 20), accuracyMeters: 5, samples: 3 },
      { id: "a3", mapX: 20, mapY: 85, ...ground(20, 85), accuracyMeters: 5, samples: 3 },
    ];
    const start = Date.parse("2026-12-06T08:00:00+07:00");
    const html = renderReportHtml({
      date: "2026-12-06",
      doc: applyCalibration(doc),
      logs: [
        { userId: "u1", name: "Ngọc Hải Đông", email: null, source: "visitor", startedAt: start, finishedAt: null, updatedAt: "", points: walk(start, [[60, 90], [64, 27], [47, 30], [30, 60]]) },
        { userId: "u2", name: "Yến Nhi", email: null, source: "visitor", startedAt: start + 3600_000, finishedAt: null, updatedAt: "", points: walk(start + 3600_000, [[60, 90], [80, 60], [64, 27]]) },
      ],
      drawings: ["giraffe", "zebra", "elephant", "hippo", "deer", "tiger", "monkey"].map((animalId, i) => ({
        userId: "u1", name: "Ngọc Hải Đông", email: null, animalId,
        dataUrl: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'><path d='M1 8 Q5 ${i} 9 8' stroke='black' fill='none'/></svg>`)}`,
        durationSec: 20 + i * 7, autoSubmit: false,
        createdAt: new Date(start + i * 600_000).toISOString(), updatedAt: "",
      })),
      states: [],
    });
    if (process.env.REPORT_OUT) writeFileSync(process.env.REPORT_OUT, html);
    expect(html).toContain("Báo cáo buổi test");
    expect(html.match(/<polyline /g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain("Ngọc Hải Đông");
  });

  it("ignores GPS fixes outside the zoo (sign-in at home) in the distance", () => {
    const doc = createEmptyAdminMap();
    doc.calibration.anchors = [
      { id: "a1", mapX: 10, mapY: 15, ...ground(10, 15), accuracyMeters: 5, samples: 3 },
      { id: "a2", mapX: 85, mapY: 20, ...ground(85, 20), accuracyMeters: 5, samples: 3 },
      { id: "a3", mapX: 20, mapY: 85, ...ground(20, 85), accuracyMeters: 5, samples: 3 },
    ];
    const start = Date.parse("2026-12-06T08:00:00+07:00");
    const inZoo = walk(start + 3600_000, [[60, 90], [64, 27]]);
    const home = [0, 1, 2].map((i) => ({ lat: 10.85, lng: 106.77, t: start + i * 60_000, acc: 10 }));
    const render = (points: typeof inZoo) =>
      renderReportHtml({
        date: "2026-12-06",
        doc: applyCalibration(doc),
        logs: [{ userId: "u1", name: "A", email: null, source: "visitor", startedAt: start, finishedAt: null, updatedAt: "", points }],
        drawings: [],
        states: [],
      });
    const km = (html: string) => html.match(/Tổng quãng đường<\/small><em>([\d.]+)/)?.[1];
    expect(km(render([...home, ...inZoo]))).toBe(km(render(inZoo)));
    expect(render([...home, ...inZoo])).toContain("đã bỏ 3 điểm");
  });
});
