"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { ANIMALS, getSpot, isEgg, type OffdaySpot } from "@/data/offday/animals";
import { STICKER_SCATTER } from "@/data/offday/stickers";
import { OFFDAY_BYPASS_MANDATORY_LOGIN } from "@/lib/offday/auth-access";
import { WRAPPED_PATH } from "@/lib/offday/map";
import { syncMedia } from "@/lib/offday/media-sync";
import { pilotLog } from "@/lib/offday/pilot-track";
import { clearShots } from "@/lib/offday/shots-store";
import { emptyState, loadState, resetState, saveState, withDrawing, type OffdayDrawing, type OffdayState } from "@/lib/offday/state";
import { OdLang, OdLogo, OdPill, OdScreen, OdSticker, type Lang, type T } from "./ink";
import { PhotoStop } from "./photo-stop";
import { PersonalMap } from "./personal-map";
import { ProfileScreen } from "./profile-screen";
import { ResultScreen } from "./result-screen";
import { useAdminMap } from "./use-admin-map";
import { useTrackRecorder } from "./use-track";

type Screen =
  | { name: "loading" }
  | { name: "profile" }
  | { name: "photo"; animalId: string; runId: number }
  | { name: "result"; animalId: string }
  | { name: "login" }
  | { name: "map" };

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
  const [lang, setLang] = useState<Lang>("en");
  const t: T = (text) => text[lang];
  const router = useRouter();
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
  const recording = Boolean(state.user) && (screen.name === "map" || screen.name === "photo" || screen.name === "result" || screen.name === "profile");
  const { track, reset: resetTrack } = useTrackRecorder(recording);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const resetting = params.has("reset");
    let loaded = resetting ? resetState() : loadState();
    if (resetting) {
      resetTrack();
      void clearShots();
    }
    const tag = getSpot(params.get("tag"));

    if (params.get("auth_error")) {
      loaded = ensureGuestLocalState(loaded);
      setState(loaded);
      setScreen(OFFDAY_BYPASS_MANDATORY_LOGIN ? { name: "map" } : { name: "login" });
      setSignInError("callback_failed");
    } else if (params.get("step") === "profile" && (loaded.user || OFFDAY_BYPASS_MANDATORY_LOGIN)) {
      loaded = ensureGuestLocalState(loaded);
      setState(loaded);
      setScreen({ name: "profile" });
    } else if (tag) {
      if (loaded.user || OFFDAY_BYPASS_MANDATORY_LOGIN) {
        loaded = ensureGuestLocalState(loaded);
        setState(loaded);
        setScreen({ name: "photo", animalId: tag.id, runId: Date.now() });
      } else {
        setState(loaded);
        setPendingTag(tag.id);
        setScreen({ name: "login" });
      }
    } else if (loaded.user || OFFDAY_BYPASS_MANDATORY_LOGIN) {
      loaded = ensureGuestLocalState(loaded);
      setState(loaded);
      setScreen({ name: "map" });
    } else {
      setState(loaded);
      setScreen({ name: "login" });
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
    (animalId: string, drawing: OffdayDrawing) => {
      update((s) => withDrawing(s, animalId, drawing));
      pilotLog("station_complete", {
        stationId: animalId,
        step: "result",
        payload: { durationSec: drawing.durationSec, filterId: drawing.filterId ?? "" },
      });
      setScreen({ name: "result", animalId });
    },
    [update]
  );

  const afterResult = () => {
    if (OFFDAY_BYPASS_MANDATORY_LOGIN) {
      if (!state.user && !isAuthenticated) {
        update((s) => ({ ...s, user: s.user ?? GUEST }));
      }
      setScreen({ name: "map" });
      return;
    }
    if (!state.user && !isAuthenticated) setScreen({ name: "login" });
    else setScreen({ name: "map" });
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
    const res = await signInWithGoogle("/?step=map");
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
    case "profile":
      content = (
        <ProfileScreen
          state={state}
          track={track}
          avatarUrl={isAuthenticated ? user?.avatarUrl ?? null : null}
          t={t}
          onBack={() => setScreen(state.user || OFFDAY_BYPASS_MANDATORY_LOGIN ? { name: "map" } : { name: "login" })}
          onRecap={() => router.push(WRAPPED_PATH)}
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
      content = spot && drawing ? (
        <ResultScreen
          animal={spot}
          drawing={drawing}
          count={place >= 0 ? `${place + 1}/${ANIMALS.length}` : t({ en: "Hidden spot", vi: "Điểm ẩn" })}
          place={placeOf(state, spot)}
          lang={lang}
          t={t}
          onContinue={afterResult}
          onRetake={() => {
            pilotLog("retake", { stationId: spot.id, step: "result" });
            startPhoto(spot.id);
          }}
          notice={saveNote ? t({ en: "This phone could not store it. The photo is still on screen.", vi: "Máy không lưu được. Ảnh vẫn ở trên màn hình." }) : null}
        />
      ) : null;
      break;
    }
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
          admin={admin}
          track={track}
          onProfile={() => setScreen({ name: "profile" })}
          onVisited={(id) => update((s) => ({ ...s, visited: { ...s.visited, [id]: new Date().toISOString() } }))}
          onFinish={() => router.push(WRAPPED_PATH)}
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
