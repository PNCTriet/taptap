"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { ANIMALS, FIRST_ANIMAL, MEMORIAL_ANIMAL, getAnimal } from "@/data/offday/animals";
import { WRAPPED_PATH } from "@/lib/offday/map";
import { emptyState, loadState, resetState, saveState, withDrawing, type OffdayDrawing, type OffdayState } from "@/lib/offday/state";
import { Artboard } from "./artboard";
import { PersonalMap } from "./personal-map";
import { ResultScreen } from "./result-screen";
import { V2_LOGO, V2Bg, V2Pill, V2Stage, box, vi, type T } from "./v2";

type Screen =
  | { name: "loading" }
  | { name: "draw"; animalId: string; runId: number }
  | { name: "result"; animalId: string }
  | { name: "login" }
  | { name: "map" };

/** Local stand-in when Google sign-in is not set up (preview builds), as in Thư's demo. */
const GUEST = { name: "Guest", email: "" };

/**
 * Off Day, WIREFRAME v2 flow (Thư, demo 7): first scan → coach → draw 60 s → showcase →
 * Google sign-in (first time) → map → directions → arrive → scan → draw … → recap.
 * Vietnamese only, like the demo. `?tag=<id>` opens that enclosure; `?reset` clears this device.
 */
export function OffDayApp() {
  const { isAuthenticated, isSupabaseConfigured, signInWithGoogle, user, authError, hydrated } = useExplorer();
  const t: T = vi;
  const router = useRouter();
  const [state, setState] = useState<OffdayState>(emptyState);
  const [screen, setScreen] = useState<Screen>({ name: "loading" });
  const [signInError, setSignInError] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState(false);

  const startDraw = (animalId: string) => setScreen({ name: "draw", animalId, runId: Date.now() });

  // Load local progress; handle NFC tag links (?tag=huou), ?reset and the OAuth return (?step=map).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const loaded = params.has("reset") ? resetState() : loadState();
    setState(loaded);
    const tag = getAnimal(params.get("tag"));
    if (tag) setScreen({ name: "draw", animalId: tag.id, runId: Date.now() });
    else if (params.get("auth_error")) {
      setScreen({ name: "login" });
      setSignInError("callback_failed");
    } else if (params.get("step") === "map" || loaded.order.length > 0) {
      setScreen(loaded.user ? { name: "map" } : { name: "login" });
    } else setScreen({ name: "draw", animalId: FIRST_ANIMAL, runId: Date.now() });
    if (params.has("tag") || params.has("step") || params.has("auth_error") || params.has("reset")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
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
    const res = await signInWithGoogle("/offday?step=map");
    if (!res.ok) setSignInError(res.error ?? "error");
  };

  const dark = screen.name === "result" && screen.animalId === MEMORIAL_ANIMAL;
  const drawnCount = state.order.filter((x) => state.drawings[x]).length;
  /** v2 counter: this drawing's place among the 12 ("1/12"). */
  const countFor = (id: string) =>
    `${Math.min(ANIMALS.length, Math.max(1, drawnCount + (state.drawings[id] ? 0 : 1)))}/${ANIMALS.length}`;

  let content: React.ReactNode = null;
  switch (screen.name) {
    case "loading":
      content = null;
      break;
    case "draw": {
      const animal = getAnimal(screen.animalId)!;
      content = (
        <Artboard
          key={screen.runId}
          animal={animal}
          count={countFor(animal.id)}
          t={t}
          showOnboarding={!state.onboarded}
          onOnboarded={() => update((s) => ({ ...s, onboarded: true }))}
          onSubmit={onSubmit}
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
          onVisited={(id) => update((s) => ({ ...s, visited: { ...s.visited, [id]: new Date().toISOString() } }))}
          onFinish={() => router.push(WRAPPED_PATH)}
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
