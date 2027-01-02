"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { ANIMALS, getSpot, isEgg, type OffdaySpot } from "@/data/offday/animals";
import { STICKER_SCATTER } from "@/data/offday/stickers";
import { computeTour } from "@/features/offday/wrapped/tour";
import { OFFDAY_BYPASS_MANDATORY_LOGIN } from "@/lib/offday/auth-access";
import { WRAPPED_PATH } from "@/lib/offday/map";
import { useVariantBase } from "@/lib/variant-base";
import { syncMedia } from "@/lib/offday/media-sync";
import { pilotLog } from "@/lib/offday/pilot-track";
import { clearShots } from "@/lib/offday/shots-store";
import { emptyState, loadState, resetState, saveState, withDrawing, type OffdayDrawing, type OffdayState } from "@/lib/offday/state";
import { readPilotGroup, rememberPilotGroup, showsNewWrap } from "@/lib/offday/pilot-group";
import { addRetake, clearNotes } from "@/lib/offday/wrap-notes";
import { OdLang, OdLogo, OdPill, OdScreen, OdSticker, type Lang, type T } from "./ink";
import { FinalsScreen } from "./finals-screen";
import { IntroScreen } from "./intro-screen";
import { animalsMet } from "@/data/offday/milestones";
import { PhotoStop } from "./photo-stop";
import { PersonalMap } from "./personal-map";
import { PrintResult } from "./print-result";
import { ProfileScreen } from "./profile-screen";
import { ResultScreen } from "./result-screen";
import { useAdminMap } from "./use-admin-map";
import { hasLang, useLang } from "./use-lang";
import { useTrackRecorder } from "./use-track";
import { WrapStrip } from "./wrap-strip";

type Screen =
  | { name: "loading" }
  /** The question the walk answers, once, before wherever the link was going. */
  | { name: "intro"; next: Screen }
  | { name: "profile" }
  | { name: "photo"; animalId: string; runId: number }
  | { name: "result"; animalId: string }
  /** The growing wrap. `added` is the print that falls in; none when opened from the map. */
  | { name: "strip"; added: string | null }
  /** The eighth stop: two animals left. */
  | { name: "finals" }
  | { name: "login" }
  | { name: "map"; to?: string };

/** Local stand-in when Google sign-in is not set up (preview builds). */
const GUEST = { name: "Guest", email: "" };

/** Where this enclosure sits in the visit (1-based), counting it as next when it is new. Null for a hidden spot. */
function placeOf(state: OffdayState, spot: OffdaySpot): number | null {
  if (isEgg(spot)) return null;
  const order = state.order.filter((id) => ANIMALS.some((animal) => animal.id === id));
  const at = order.indexOf(spot.id);
  return (at < 0 ? order.length : at) + 1;
}

function ensureGuestLocalState(loaded: OffdayState): OffdayState {
  if (!OFFDAY_BYPASS_MANDATORY_LOGIN || loaded.user) return loaded;
  const next = { ...loaded, user: GUEST };
  saveState(next);
  return next;
}

/**
 * Off Day: Login (or Map if already signed in) → map → photo → result → recap.
 * English by default, with VI. `?tag=<id>` opens that spot after sign-in; `?reset` clears this device.
 */
export function OffDayApp() {
  const { isAuthenticated, isSupabaseConfigured, signInWithGoogle, signOut, user, authError, hydrated } = useExplorer();
  const [lang, setLang] = useLang();
  const t: T = (text) => text[lang];
  const router = useRouter();
  const base = useVariantBase();
  const [state, setState] = useState<OffdayState>(emptyState);
  const [screen, setScreen] = useState<Screen>({ name: "loading" });
  const [signInError, setSignInError] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState(false);
  const [pendingTag, setPendingTag] = useState<string | null>(null);

  const startPhoto = (animalId: string) => {
    pilotLog("station_enter", { stationId: animalId, src: "unknown", step: "photo" });
    setScreen({ name: "photo", animalId, runId: Date.now() });
  };

  const admin = useAdminMap();
  const recording = Boolean(state.user) && (screen.name === "map" || screen.name === "photo" || screen.name === "result" || screen.name === "strip" || screen.name === "finals" || screen.name === "profile");
  const { track, reset: resetTrack } = useTrackRecorder(recording);
  /** What the lines may say about the walk so far. Same sum as on the wrap, so the two never disagree. */
  const walk = useMemo(() => {
    const tour = computeTour(state, { track, affine: admin.affine });
    return { km: tour.source === "gps" ? tour.distanceMeters / 1000 : null, startedAt: track?.startedAt ?? null };
  }, [state, track, admin.affine]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const resetting = params.has("reset");
    let loaded = resetting ? resetState() : loadState();
    if (resetting) {
      resetTrack();
      void clearShots();
      clearNotes();
    }
    const tag = getSpot(params.get("tag"));
    // The tracker also does this, but only after this screen has chosen what to show.
    rememberPilotGroup(params.get("g"));
    if (showsNewWrap(readPilotGroup()) && !hasLang() && navigator.language.startsWith("vi")) setLang("vi");
    const fresh = !loaded.onboarded && !loaded.order.length && showsNewWrap(readPilotGroup());
    const begin = (next: Screen) => setScreen(fresh ? { name: "intro", next } : next);

    if (params.get("auth_error")) {
      loaded = ensureGuestLocalState(loaded);
      setState(loaded);
      begin(OFFDAY_BYPASS_MANDATORY_LOGIN ? { name: "map" } : { name: "login" });
      setSignInError("callback_failed");
    } else if (params.get("step") === "profile" && (loaded.user || OFFDAY_BYPASS_MANDATORY_LOGIN)) {
      loaded = ensureGuestLocalState(loaded);
      setState(loaded);
      begin({ name: "profile" });
    } else if (tag) {
      if (loaded.user || OFFDAY_BYPASS_MANDATORY_LOGIN) {
        loaded = ensureGuestLocalState(loaded);
        setState(loaded);
        begin({ name: "photo", animalId: tag.id, runId: Date.now() });
      } else {
        setState(loaded);
        setPendingTag(tag.id);
        begin({ name: "login" });
      }
    } else if (loaded.user || OFFDAY_BYPASS_MANDATORY_LOGIN) {
      loaded = ensureGuestLocalState(loaded);
      setState(loaded);
      begin({ name: "map" });
    } else {
      setState(loaded);
      begin({ name: "login" });
    }
    if (params.has("tag") || params.has("step") || params.has("auth_error") || params.has("reset")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    // Runs once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = useCallback((fn: (s: OffdayState) => OffdayState) => {
    setState((prev) => {
      const next = fn(prev);
      const saved = saveState(next);
      queueMicrotask(() => setSaveNote(!saved));
      return next;
    });
  }, []);

  useEffect(() => {
    if (screen.name === "loading" || !hydrated || !isAuthenticated || !user) return;
    const email = user.email ?? "";
    if (state.user && state.user.email === email && email) return;
    update((s) => ({ ...s, user: { name: user.displayName || user.name || email, email } }));
  }, [screen.name, hydrated, isAuthenticated, user, state.user, update]);

  useEffect(() => {
    if (!hydrated || screen.name === "loading") return;
    const timer = window.setTimeout(() => void syncMedia(state), 1500);
    return () => window.clearTimeout(timer);
  }, [hydrated, state, screen.name]);

  useEffect(() => {
    if (screen.name !== "login" || !state.user) return;
    if (pendingTag) {
      setScreen({ name: "photo", animalId: pendingTag, runId: Date.now() });
      setPendingTag(null);
    } else setScreen({ name: "map" });
  }, [screen.name, state.user, pendingTag]);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.lang = lang;
  }, [screen, lang]);

  useEffect(() => {
    if (screen.name === "map") pilotLog("map_open", { step: "map" });
    if (screen.name === "login") pilotLog("login_shown", { step: "login" });
  }, [screen.name]);

  useEffect(() => {
    if (screen.name !== "login") return;
    if (state.user || isAuthenticated) pilotLog("login_ok", { step: "login" });
  }, [screen.name, state.user, isAuthenticated]);

  const onSubmit = useCallback(
    (animalId: string, drawing: OffdayDrawing, film?: string | null) => {
      update((s) => withDrawing(s, animalId, drawing));
      pilotLog("station_complete", {
        stationId: animalId,
        step: "result",
        payload: { durationSec: drawing.durationSec, filterId: drawing.filterId ?? "", ...(film ? { film } : {}) },
      });
      setScreen({ name: "result", animalId });
    },
    [update]
  );

  const afterResult = (added: string) => {
    const next: Screen = showsNewWrap(readPilotGroup()) ? { name: "strip", added } : { name: "map" };
    if (OFFDAY_BYPASS_MANDATORY_LOGIN) {
      if (!state.user && !isAuthenticated) {
        update((s) => ({ ...s, user: s.user ?? GUEST }));
      }
      setScreen(next);
      return;
    }
    if (!state.user && !isAuthenticated) setScreen({ name: "login" });
    else setScreen(next);
  };

  const signIn = async () => {
    setSignInError(null);
    if (hydrated && isAuthenticated) {
      if (pendingTag) {
        setScreen({ name: "photo", animalId: pendingTag, runId: Date.now() });
        setPendingTag(null);
      } else setScreen({ name: "map" });
      return;
    }
    if (!isSupabaseConfigured) {
      update((s) => ({ ...s, user: s.user ?? GUEST }));
      if (pendingTag) {
        setScreen({ name: "photo", animalId: pendingTag, runId: Date.now() });
        setPendingTag(null);
      } else setScreen({ name: "map" });
      return;
    }
    const res = await signInWithGoogle(`${base || "/"}?step=map`);
    if (!res.ok) {
      setSignInError(res.error ?? "error");
      pilotLog("login_stall", { step: "login", payload: { message: String(res.error ?? "error").slice(0, 80) } });
    } else {
      pilotLog("login_ok", { step: "login" });
    }
  };

  let content: React.ReactNode = null;
  switch (screen.name) {
    case "loading":
      content = null;
      break;
    case "intro":
      content = (
        <IntroScreen
          lang={lang}
          onLang={setLang}
          onStart={() => {
            update((s) => ({ ...s, onboarded: true }));
            setScreen(screen.next.name === "photo" ? { ...screen.next, runId: Date.now() } : screen.next);
          }}
        />
      );
      break;
    case "profile":
      content = (
        <ProfileScreen
          state={state}
          track={track}
          avatarUrl={isAuthenticated ? user?.avatarUrl ?? null : null}
          t={t}
          onBack={() => setScreen(state.user || OFFDAY_BYPASS_MANDATORY_LOGIN ? { name: "map" } : { name: "login" })}
          onRecap={() => router.push(`${base}${WRAPPED_PATH}`)}
          onSignOut={
            state.user
              ? () => {
                  void (async () => {
                    if (isAuthenticated) await signOut();
                    update((s) => ({ ...s, user: null }));
                    setScreen(OFFDAY_BYPASS_MANDATORY_LOGIN ? { name: "map" } : { name: "login" });
                  })();
                }
              : undefined
          }
        />
      );
      break;
    case "photo": {
      const spot = getSpot(screen.animalId);
      content = spot ? (
        <PhotoStop
          key={screen.runId}
          spot={spot}
          place={placeOf(state, spot)}
          met={animalsMet(state)}
          lang={lang}
          onLang={setLang}
          onCancel={() => {
            pilotLog("station_leave", { stationId: screen.animalId, step: "photo" });
            setScreen(
              state.user || state.order.length > 0 || OFFDAY_BYPASS_MANDATORY_LOGIN
                ? { name: "map" }
                : { name: "login" }
            );
          }}
          onSubmit={onSubmit}
        />
      ) : null;
      break;
    }
    case "result": {
      const spot = getSpot(screen.animalId);
      const drawing = state.drawings[screen.animalId];
      const place = spot && !isEgg(spot) ? state.order.filter((id) => ANIMALS.some((animal) => animal.id === id)).indexOf(spot.id) : -1;
      const retake = () => {
        pilotLog("retake", { stationId: screen.animalId, step: "result" });
        addRetake(screen.animalId);
        startPhoto(screen.animalId);
      };
      const notice = saveNote ? t({ en: "This phone could not store it. The photo is still on screen.", vi: "Máy không lưu được. Ảnh vẫn ở trên màn hình." }) : null;
      content = spot && drawing?.filterId === "print" ? (
        <PrintResult
          spot={spot}
          state={state}
          walk={walk}
          heading={place >= 0 ? `${t(spot.short)} · ${place + 1}/${ANIMALS.length}` : t(spot.short)}
          lang={lang}
          onContinue={() => afterResult(spot.id)}
          onRetake={retake}
          notice={notice}
        />
      ) : spot && drawing ? (
        <ResultScreen
          animal={spot}
          drawing={drawing}
          count={place >= 0 ? `${place + 1}/${ANIMALS.length}` : t({ en: "Hidden spot", vi: "Điểm ẩn" })}
          place={placeOf(state, spot)}
          lang={lang}
          t={t}
          onContinue={() => afterResult(spot.id)}
          onRetake={retake}
          notice={notice}
        />
      ) : null;
      break;
    }
    case "strip":
      content = (
        <WrapStrip
          state={state}
          added={screen.added}
          walk={walk}
          lang={lang}
          onMap={(to) => setScreen({ name: "map", to })}
          onOpen={() => router.push(`${base}${WRAPPED_PATH}`)}
          onFinals={() => setScreen({ name: "finals" })}
        />
      );
      break;
    case "finals":
      content = <FinalsScreen state={state} walk={walk} lang={lang} onAlbum={() => router.push(`${base}${WRAPPED_PATH}`)} onNext={() => setScreen({ name: "map" })} />;
      break;
    case "login":
      content = (
        <Login
          t={t}
          lang={lang}
          onLang={setLang}
          configured={isSupabaseConfigured}
          error={signInError ?? authError}
          onGoogle={() => void signIn()}
        />
      );
      break;
    case "map":
      content = (
        <PersonalMap
          state={state}
          t={t}
          lang={lang}
          onLang={setLang}
          onOpen={startPhoto}
          heading={screen.to}
          onWrap={showsNewWrap(readPilotGroup()) ? () => setScreen({ name: "strip", added: null }) : undefined}
          admin={admin}
          track={track}
          onProfile={() => setScreen({ name: "profile" })}
          onVisited={(id) => update((s) => ({ ...s, visited: { ...s.visited, [id]: new Date().toISOString() } }))}
          onFinish={() => router.push(`${base}${WRAPPED_PATH}`)}
        />
      );
      break;
  }

  return <div className="od-phone">{content}</div>;
}

function Login({
  t,
  lang,
  onLang,
  configured,
  error,
  onGoogle,
}: {
  t: T;
  lang: Lang;
  onLang: (lang: Lang) => void;
  configured: boolean;
  error: string | null;
  onGoogle: () => void;
}) {
  return (
    <OdScreen label={t({ en: "Sign in", vi: "Đăng nhập" })} className="od-login">
      <OdLang lang={lang} onLang={onLang} />
      <div className="od-login-scatter" aria-hidden>
        {STICKER_SCATTER.map((spot) => (
          <span key={spot.id} style={{ position: "absolute", left: `${spot.x}%`, top: `${spot.y}%`, width: spot.s, height: spot.s }}>
            <OdSticker id={spot.id} size={spot.s} rotate={spot.r} />
          </span>
        ))}
      </div>
      <div className="od-login-copy">
        <OdLogo />
        <p>{t({ en: "Sign in to explore!", vi: "Đăng nhập để khám phá nhé!" })}</p>
        <OdPill yellow onClick={onGoogle} data-testid="od-google">
          {t({ en: "Sign in with Google", vi: "Đăng nhập với Google" })}
        </OdPill>
        {error && configured ? (
          <p className="od-login-error" role="alert">
            {t({ en: "Sign-in did not finish. Try again.", vi: "Đăng nhập chưa xong. Vui lòng thử lại." })}
          </p>
        ) : null}
      </div>
    </OdScreen>
  );
}
