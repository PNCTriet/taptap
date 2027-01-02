"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { ANIMALS, FIRST_ANIMAL, MEMORIAL_ANIMAL, getAnimal } from "@/variants/op2/data/offday/animals";
import { WRAPPED_PATH } from "@/variants/op2/lib/offday/map";
import { useVariantBase } from "@/lib/variant-base";
import { pilotLog } from "@/lib/offday/pilot-track";
import { OFFDAY_BYPASS_MANDATORY_LOGIN } from "@/lib/offday/auth-access";
import { syncMedia } from "@/variants/op2/lib/offday/media-sync";
import { emptyState, loadState, resetState, saveState, withDrawing, type OffdayDrawing, type OffdayState } from "@/variants/op2/lib/offday/state";
import { IntroScreen, StoryScreen, markStorySeen } from "./intro";
import { PersonalMap } from "./personal-map";
import { PhotoStudio } from "./photo-studio";
import { ProfileScreen } from "./profile-screen";
import { ResultScreen } from "./result-screen";
import { useAdminMap } from "./use-admin-map";
import { useTrackRecorder } from "./use-track";
import { V2_LOGO, V2Bg, V2Pill, V2Stage, box, vi, type T } from "./v2";

type Screen =
  | { name: "loading" }
  | { name: "intro"; then: Screen }
  | { name: "story"; then: Screen }
  | { name: "profile" }
  | { name: "draw"; animalId: string; runId: number }
  | { name: "result"; animalId: string }
  | { name: "login" }
  | { name: "map" };

/** Local stand-in when Google sign-in is not set up (preview builds), as in Thư's demo. */
const GUEST = { name: "Guest", email: "" };

/**
 * Off Day, WIREFRAME v2 flow (Thư, demo 7), with the 4/12 meeting additions: OFF DAY motion
 * intro → visual story (first visit) → first scan → coach → draw 60 s → showcase →
 * Google sign-in (first time) → map → directions → arrive → scan → draw … → recap.
 * Vietnamese only, like the demo. `?tag=<id>` opens that enclosure; `?reset` clears this device.
 */
export function OffDayApp() {
  const { isAuthenticated, isSupabaseConfigured, signInWithGoogle, signOut, user, authError, hydrated } = useExplorer();
  const t: T = vi;
  const router = useRouter();
  const base = useVariantBase();
  const [state, setState] = useState<OffdayState>(emptyState);
  const [screen, setScreen] = useState<Screen>({ name: "loading" });
  const [signInError, setSignInError] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState(false);

  const startDraw = (animalId: string) => setScreen({ name: "draw", animalId, runId: Date.now() });

  // Load local progress; handle NFC tag links (?tag=huou), ?reset and the OAuth return (?step=map).
  const admin = useAdminMap();
  const recording = Boolean(state.user) && (screen.name === "map" || screen.name === "draw" || screen.name === "result" || screen.name === "profile");
  const { track, reset: resetTrack } = useTrackRecorder(recording);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const resetting = params.has("reset");
    let loaded = resetting ? resetState() : loadState();
    if (OFFDAY_BYPASS_MANDATORY_LOGIN && !loaded.user) {
      loaded = { ...loaded, user: GUEST };
      saveState(loaded);
    }
    if (resetting) {
      markStorySeen(false);
      resetTrack();
    }
    setState(loaded);
    const tag = getAnimal(params.get("tag"));
    let next: Screen;
    if (tag) {
      next = { name: "draw", animalId: tag.id, runId: Date.now() };
    }
    else if (params.get("auth_error")) {
      next = { name: "login" };
      setSignInError("callback_failed");
    } else if (params.get("step") === "profile" && loaded.user) {
      next = { name: "profile" };
    } else if (params.get("step") === "map" || loaded.order.length > 0) {
      next = loaded.user ? { name: "map" } : { name: "login" };
    } else next = { name: "draw", animalId: FIRST_ANIMAL, runId: Date.now() };
    // Open straight into the camera / map flow (skip intro & story animation).
    setScreen(next);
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

  // Real Google sign-in (Supabase OAuth): mirror the account into the local state's user.
  useEffect(() => {
    if (screen.name === "loading" || !hydrated || !isAuthenticated || !user) return;
    const email = user.email ?? "";
    if (state.user && state.user.email === email && email) return;
    update((s) => ({ ...s, user: { name: user.displayName || user.name || email, email } }));
  }, [screen.name, hydrated, isAuthenticated, user, state.user, update]);

  // Signed-in visitors: keep a copy of drawings / photos on the server for the organisers
  // (also sends drawings made before this existed, the next time the app is opened).
  useEffect(() => {
    if (!hydrated || !isAuthenticated || screen.name === "loading") return;
    const timer = window.setTimeout(() => void syncMedia(state), 1500);
    return () => window.clearTimeout(timer);
  }, [hydrated, isAuthenticated, state, screen.name]);

  // The OAuth return lands on the map; the sign-in screen moves on once the account is known.
  useEffect(() => {
    if (screen.name === "login" && state.user) setScreen({ name: "map" });
  }, [screen.name, state.user]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  useEffect(() => {
    if (screen.name === "map") pilotLog("map_open", { step: "map" });
    if (screen.name === "login") pilotLog("login_shown", { step: "login" });
    if (screen.name === "draw") pilotLog("station_enter", { stationId: screen.animalId, src: "unknown", step: "photo" });
  }, [screen]);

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
    if (!state.user && !isAuthenticated) setScreen({ name: "login" });
    else setScreen({ name: "map" });
  };

  const signIn = async () => {
    setSignInError(null);
    if (hydrated && isAuthenticated) {
      setScreen({ name: "map" });
      return;
    }
    if (!isSupabaseConfigured) {
      update((s) => ({ ...s, user: s.user ?? GUEST }));
      setScreen({ name: "map" });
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

  const dark = screen.name === "result" && screen.animalId === MEMORIAL_ANIMAL;

  let content: React.ReactNode = null;
  switch (screen.name) {
    case "loading":
      content = null;
      break;
    case "intro": {
      const then = screen.then;
      content = <IntroScreen onDone={() => setScreen(then)} />;
      break;
    }
    case "story": {
      const then = screen.then;
      content = (
        <StoryScreen
          onDone={() => {
            markStorySeen();
            setScreen(then);
          }}
        />
      );
      break;
    }
    case "profile":
      content = (
        <ProfileScreen
          state={state}
          track={track}
          avatarUrl={isAuthenticated ? user?.avatarUrl ?? null : null}
          t={t}
          onBack={() => setScreen(state.user ? { name: "map" } : { name: "login" })}
          onRecap={() => router.push(`${base}${WRAPPED_PATH}`)}
          onSignOut={
            state.user
              ? () => {
                  void (async () => {
                    if (isAuthenticated) await signOut();
                    update((s) => ({ ...s, user: null }));
                    setScreen({ name: "login" });
                  })();
                }
              : undefined
          }
        />
      );
      break;
    case "draw": {
      const animal = getAnimal(screen.animalId)!;
      content = (
        <PhotoStudio
          key={screen.runId}
          animalId={animal.id}
          animalName={animal.name}
          onCancel={() => {
            pilotLog("station_leave", { stationId: animal.id, step: "photo" });
            if (state.order.length > 0 && (state.user || isAuthenticated)) setScreen({ name: "map" });
            else if (state.order.length > 0) setScreen({ name: "login" });
          }}
          onConfirm={(shot) => {
            onSubmit(animal.id, {
              dataUrl: shot.dataUrl,
              photoDataUrl: shot.dataUrl,
              filterId: shot.mode,
              frame: shot.mode === "pose" || shot.mode === "animal-frame" || shot.mode === "polaroid",
              durationSec: 12,
              autoSubmit: false,
              createdAt: new Date().toISOString(),
            });
          }}
        />
      );
      break;
    }
    case "result": {
      const animal = getAnimal(screen.animalId)!;
      const drawing = state.drawings[screen.animalId];
      content = drawing ? (
        <ResultScreen
          animal={animal}
          drawing={drawing}
          count={`${Math.max(1, state.order.indexOf(animal.id) + 1)}/${ANIMALS.length}`}
          t={t}
          onContinue={afterResult}
          notice={saveNote ? "Không lưu được trên máy này. Bức vẽ vẫn ở trên màn hình." : null}
        />
      ) : null;
      break;
    }
    case "login":
      content = (
        <Login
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
          onDraw={startDraw}
          admin={admin}
          track={track}
          onProfile={() => setScreen({ name: "profile" })}
          onVisited={(id) => update((s) => ({ ...s, visited: { ...s.visited, [id]: new Date().toISOString() } }))}
          onFinish={() => router.push(`${base}${WRAPPED_PATH}`)}
        />
      );
      break;
  }

  return <div className={`od-phone${dark ? " is-dark" : ""}`}>{content}</div>;
}

/** "Đăng nhập" (WIREFRAME v2 › 11 đăng nhập): logo, then Thư's card with the Google button. */
function Login({ configured, error, onGoogle }: { configured: boolean; error: string | null; onGoogle: () => void }) {
  return (
    <V2Stage label="Đăng nhập">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="od-v2-logo" src={V2_LOGO} alt="offday" style={box(94, 236, 213, 96)} />
      <div className="od-v2-card" style={box(45, 360)}>
        <V2Bg name="login_card.svg" />
        <h1 className="od-v2-text" style={{ left: 0, top: 36, width: 311, fontSize: 15, lineHeight: "20px" }}>
          Đăng nhập để vào map
        </h1>
        <V2Pill x={22} y={70} w={267} h={48} onClick={onGoogle} testId="od-google">
          Đăng nhập với Google
        </V2Pill>
      </div>
      {error && configured ? (
        <p className="od-v2-text" role="alert" style={{ left: 45, top: 524, width: 311, fontSize: 13, lineHeight: "18px", color: "#8a1f1f" }}>
          Đăng nhập chưa xong. Vui lòng thử lại.
        </p>
      ) : null}
    </V2Stage>
  );
}
