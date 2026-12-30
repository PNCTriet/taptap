"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/admin-shell";
import { Button, Notice, Select, useTx } from "@/components/console/kit";
import {
  PILOT_CODES,
  PILOT_GROUP_SIZE,
  playerLink,
  stationLink,
  type PilotGroup,
  type PilotGroupStats,
  type PilotLiveRow,
} from "@/lib/offday/pilot";

type LiveResponse = {
  sample: boolean;
  live: PilotLiveRow[];
  compare: { A: PilotGroupStats; B: PilotGroupStats };
  error?: string;
};

function pct(n: number, d: number): string {
  if (!d) return "—";
  return `${Math.round((n / d) * 100)}%`;
}

function countLabel(n: number, d = PILOT_GROUP_SIZE): string {
  return `${n} / ${d} · ${pct(n, d)}`;
}

function ago(iso: string | null, now: number): string {
  if (!iso) return "—";
  const sec = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.round(sec / 60)}m`;
  return `${Math.round(sec / 3600)}h`;
}

export function PilotAdmin() {
  const tx = useTx();
  const [sample, setSample] = useState(false);
  const [data, setData] = useState<LiveResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [assignCode, setAssignCode] = useState<(typeof PILOT_CODES)[number]>("P01");
  const [assignGroup, setAssignGroup] = useState<"" | PilotGroup>("A");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSample(params.get("sample") === "1");
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/offday/pilot/live${sample ? "?sample=1" : ""}`, { cache: "no-store" });
      const json = (await res.json()) as LiveResponse & { error?: string; detail?: string };
      if (!res.ok) {
        setError(json.error === "STORE_NOT_CONFIGURED" ? tx("Store is not configured yet (needs SUPABASE_SERVICE_ROLE_KEY and the migration).", "Kho dữ liệu chưa sẵn sàng (cần SUPABASE_SERVICE_ROLE_KEY và migration).") : json.detail || json.error || "Error");
        return;
      }
      setError(null);
      setData(json);
      setNow(Date.now());
    } catch {
      setError(tx("Could not refresh.", "Không tải lại được."));
    }
  }, [sample, tx]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 12_000);
    return () => window.clearInterval(id);
  }, [load]);

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const links = useMemo(
    () =>
      PILOT_CODES.map((code) => {
        const group: PilotGroup = code <= "P05" ? "A" : "B";
        return { code, group, href: playerLink(code, group, origin) };
      }),
    [origin]
  );

  const saveAssign = async () => {
    const res = await fetch("/api/offday/pilot/live", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: assignCode, group: assignGroup || null }),
    });
    if (!res.ok) {
      setError(tx("Could not save the group.", "Không lưu được nhóm."));
      return;
    }
    await load();
  };

  return (
    <AdminShell>
      <div className="space-y-5" data-testid="pilot-admin">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-[#1D1D1F]">{tx("Off Day Pilot 01", "Off Day Pilot 01")}</h1>
          <p className="text-[14px] text-[#6E6E73]">
            {tx("Sunday 03/01/2027 · Saigon Zoo · 10 players. Auto-refresh every 12 s.", "Chủ nhật 03/01/2027 · Thảo Cầm Viên · 10 bạn. Tự làm mới mỗi 12 giây.")}
          </p>
        </div>

        {data?.sample ? (
          <Notice tone="info" testId="pilot-sample-banner">
            {tx("SAMPLE DATA — not from the live pilot. For screenshots and layout only.", "DỮ LIỆU MẪU — không phải số liệu pilot thật. Chỉ để chụp màn hình.")}
          </Notice>
        ) : null}
        {error ? <Notice>{error}</Notice> : null}

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold">{tx("Live view", "Theo dõi trực tiếp")}</h2>
            <div className="flex gap-2">
              <a className="inline-flex min-h-11 items-center rounded-xl bg-[#F2F2F7] px-3 text-[14px] font-semibold" href={`/admin/pilot${sample ? "" : "?sample=1"}`}>
                {sample ? tx("Show live data", "Xem dữ liệu thật") : tx("Show sample data", "Xem dữ liệu mẫu")}
              </a>
              <a className="inline-flex min-h-11 items-center rounded-xl bg-[#1F4B66] px-3 text-[14px] font-semibold text-white" href={`/api/offday/pilot/export?kind=players${sample ? "&sample=1" : ""}`}>
                {tx("CSV by player", "CSV theo mã")}
              </a>
              <a className="inline-flex min-h-11 items-center rounded-xl bg-[#F2F2F7] px-3 text-[14px] font-semibold" href={`/api/offday/pilot/export?kind=events${sample ? "&sample=1" : ""}`}>
                {tx("Raw events CSV", "CSV sự kiện")}
              </a>
            </div>
          </div>
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-black/[0.06]">
            <table className="min-w-full text-left text-[13px]" data-testid="pilot-live-table">
              <thead className="bg-[#F2F2F7] text-[#6E6E73]">
                <tr>
                  <th className="px-3 py-2 font-medium">{tx("Code", "Mã")}</th>
                  <th className="px-3 py-2 font-medium">{tx("Group", "Nhóm")}</th>
                  <th className="px-3 py-2 font-medium">{tx("Station", "Trạm")}</th>
                  <th className="px-3 py-2 font-medium">{tx("Done", "Xong")}</th>
                  <th className="px-3 py-2 font-medium">{tx("Time here", "Thời gian")}</th>
                  <th className="px-3 py-2 font-medium">{tx("Last seen", "Lần cuối")}</th>
                  <th className="px-3 py-2 font-medium">{tx("Device", "Máy")}</th>
                  <th className="px-3 py-2 font-medium">{tx("Errors", "Lỗi")}</th>
                </tr>
              </thead>
              <tbody>
                {(data?.live ?? PILOT_CODES.map((code) => ({ code, group: null, entered: false, currentStation: null, stationsCompleted: 0, timeAtStationSec: null, lastSeenAt: null, device: null, recentErrors: [] }))).map((row) => (
                  <tr key={row.code} className={`border-t border-black/[0.06] ${row.recentErrors.length ? "bg-[#FFF1F0]" : ""}`} data-testid={`pilot-row-${row.code}`}>
                    <td className="px-3 py-2 font-semibold">{row.code}</td>
                    <td className="px-3 py-2">{row.group ?? "—"}</td>
                    <td className="px-3 py-2">{row.currentStation ?? (row.entered ? tx("map / idle", "bản đồ") : tx("not entered", "chưa vào"))}</td>
                    <td className="px-3 py-2 tabular-nums">{row.stationsCompleted}</td>
                    <td className="px-3 py-2 tabular-nums">{row.timeAtStationSec == null ? "—" : `${row.timeAtStationSec}s`}</td>
                    <td className="px-3 py-2">{ago(row.lastSeenAt, now)}</td>
                    <td className="px-3 py-2">{row.device ?? "—"}</td>
                    <td className="px-3 py-2 text-[#D70015]">{row.recentErrors[0] ? `${row.recentErrors[0].step ?? ""} ${row.recentErrors[0].message}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-[17px] font-semibold">{tx("A vs B", "Nhóm A vs B")}</h2>
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-black/[0.06]">
            <table className="min-w-full text-left text-[13px]" data-testid="pilot-ab-table">
              <thead className="bg-[#F2F2F7] text-[#6E6E73]">
                <tr>
                  <th className="px-3 py-2 font-medium">{tx("Metric", "Chỉ số")}</th>
                  <th className="px-3 py-2 font-medium">A</th>
                  <th className="px-3 py-2 font-medium">B</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    [tx("Entered the app", "Vào app"), data?.compare.A.entered, data?.compare.B.entered],
                    [tx("Completed station 1", "Xong trạm 1"), data?.compare.A.station1, data?.compare.B.station1],
                    [tx("Continued to station 2", "Đi tiếp trạm 2"), data?.compare.A.station2, data?.compare.B.station2],
                    [tx("Completed the route (≥3)", "Hết tuyến (≥3)"), data?.compare.A.fullRoute, data?.compare.B.fullRoute],
                    [tx("Downloaded Wrap", "Tải Wrap"), data?.compare.A.wrapDownloaded, data?.compare.B.wrapDownloaded],
                  ] as const
                ).map(([label, a, b]) => (
                  <tr key={label} className="border-t border-black/[0.06]">
                    <td className="px-3 py-2">{label}</td>
                    <td className="px-3 py-2 tabular-nums">{a == null ? "—" : countLabel(a)}</td>
                    <td className="px-3 py-2 tabular-nums">{b == null ? "—" : countLabel(b)}</td>
                  </tr>
                ))}
                <tr className="border-t border-black/[0.06]">
                  <td className="px-3 py-2">{tx("QR instead of NFC", "QR thay NFC")}</td>
                  <td className="px-3 py-2 tabular-nums">
                    {data ? `${data.compare.A.qrEntries} / ${data.compare.A.stationEntries} · ${data.compare.A.qrShare == null ? "—" : pct(data.compare.A.qrEntries, data.compare.A.stationEntries)}` : "—"}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {data ? `${data.compare.B.qrEntries} / ${data.compare.B.stationEntries} · ${data.compare.B.qrShare == null ? "—" : pct(data.compare.B.qrEntries, data.compare.B.stationEntries)}` : "—"}
                  </td>
                </tr>
                <tr className="border-t border-black/[0.06]">
                  <td className="px-3 py-2">{tx("Average time per station", "Thời gian TB mỗi trạm")}</td>
                  <td className="px-3 py-2 tabular-nums">{data?.compare.A.avgStationSec == null ? "—" : `${Math.round(data.compare.A.avgStationSec)}s`}</td>
                  <td className="px-3 py-2 tabular-nums">{data?.compare.B.avgStationSec == null ? "—" : `${Math.round(data.compare.B.avgStationSec)}s`}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-2 rounded-2xl bg-white p-4 ring-1 ring-black/[0.06]">
          <h2 className="text-[17px] font-semibold">{tx("Assign group", "Gán nhóm")}</h2>
          <p className="text-[13px] text-[#6E6E73]">{tx("Correct a player's group if the personal link was wrong.", "Sửa nhóm nếu link cá nhân bị sai.")}</p>
          <div className="flex flex-wrap gap-2">
            <Select value={assignCode} onChange={(e) => setAssignCode(e.target.value as (typeof PILOT_CODES)[number])} className="w-auto">
              {PILOT_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
            <Select value={assignGroup} onChange={(e) => setAssignGroup(e.target.value as "" | PilotGroup)} className="w-auto">
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="">{tx("Unassigned", "Chưa gán")}</option>
            </Select>
            <Button type="button" onClick={() => void saveAssign()} disabled={sample}>
              {tx("Save", "Lưu")}
            </Button>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-[17px] font-semibold">{tx("Player links", "Link người chơi")}</h2>
          <p className="text-[13px] text-[#6E6E73]">
            {tx("Each phone opens its own link once. Later NFC/QR visits keep the cookie.", "Mỗi máy mở link riêng một lần. Các lần chạm NFC/QR sau vẫn nhận ra máy.")}
          </p>
          <ul className="grid gap-1 text-[13px] sm:grid-cols-2">
            {links.map((item) => (
              <li key={item.code} className="rounded-xl bg-white px-3 py-2 ring-1 ring-black/[0.06]">
                <span className="font-semibold">{item.code}</span> · {item.group} · <code>{item.href}</code>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-[#6E6E73]">
            {tx("NFC tag", "Thẻ NFC")}: <code>{stationLink("voi", "nfc", origin)}</code>
            <br />
            {tx("QR fallback", "QR dự phòng")}: <code>{stationLink("voi", "qr", origin)}</code>
          </p>
        </section>
      </div>
    </AdminShell>
  );
}
