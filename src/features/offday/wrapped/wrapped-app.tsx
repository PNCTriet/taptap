"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { V2Locale, V2Logo, V2Stage } from "@/components/offday/v2";
import { CollectionScreen } from "@/features/offday/wrapped/collection-screen";
import { wrappedCopy } from "@/features/offday/wrapped/copy";
import { DownloadDialog } from "@/features/offday/wrapped/download";
import { loadExportAssets, type ExportAssets, type WrappedKind } from "@/features/offday/wrapped/paint";
import { StravaScreen } from "@/features/offday/wrapped/strava-screen";
import { TitlesScreen } from "@/features/offday/wrapped/titles-screen";
import { demoVisitState } from "@/features/offday/wrapped/seed";
import { computeTour } from "@/features/offday/wrapped/tour";
import { loadState, saveState, type OffdayState } from "@/lib/offday/state";

type ScreenId = "strava" | "collection" | "titles";

const KIND: Record<ScreenId, WrappedKind> = { strava: "map", collection: "show", titles: "badge" };
/** Default visitor name from local state; "Guest" shows the placeholder instead. */
function visitorName(state: OffdayState | null): string {
  const name = state?.user?.name ?? "";
  return name === "Guest" ? "" : name;
}

export function WrappedApp() {
  const { locale } = useExplorer();
  const language = locale === "vi" ? "vi" : "en";
  const copy = wrappedCopy(language);
  const router = useRouter();
  const [state, setState] = useState<OffdayState | null>(null);
  const [demo, setDemo] = useState(false);
  const [screen, setScreen] = useState<ScreenId>("strava");
  const [assets, setAssets] = useState<ExportAssets | null>(null);
  const [download, setDownload] = useState<WrappedKind | null>(null);

  useEffect(() => {
    const saved = loadState();
    const has = Object.keys(saved.drawings).length > 0;
    setDemo(!has);
    setState(has ? saved : demoVisitState());
  }, []);

  useEffect(() => {
    if (!state) return;
    let live = true;
    void loadExportAssets(state).then((loaded) => {
      if (live) setAssets(loaded);
    });
    return () => {
      live = false;
    };
  }, [state]);

  const tour = useMemo(() => (state ? computeTour(state) : null), [state]);
  // Recap ↺ = back to the map, keeping the drawings.
  const toMap = () => router.push("/offday?step=map");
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
        <V2Locale />
        {!state || !tour ? (
          <p className="od-v2-text" style={{ left: 0, top: 400, width: 402, fontSize: 15 }}>
            {copy.opening}
          </p>
        ) : screen === "strava" ? (
          <StravaScreen tour={tour} assets={assets} locale={language} onReplay={toMap} onNext={() => setScreen("collection")} onDownload={openDownload} />
        ) : screen === "collection" ? (
          <CollectionScreen state={state} locale={language} onReplay={toMap} onNext={() => setScreen("titles")} onDownload={openDownload} />
        ) : (
          <TitlesScreen tour={tour} locale={language} name={visitorName(state)} onName={setName} onReplay={toMap} onDownload={openDownload} />
        )}
        {state ? (
          <DownloadDialog kind={download} state={state} locale={language} name={visitorName(state)} onClose={() => setDownload(null)} />
        ) : null}
      </V2Stage>
    </div>
  );
}
