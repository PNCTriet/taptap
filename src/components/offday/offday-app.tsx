"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { ANIMALS, FIRST_ANIMAL, getAnimal } from "@/data/offday/animals";
import { WRAPPED_PATH } from "@/lib/offday/map";
import { syncMedia } from "@/lib/offday/media-sync";
import { emptyState, loadState, resetState, saveState, withDrawing, type OffdayDrawing, type OffdayState } from "@/lib/offday/state";
import { IntroScreen, StoryScreen, markStorySeen } from "./intro";
import { PersonalMap } from "./personal-map";
import { PhotoStudio } from "./photo-studio";
import { ProfileScreen } from "./profile-screen";
import { ResultScreen } from "./result-screen";
import { useAdminMap } from "./use-admin-map";
import { useTrackRecorder } from "./use-track";
import { Art, HandButton, NhiStage, at } from "./nhi-ui";
import { V2_LOGO, vi, type T } from "./v2";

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
    const loaded = resetting ? resetState() : loadState();
    if (resetting) {
      markStorySeen(false);
      resetTrack();
    }
    setState(loaded);
    const tag = getAnimal(params.get("tag"));
    let next: Screen;
    if (tag) next = { name: "draw", animalId: tag.id, runId: Date.now() };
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

  const onSubmit = useCallback(
    (animalId: string, drawing: OffdayDrawing) => {
      update((s) => withDrawing(s, animalId, drawing));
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
    const res = await signInWithGoogle("/?step=map");
    if (!res.ok) setSignInError(res.error ?? "error");
  };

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
          onRecap={() => router.push(WRAPPED_PATH)}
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
            setScreen(state.user || isAuthenticated ? { name: "map" } : { name: "login" });
          }}
          onConfirm={(shot) => {
            onSubmit(animal.id, {
              dataUrl: shot.dataUrl,
              photoDataUrl: shot.dataUrl,
              filterId: shot.mode,
              frame: shot.mode === "animal-frame" || shot.mode === "polaroid",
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
          done={state.order.length}
          total={ANIMALS.length}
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
          onFinish={() => router.push(WRAPPED_PATH)}
        />
      );
      break;
  }

  return <div className="od-phone">{content}</div>;
}

/** Sign-in, artboard 8 of Nhi's 2112.ai: the logo and the button among her animals. */
function Login({ configured, error, onGoogle }: { configured: boolean; error: string | null; onGoogle: () => void }) {
  return (
    <NhiStage label="Đăng nhập" logo={false} bottom={940}>
      <Art name="login-animals" style={at(0, 0, 440, 956)} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="od-n-art" src={V2_LOGO} alt="offđây" style={at(95, 198, 250, 113)} draggable={false} />
      <HandButton art="btn-login" x={42} y={421.6} w={354.4} h={66.4} className="is-login" onClick={onGoogle} testId="od-google">
        Đăng nhập với Google
      </HandButton>
      <h1 className="od-n-text" style={{ ...at(20, 500, 400), fontSize: 18 }}>
        Đăng nhập để khám phá thêm!
      </h1>
      {error && configured ? (
        <p className="od-n-text" role="alert" style={{ ...at(45, 536, 350), fontSize: 18, color: "#8a1f1f" }}>
          Đăng nhập chưa xong, bạn thử lại nhé.
        </p>
      ) : null}
    </NhiStage>
  );
}
