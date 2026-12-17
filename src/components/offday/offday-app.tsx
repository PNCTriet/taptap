"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { ANIMALS, FIRST_ANIMAL, getSpot, isEgg } from "@/data/offday/animals";
import { WRAPPED_PATH } from "@/lib/offday/map";
import { syncMedia } from "@/lib/offday/media-sync";
import { emptyState, loadState, resetState, saveState, withDrawing, type OffdayDrawing, type OffdayState } from "@/lib/offday/state";
import { PhotoStop } from "./photo-stop";
import { IntroScreen, StoryScreen, markStorySeen, storySeen } from "./intro";
import { PersonalMap } from "./personal-map";
import { ProfileScreen } from "./profile-screen";
import { ResultScreen } from "./result-screen";
import { useAdminMap } from "./use-admin-map";
import { useTrackRecorder } from "./use-track";
import { V2_LOGO, V2Bg, V2Pill, V2Stage, box, type T } from "./v2";

type Screen =
  | { name: "loading" }
  | { name: "intro"; then: Screen }
  | { name: "story"; then: Screen }
  | { name: "profile" }
  | { name: "photo"; animalId: string; runId: number }
  | { name: "result"; animalId: string }
  | { name: "login" }
  | { name: "map" };

/** Local stand-in when Google sign-in is not set up (preview builds), as in Thư's demo. */
const GUEST = { name: "Guest", email: "" };

/**
 * Off Day, WIREFRAME v2 flow (Thư, demo 7), with the 4/12 meeting additions: OFF DAY motion
 * intro → visual story (first visit) → photo → showcase →
 * Google sign-in (first time) → map → directions → arrive → photo … → recap.
 * English by default, with VI. `?tag=<id>` opens that spot; `?reset` clears this device.
 */
export function OffDayApp() {
  const { isAuthenticated, isSupabaseConfigured, signInWithGoogle, signOut, user, authError, hydrated } = useExplorer();
  const [lang, setLang] = useState<"en" | "vi">("en");
  const t: T = (text) => text[lang];
  const router = useRouter();
  const [state, setState] = useState<OffdayState>(emptyState);
  const [screen, setScreen] = useState<Screen>({ name: "loading" });
  const [signInError, setSignInError] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState(false);

  const startPhoto = (animalId: string) => setScreen({ name: "photo", animalId, runId: Date.now() });

  // Load local progress; handle NFC tag links (?tag=huou), ?reset and the OAuth return (?step=map).
  const admin = useAdminMap();
  const recording = Boolean(state.user) && (screen.name === "map" || screen.name === "photo" || screen.name === "result" || screen.name === "profile");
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
    const tag = getSpot(params.get("tag"));
    let next: Screen;
    if (tag) next = { name: "photo", animalId: tag.id, runId: Date.now() };
    else if (params.get("auth_error")) {
      next = { name: "login" };
      setSignInError("callback_failed");
    } else if (params.get("step") === "profile" && loaded.user) {
      next = { name: "profile" };
    } else if (params.get("step") === "map" || loaded.order.length > 0) {
      next = loaded.user ? { name: "map" } : { name: "login" };
    } else next = { name: "photo", animalId: FIRST_ANIMAL, runId: Date.now() };
    // OFF DAY motion intro on every fresh open, then the visual story the first time
    // (not on the Google sign-in return, which lands back in the middle of the flow).
    const returning = params.get("step") === "map" || params.get("step") === "profile" || params.has("auth_error");
    const withStory: Screen = storySeen() || loaded.order.length > 0 ? next : { name: "story", then: next };
    setScreen(returning ? next : { name: "intro", then: withStory });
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
    case "photo": {
      const spot = getSpot(screen.animalId);
      content = spot ? (
        <PhotoStop
          key={screen.runId}
          spot={spot}
          lang={lang}
          onLang={setLang}
          onCancel={() => setScreen(state.user || state.order.length > 0 ? { name: "map" } : { name: "login" })}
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
          t={t}
          onContinue={afterResult}
          notice={saveNote ? t({ en: "This phone could not store it. The photo is still on screen.", vi: "Máy không lưu được. Ảnh vẫn ở trên màn hình." }) : null}
        />
      ) : null;
      break;
    }
    case "login":
      content = (
        <Login
          t={t}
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

function Login({ t, configured, error, onGoogle }: { t: T; configured: boolean; error: string | null; onGoogle: () => void }) {
  return (
    <V2Stage label={t({ en: "Sign in", vi: "Đăng nhập" })}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="od-v2-logo" src={V2_LOGO} alt="offday" style={box(94, 236, 213, 96)} />
      <div className="od-v2-card" style={box(45, 360)}>
        <V2Bg name="login_card.svg" />
        <h1 className="od-v2-text" style={{ left: 0, top: 36, width: 311, fontSize: 15, lineHeight: "20px" }}>
          {t({ en: "Sign in to open the map", vi: "Đăng nhập để vào map" })}
        </h1>
        <V2Pill x={22} y={70} w={267} h={48} onClick={onGoogle} testId="od-google">
          {t({ en: "Sign in with Google", vi: "Đăng nhập với Google" })}
        </V2Pill>
      </div>
      {error && configured ? (
        <p className="od-v2-text" role="alert" style={{ left: 45, top: 524, width: 311, fontSize: 13, lineHeight: "18px", color: "#8a1f1f" }}>
          {t({ en: "Sign-in did not finish. Try again.", vi: "Đăng nhập chưa xong. Vui lòng thử lại." })}
        </p>
      ) : null}
    </V2Stage>
  );
}
