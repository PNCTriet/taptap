"use client";

import { useRouter } from "next/navigation";
import { useVariantBase } from "@/lib/variant-base";
import { useEffect, useMemo, useState } from "react";
import { OdLang } from "@/components/offday/ink";
import { useLang } from "@/components/offday/use-lang";
import { CarouselScreen } from "@/features/offday/carousel/carousel-screen";
import { CollectionScreen } from "@/features/offday/wrapped/collection-screen";
import { wrappedCopy } from "@/features/offday/wrapped/copy";
import { DownloadDialog } from "@/features/offday/wrapped/download";
import { loadExportAssets, type ExportAssets, type WrappedKind } from "@/features/offday/wrapped/paint";
import { StravaScreen } from "@/features/offday/wrapped/strava-screen";
import { TitlesScreen } from "@/features/offday/wrapped/titles-screen";
import { demoVisitState } from "@/features/offday/wrapped/seed";
import { animalsMet, isOpen } from "@/data/offday/milestones";
import { computeTour, type LiveTrack } from "@/features/offday/wrapped/tour";
import { useAdminMap } from "@/components/offday/use-admin-map";
import { loadState, saveState, type OffdayState } from "@/lib/offday/state";
import { loadTrack, saveTrack, type OffdayTrack } from "@/lib/offday/track";
import { readPilotGroup, showsNewWrap } from "@/lib/offday/pilot-group";
import { pageLoadMs, pilotLog } from "@/lib/offday/pilot-track";

type DownloadScreen = "strava" | "collection" | "titles";
type ScreenId = "carousel" | DownloadScreen;

const KIND: Record<DownloadScreen, WrappedKind> = { strava: "map", collection: "show", titles: "badge" };
function visitorName(state: OffdayState | null): string {
  const name = state?.user?.name ?? "";
  return name === "Guest" ? "" : name;
}

export function WrappedApp() {
  const [language, setLanguage] = useLang();
  const copy = wrappedCopy(language);
  const router = useRouter();
  const base = useVariantBase();
  const [state, setState] = useState<OffdayState | null>(null);
  const [demo, setDemo] = useState(false);
  const [screen, setScreen] = useState<ScreenId>("carousel");
  const [assets, setAssets] = useState<ExportAssets | null>(null);
  const [download, setDownload] = useState<WrappedKind | null>(null);
  /** The new wrap opens at the last stop. Before that this page shows the album. */
  const [album, setAlbum] = useState(false);
  const [track, setTrack] = useState<OffdayTrack | null>(null);
  const admin = useAdminMap();

  useEffect(() => {
    const opened = Date.now();
    if (!showsNewWrap(readPilotGroup())) setScreen("strava");
    const saved = loadState();
    const has = Object.keys(saved.drawings).length > 0;
    const early = has && showsNewWrap(readPilotGroup()) && !isOpen("wrapped", animalsMet(saved));
    setAlbum(early);
    setDemo(!has);
    setState(has ? saved : demoVisitState());
    pilotLog("wrap_open", { step: "wrap", payload: { loadMs: pageLoadMs() ?? Date.now() - opened, ...(early ? { album: true } : {}) } });
    const recorded = has ? loadTrack() : null;
    if (recorded && !recorded.finishedAt && !early) {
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
  const toMap = () => router.push(`${base || "/"}?step=map`);
  const toProfile = () => router.push(`${base || "/"}?step=profile`);
  const openDownload = () => {
    if (screen !== "carousel") setDownload(KIND[screen]);
  };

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
      <div className="od-ink" style={{ minHeight: "100dvh" }}>
        <OdLang lang={language} onLang={setLanguage} />
        {!state || !tour ? (
          <p className="od-recap-caption">{copy.opening}</p>
        ) : screen === "carousel" ? (
          <CarouselScreen state={state} tour={tour} locale={language} album={album} reveal={!album && !demo} onMap={toMap} onNext={() => setScreen("strava")} />
        ) : screen === "strava" ? (
          <StravaScreen tour={tour} assets={assets} locale={language} onReplay={toMap} onNext={() => setScreen("collection")} onDownload={openDownload} />
        ) : screen === "collection" ? (
          <CollectionScreen state={state} locale={language} onReplay={toMap} onNext={() => setScreen("titles")} onDownload={openDownload} />
        ) : (
          <TitlesScreen tour={tour} locale={language} name={visitorName(state)} onName={setName} onProfile={toProfile} />
        )}
        {state ? (
          <DownloadDialog kind={download} state={state} live={live} locale={language} name={visitorName(state)} onClose={() => setDownload(null)} />
        ) : null}
      </div>
    </div>
  );
}
