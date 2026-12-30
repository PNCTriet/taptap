"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { HandButton, NhiStage, TapText, at } from "@/components/offday/nhi-ui";
import { useAdminMap } from "@/components/offday/use-admin-map";
import { useRecapExport } from "@/features/offday/wrapped/download";
import { CARD, NAME_BOX, loadExportAssets, type ExportAssets, type WrappedKind } from "@/features/offday/wrapped/paint";
import { RecapCard } from "@/features/offday/wrapped/recap-card";
import { demoVisitState } from "@/features/offday/wrapped/seed";
import type { LiveTrack } from "@/features/offday/wrapped/tour";
import { loadState, saveState, type OffdayState } from "@/lib/offday/state";
import { loadTrack, saveTrack, type OffdayTrack } from "@/lib/offday/track";

/** Order of artboards 9, 10 and 11 in Nhi's 2112.ai. */
const PAGES: ReadonlyArray<{ kind: WrappedKind; label: string }> = [
  { kind: "map", label: "Hành trình của bạn" },
  { kind: "badge", label: "Ngôi sao đang lên của Thảo Cầm Viên" },
  { kind: "show", label: "Các ảnh đã chụp hôm nay" },
];

/** Visitor name from this device; the "Guest" stand-in counts as no name. */
function visitorName(state: OffdayState | null): string {
  const name = state?.user?.name ?? "";
  return name === "Guest" ? "" : name;
}

export function WrappedApp() {
  const router = useRouter();
  const [state, setState] = useState<OffdayState | null>(null);
  const [demo, setDemo] = useState(false);
  const [page, setPage] = useState(0);
  const [assets, setAssets] = useState<ExportAssets | null>(null);
  const [track, setTrack] = useState<OffdayTrack | null>(null);
  const [naming, setNaming] = useState(false);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const admin = useAdminMap();

  useEffect(() => {
    const saved = loadState();
    const has = Object.keys(saved.drawings).length > 0;
    setDemo(!has);
    setState(has ? saved : demoVisitState());
    // The recorded walk ends here (the map resumes it when the visitor goes back).
    const recorded = has ? loadTrack() : null;
    if (recorded && !recorded.finishedAt) {
      const done = { ...recorded, finishedAt: Date.now() };
      saveTrack(done);
      setTrack(done);
    } else setTrack(recorded);
  }, []);

  const live = useMemo<LiveTrack>(() => ({ track, affine: admin.affine }), [track, admin.affine]);

  useEffect(() => {
    if (!state) return;
    let alive = true;
    void loadExportAssets(state, live).then((loaded) => {
      if (alive) setAssets(loaded);
    });
    return () => {
      alive = false;
    };
  }, [state, live]);

  const name = visitorName(state);
  const { progress, error, savePng, saveMp4 } = useRecapExport(assets, name);
  const { kind, label } = PAGES[page]!;
  const go = (next: number) => setPage(Math.max(0, Math.min(PAGES.length - 1, next)));

  const setName = (next: string) => {
    if (!next || next === name) return;
    setState((current) => {
      if (!current) return current;
      const updated = { ...current, user: { name: next, email: current.user?.email ?? "" } };
      if (!demo) saveState(updated);
      return updated;
    });
  };

  return (
    <div className="od-phone">
      <NhiStage label="Tổng kết hành trình" bottom={948}>
        <h1 className="od-n-text" style={at(10, 168, 420)}>
          Chia sẻ thành tựu và hành trình
          <br />
          của bạn hôm nay!
        </h1>
        <div
          className="od-n-swipe"
          onPointerDown={(event) => {
            drag.current = { x: event.clientX, id: event.pointerId };
          }}
          onPointerUp={(event) => {
            const from = drag.current;
            drag.current = null;
            if (!from || from.id !== event.pointerId) return;
            const dx = event.clientX - from.x;
            if (Math.abs(dx) > 40) go(page + (dx < 0 ? 1 : -1));
          }}
        >
          <RecapCard kind={kind} assets={assets} name={name} hideName={naming} label={label} />
          {kind === "badge" ? (
            <TapText
              label="Sửa tên của bạn"
              value={name}
              placeholder="Tên của bạn"
              maxLength={24}
              fontSize={18}
              background="#fff"
              style={at(CARD.x + NAME_BOX[0], CARD.y + NAME_BOX[1], NAME_BOX[2], NAME_BOX[3])}
              onEditing={setNaming}
              onCommit={setName}
            />
          ) : null}
        </div>
        <HandButton art="btn-png" x={34.2} y={799.5} w={181.4} h={52.9} onClick={() => void savePng(kind)} disabled={!assets || progress !== null} testId="wrapped-png">
          PNG
        </HandButton>
        <HandButton art="btn-mp4" x={228} y={802.7} w={181.5} h={53} onClick={() => void saveMp4(kind)} disabled={!assets || progress !== null} testId="wrapped-mp4">
          MP4
        </HandButton>
        <div className="od-n-dots" style={at(110, 858, 220, 44)}>
          <button type="button" aria-label="Trang trước" onClick={() => go(page - 1)} disabled={page === 0}>
            ‹
          </button>
          {PAGES.map((p, i) => (
            <button key={p.kind} type="button" className={`dot${i === page ? " is-on" : ""}`} aria-label={p.label} aria-current={i === page} onClick={() => go(i)} />
          ))}
          <button type="button" aria-label="Trang sau" onClick={() => go(page + 1)} disabled={page === PAGES.length - 1} data-testid="wrapped-next">
            ›
          </button>
        </div>
        <button type="button" className="od-n-map" style={at(160, 898, 120, 44)} onClick={() => router.push("/?step=map")}>
          Về bản đồ
        </button>
        {progress ? (
          <div className="od-n-progress" role="status">
            {progress.label}
            {progress.percent !== null ? <i style={{ "--p": `${progress.percent}%` } as React.CSSProperties} /> : null}
          </div>
        ) : null}
        {error ? (
          <p className="od-n-toast" role="alert">
            {error}
          </p>
        ) : null}
      </NhiStage>
    </div>
  );
}
