"use client";

import { useEffect, useMemo, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { CollectionScreen } from "@/features/offday/wrapped/collection-screen";
import { WrappedShell, WrappedTop } from "@/features/offday/wrapped/chrome";
import { ExportScreen } from "@/features/offday/wrapped/export-screen";
import { StravaScreen } from "@/features/offday/wrapped/strava-screen";
import { TitlesScreen } from "@/features/offday/wrapped/titles-screen";
import { demoVisitState } from "@/features/offday/wrapped/seed";
import { computeTour } from "@/features/offday/wrapped/tour";
import { loadState, type OffdayState } from "@/lib/offday/state";
import "@/features/offday/wrapped/wrapped.css";

type ScreenId = "strava" | "collection" | "titles" | "export";

export function WrappedApp() {
  const { locale } = useExplorer();
  const language = locale === "vi" ? "vi" : "en";
  const [state, setState] = useState<OffdayState | null>(null);
  const [screen, setScreen] = useState<ScreenId>("strava");

  useEffect(() => {
    const saved = loadState();
    setState(Object.keys(saved.drawings).length > 0 ? saved : demoVisitState());
  }, []);

  const tour = useMemo(() => (state ? computeTour(state) : null), [state]);

  return (
    <WrappedShell>
      <WrappedTop />
      {!state || !tour ? (
        <p className="m-auto text-[15px] text-[#555]">{language === "vi" ? "Đang mở ngày của bạn…" : "Opening your day…"}</p>
      ) : screen === "strava" ? (
        <StravaScreen tour={tour} locale={language} onNext={() => setScreen("collection")} />
      ) : screen === "collection" ? (
        <CollectionScreen state={state} locale={language} onNext={() => setScreen("titles")} />
      ) : screen === "titles" ? (
        <TitlesScreen tour={tour} locale={language} onNext={() => setScreen("export")} />
      ) : (
        <ExportScreen state={state} locale={language} />
      )}
    </WrappedShell>
  );
}
