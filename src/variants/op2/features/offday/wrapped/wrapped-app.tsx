"use client";

import { useRouter } from "next/navigation";
import { useVariantBase } from "@/lib/variant-base";
import { useEffect, useMemo, useState } from "react";
import { V2Logo, V2Stage } from "@/variants/op2/components/offday/v2";
import { CollectionScreen } from "@/variants/op2/features/offday/wrapped/collection-screen";
import { wrappedCopy } from "@/variants/op2/features/offday/wrapped/copy";
import { DownloadDialog } from "@/variants/op2/features/offday/wrapped/download";
import { loadExportAssets, type ExportAssets, type WrappedKind } from "@/variants/op2/features/offday/wrapped/paint";
import { StravaScreen } from "@/variants/op2/features/offday/wrapped/strava-screen";
import { TitlesScreen } from "@/variants/op2/features/offday/wrapped/titles-screen";
import { demoVisitState } from "@/variants/op2/features/offday/wrapped/seed";
import { computeTour, type LiveTrack } from "@/variants/op2/features/offday/wrapped/tour";
import { useAdminMap } from "@/variants/op2/components/offday/use-admin-map";
import { loadState, saveState, type OffdayState } from "@/variants/op2/lib/offday/state";
import { loadTrack, saveTrack, type OffdayTrack } from "@/variants/op2/lib/offday/track";

type ScreenId = "strava" | "collection" | "titles";

const KIND: Record<ScreenId, WrappedKind> = { strava: "map", collection: "show", titles: "badge" };
/** Default visitor name from local state; "Guest" shows the placeholder instead. */
function visitorName(state: OffdayState | null): string {
  const name = state?.user?.name ?? "";
  return name === "Guest" ? "" : name;
}

export function WrappedApp() {
  // Vietnamese only, like Thư's demo.
  const language = "vi" as const;
  const copy = wrappedCopy(language);
  const router = useRouter();
  const base = useVariantBase();
  const [state, setState] = useState<OffdayState | null>(null);
  const [demo, setDemo] = useState(false);
  const [screen, setScreen] = useState<ScreenId>("strava");
  const [assets, setAssets] = useState<ExportAssets | null>(null);
  const [download, setDownload] = useState<WrappedKind | null>(null);
  const [track, setTrack] = useState<OffdayTrack | null>(null);
  const admin = useAdminMap();

  useEffect(() => {
    const saved = loadState();
    const has = Object.keys(saved.drawings).length > 0;
    setDemo(!has);
    setState(has ? saved : demoVisitState());
    // The recorded walk ends here (the map resumes it after "Phát lại").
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

  const tour = useMemo(() => (state ? computeTour(state, live) : null), [state, live]);
  // Recap ↺ = back to the map, keeping the drawings.
  const toMap = () => router.push(`${base || "/"}?step=map`);
  const openDownload = () => setDownload(KIND[screen]);

  const setName = (name: string) => {
    if (!name || name === visitorName(state)) return;
    setState((current) => {
      if (!current) return current;
      const next = { ...current, user: { name, email: current.user?.email ?? "" } };
      if (!demo) saveState(next);
      return next;
    });
  };

  return (
    <div className="od-phone">
      <V2Stage label={copy.journeyTitle}>
        <V2Logo />
        {!state || !tour ? (
          <p className="od-v2-text" style={{ left: 0, top: 400, width: 402, fontSize: 15 }}>
            {copy.opening}
          </p>
        ) : screen === "strava" ? (
          <StravaScreen tour={tour} assets={assets} locale={language} onReplay={toMap} onNext={() => setScreen("collection")} onDownload={openDownload} />
        ) : screen === "collection" ? (
          <CollectionScreen state={state} locale={language} onReplay={toMap} onNext={() => setScreen("titles")} onDownload={openDownload} />
        ) : (
          <TitlesScreen tour={tour} state={state} locale={language} name={visitorName(state)} onName={setName} onReplay={toMap} onDownload={openDownload} />
        )}
        {state ? (
          <DownloadDialog kind={download} state={state} live={live} locale={language} name={visitorName(state)} onClose={() => setDownload(null)} />
        ) : null}
      </V2Stage>
    </div>
  );
}
