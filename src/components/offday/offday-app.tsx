"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { ANIMALS, FIRST_ANIMAL, MEMORIAL_ANIMAL, getAnimal } from "@/data/offday/animals";
import { WRAPPED_PATH } from "@/lib/offday/map";
import {
  emptyState,
  loadState,
  resetState,
  saveState,
  withDrawing,
  type OffdayDrawing,
  type OffdayState,
} from "@/lib/offday/state";
import {
  DOODLE_SRC,
  RETURN_LINES,
  STORY_PAGES,
  STORY_TOTAL,
  loadStory,
  nextIntro,
  saveStory,
  shouldPlayIntro,
  storyCopy,
  storyOnMap,
  type StoryFlags,
  type StoryId,
} from "@/lib/offday/story";
import type { LocalizedText } from "@/types/domain";
import { Artboard } from "./artboard";
import { LocalePill, Wordmark } from "./chrome";
import { Collection } from "./collection";
import { PersonalMap, type MapBoot } from "./personal-map";
import { ResultScreen } from "./result-screen";
import { StoryScreen } from "./story-screen";

type Screen =
  | { name: "scan" }
  | { name: "story"; id: StoryId }
  | { name: "pick" }
  | { name: "draw"; animalId: string; runId: number }
  | { name: "result"; animalId: string }
  | { name: "login" }
  | { name: "map" }
  | { name: "collection" };

const GUEST = { name: "Guest", email: "" };

export function OffDayApp() {
  const { t, isAuthenticated, isSupabaseConfigured, signInWithGoogle, user, authError, hydrated } = useExplorer();
  const [state, setState] = useState<OffdayState>(emptyState);
  const [flags, setFlags] = useState<StoryFlags>({ intro: false, login: false, m3: false, m6: false, m9: false, finale: false });
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>({ name: "scan" });
  const [signInError, setSignInError] = useState<string | null>(null);
  const [drawId, setDrawId] = useState(FIRST_ANIMAL);
  const [homeId, setHomeId] = useState<string | null>(null);
  const [boot, setBoot] = useState<MapBoot | null>(null);
  const [saveNote, setSaveNote] = useState(false);

  // Load local progress; handle NFC tag links (?tag=huou) and the OAuth return (?step=map).
  useEffect(() => {
    const loaded = loadState();
    const story = loadStory();
    setState(loaded);
    setFlags(story);
    const params = new URLSearchParams(window.location.search);
    const tag = getAnimal(params.get("tag"));
    if (tag) {
      if (shouldPlayIntro(loaded, story)) {
        setDrawId(tag.id);
        setScreen({ name: "story", id: "outage" });
      } else {
        setScreen({ name: "draw", animalId: tag.id, runId: Date.now() });
      }
    } else if (params.get("auth_error")) {
      setScreen({ name: "login" });
      setSignInError("callback_failed");
    } else if (params.get("step") === "map") {
      const beat = storyOnMap(loaded.order.length, story);
      setScreen(beat ? { name: "story", id: beat } : { name: "map" });
    }
    if (params.has("tag") || params.has("step") || params.has("auth_error")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    setReady(true);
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
    if (!ready || !hydrated || !isAuthenticated || !user) return;
    const email = user.email ?? "";
    if (state.user && state.user.email === email && email) return;
    update((s) => ({ ...s, user: { name: user.displayName || user.name || email, email } }));
  }, [ready, hydrated, isAuthenticated, user, state.user, update]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  const startDraw = (animalId: string) => setScreen({ name: "draw", animalId, runId: Date.now() });

  const remember = (partial: Partial<StoryFlags>) => {
    const next = { ...flags, ...partial };
    setFlags(next);
    saveStory(next);
    return next;
  };

  const goMap = (nextFlags: StoryFlags = flags) => {
    const beat = storyOnMap(state.order.length, nextFlags);
    setBoot(null);
    setScreen(beat ? { name: "story", id: beat } : { name: "map" });
  };

  const scanNfc = () => {
    if (shouldPlayIntro(state, flags)) {
      setDrawId(FIRST_ANIMAL);
      setScreen({ name: "story", id: "outage" });
      return;
    }
    if (state.order.length === 0) startDraw(FIRST_ANIMAL);
    else setScreen({ name: "pick" });
  };

  const onSubmit = useCallback(
    (animalId: string, drawing: OffdayDrawing) => {
      update((s) => withDrawing(s, animalId, drawing));
      setHomeId(animalId);
      setScreen({ name: "story", id: "home" });
    },
    [update]
  );

  const afterResult = () => {
    if (!state.user && !isAuthenticated && !flags.login) setScreen({ name: "story", id: "login" });
    else goMap();
  };

  const onStoryNext = (id: StoryId) => {
    const introNext = nextIntro(id);
    if (introNext) {
      setScreen({ name: "story", id: introNext });
      return;
    }
    if (id === "guide") {
      remember({ intro: true });
      startDraw(drawId);
      return;
    }
    if (id === "home" && homeId) {
      setScreen({ name: "result", animalId: homeId });
      return;
    }
    if (id === "login") {
      remember({ login: true });
      setScreen({ name: "login" });
      return;
    }
    if (id === "directions" || id === "arrived") {
      setScreen({ name: "map" });
      return;
    }
    if (id === "m3" || id === "m6" || id === "m9") {
      goMap(remember({ [id]: true }));
      return;
    }
    if (id === "lights") {
      setScreen({ name: "story", id: "thanks" });
      return;
    }
    if (id === "thanks") {
      setScreen({ name: "story", id: "badge" });
      return;
    }
    if (id === "badge") {
      remember({ finale: true });
      router.push(WRAPPED_PATH);
    }
  };

  const resetDemo = () => {
    const ok = window.confirm(t({ en: "Reset the demo? Your drawings on this device will be deleted.", vi: "Reset demo? Các bức vẽ trên máy này sẽ bị xóa." }));
    if (!ok) return;
    setState(resetState());
    const cleared = { intro: false, login: false, m3: false, m6: false, m9: false, finale: false };
    setFlags(cleared);
    saveStory(cleared);
    setScreen({ name: "scan" });
  };

  const dark = screen.name === "result" && screen.animalId === MEMORIAL_ANIMAL;

  useEffect(() => {
    document.body.style.background = dark ? "#000" : "";
    return () => {
      document.body.style.background = "";
    };
  }, [dark]);

  if (!ready) return <div className="od-phone" />;

  const hasDrawings = state.order.length > 0;
  let content: React.ReactNode = null;
  const drawnCount = state.order.length;
  const cagesLeft = Math.max(0, ANIMALS.length - drawnCount);
  switch (screen.name) {
    case "scan":
      content = (
        <Scan t={t} hasDrawings={hasDrawings} onScan={scanNfc} onMap={() => goMap()} onReset={resetDemo} />
      );
      break;
    case "story": {
      const page = STORY_PAGES[screen.id];
      const home = screen.id === "home" ? getAnimal(homeId) : undefined;
      const copy = storyCopy(screen.id, cagesLeft, home?.short);
      const detail = home ? RETURN_LINES[home.id] : undefined;
      content = (
        <StoryScreen
          id={screen.id}
          copy={t(copy)}
          detail={detail ? t(detail) : null}
          button={t(page.button)}
          onNext={() => onStoryNext(screen.id)}
        />
      );
      break;
    }
    case "pick":
      content = <PickEnclosure t={t} state={state} onPick={startDraw} onBack={() => setScreen(hasDrawings ? { name: "map" } : { name: "scan" })} />;
      break;
    case "draw": {
      const animal = getAnimal(screen.animalId)!;
      content = (
        <Artboard
          key={screen.runId}
          animal={animal}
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
          t={t}
          onContinue={afterResult}
          notice={
            saveNote
              ? t({
                  en: "Couldn't save on this device. The drawing stays on screen for now.",
                  vi: "Không lưu được trên máy này. Bức vẽ vẫn ở trên màn hình.",
                })
              : null
          }
        />
      ) : null;
      break;
    }
    case "login":
      content = (
        <Login
          t={t}
          configured={isSupabaseConfigured}
          signedInAs={hydrated && isAuthenticated ? user?.email ?? user?.displayName ?? "" : null}
          error={signInError ?? authError}
          onGoogle={async () => {
            setSignInError(null);
            const res = await signInWithGoogle("/offday?step=map");
            if (!res.ok) setSignInError(res.error ?? "error");
          }}
          onGuest={() => {
            update((s) => ({ ...s, user: s.user ?? GUEST }));
            goMap();
          }}
          onContinue={() => goMap()}
        />
      );
      break;
    case "map":
      content = (
        <PersonalMap
          state={state}
          t={t}
          boot={boot}
          onBootConsumed={() => setBoot(null)}
          onStory={(kind, id) => {
            setBoot({ id, sheet: kind === "arrival" ? "arrival" : "directions" });
            setScreen({ name: "story", id: kind === "arrival" ? "arrived" : "directions" });
          }}
          onScan={scanNfc}
          onCollection={() => setScreen({ name: "collection" })}
          onDraw={startDraw}
          onVisited={(id) => update((s) => ({ ...s, visited: { ...s.visited, [id]: new Date().toISOString() } }))}
          onFinish={() => {
            if (state.order.length >= STORY_TOTAL && !flags.finale) setScreen({ name: "story", id: "lights" });
            else router.push(WRAPPED_PATH);
          }}
        />
      );
      break;
    case "collection":
      content = <Collection state={state} t={t} onBack={() => setScreen({ name: "map" })} />;
      break;
  }

  return <div className={`od-phone${dark ? " is-dark" : ""}`}>{content}</div>;
}

type T = (text: LocalizedText) => string;

function Scan({ t, hasDrawings, onScan, onMap, onReset }: { t: T; hasDrawings: boolean; onScan: () => void; onMap: () => void; onReset: () => void }) {
  return (
    <section className="od-screen">
      <div className="od-topbar">
        <Wordmark />
        <LocalePill />
      </div>
      <div className="od-welcome-hero">
        <h1 className="od-h1">{t({ en: "Tap the tag", vi: "Quét thẻ" })}</h1>
        <p className="od-sub">
          {t({
            en: "Last night the zoo lost power and 12 animals vanished. Only your drawings can bring them back.",
            vi: "Đêm qua sở thú mất điện, 12 con thú biến khỏi chuồng. Chỉ nét vẽ của bạn mới đưa chúng về được.",
          })}
        </p>
      </div>
      <div className="od-welcome-art" aria-hidden>
        {(["huou", "voi", "tegiac"] as const).map((id) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={id} src={DOODLE_SRC[id]} alt="" />
        ))}
      </div>
      <p className="od-caption">
        {hasDrawings
          ? t({ en: "Demo: NFC is simulated · pick the enclosure you are at", vi: "Demo giả lập NFC · chọn chuồng bạn đang đứng" })
          : t({ en: "Demo: NFC is simulated · first scan opens the giraffe", vi: "Demo giả lập NFC · lần đầu mở chuồng hươu cao cổ" })}
      </p>
      <div className="od-spacer" />
      <div style={{ display: "grid", gap: 10 }}>
        <button type="button" className="od-btn accent block" onClick={onScan} data-testid="od-scan">
          {t({ en: "Scan NFC", vi: "Quét NFC" })}
        </button>
        {hasDrawings ? (
          <button type="button" className="od-btn block" onClick={onMap}>
            {t({ en: "My map", vi: "Bản đồ của tôi" })}
          </button>
        ) : null}
        <div style={{ textAlign: "center" }}>
          <button type="button" className="od-link" onClick={onReset}>
            {t({ en: "Reset demo", vi: "Reset demo" })}
          </button>
        </div>
      </div>
    </section>
  );
}

function PickEnclosure({ t, state, onPick, onBack }: { t: T; state: OffdayState; onPick: (id: string) => void; onBack: () => void }) {
  return (
    <section className="od-screen scroll">
      <div className="od-topbar">
        <h1 className="od-h1">{t({ en: "Choose enclosure", vi: "Chọn chuồng" })}</h1>
        <LocalePill />
      </div>
      <p className="od-sub">
        {t({ en: "NFC is simulated here: pick the enclosure whose tag you just tapped.", vi: "Giả lập NFC: chọn chuồng có thẻ bạn vừa chạm." })}
      </p>
      <div className="od-grid2">
        {ANIMALS.map((a) => {
          const done = Boolean(state.drawings[a.id]);
          return (
            <button key={a.id} type="button" className={`od-pick${done ? " done" : ""}`} onClick={() => onPick(a.id)}>
              <span className="od-pick-label">
                {DOODLE_SRC[a.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="od-pick-art" src={DOODLE_SRC[a.id]} alt="" />
                ) : (
                  <span aria-hidden>{a.emoji}</span>
                )}
                {t(a.short)}
              </span>
              <small>{done ? t({ en: "Drawn", vi: "Đã vẽ" }) : t({ en: "Not drawn", vi: "Chưa vẽ" })}</small>
            </button>
          );
        })}
      </div>
      <button type="button" className="od-btn block" style={{ marginTop: 16 }} onClick={onBack}>
        {t({ en: "Back", vi: "Quay lại" })}
      </button>
    </section>
  );
}

function GoogleMark() {
  // Monochrome mark to fit the line-art UI (the coloured logo would break the palette).
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="10" fill="none" stroke="#111" strokeWidth="1.5" />
      <path d="M12 2a10 10 0 0 0 0 20z" fill="#111" />
    </svg>
  );
}

function Login({
  t,
  configured,
  signedInAs,
  error,
  onGoogle,
  onGuest,
  onContinue,
}: {
  t: T;
  configured: boolean;
  signedInAs: string | null;
  error: string | null;
  onGoogle: () => void;
  onGuest: () => void;
  onContinue: () => void;
}) {
  return (
    <section className="od-screen">
      <div className="od-topbar">
        <Wordmark />
        <LocalePill />
      </div>
      <h1 className="od-h1" style={{ marginTop: 18 }}>{t({ en: "Save your drawing", vi: "Lưu bức vẽ" })}</h1>
      <p className="od-sub">
        {t({ en: "Sign in the first time so your drawings stay on your map.", vi: "Lần đầu cần đăng nhập để lưu lên bản đồ." })}
      </p>
      <div className="od-card" style={{ marginTop: 28 }}>
        {signedInAs !== null ? (
          <>
            <p className="od-sub" style={{ marginTop: 0, textAlign: "center" }}>
              {t({ en: "Signed in", vi: "Đã đăng nhập" })}
              {signedInAs ? ` · ${signedInAs}` : ""}
            </p>
            <button type="button" className="od-btn accent block" style={{ marginTop: 12 }} onClick={onContinue}>
              {t({ en: "Continue", vi: "Tiếp tục" })}
            </button>
          </>
        ) : (
          <>
            <p className="od-sub" style={{ marginTop: 0, marginBottom: 14, textAlign: "center", fontSize: 14 }}>
              {configured
                ? t({ en: "Sign in", vi: "Đăng nhập" })
                : t({ en: "Google sign-in isn't set up on this preview", vi: "Bản xem trước này chưa bật đăng nhập Google" })}
            </p>
            <button type="button" className="od-btn od-google" onClick={onGoogle} disabled={!configured}>
              <GoogleMark />
              {t({ en: "Continue with Google", vi: "Đăng nhập với Google" })}
            </button>
            {error ? (
              <p className="od-error" role="alert">
                {t({ en: "Sign-in didn't finish. Please try again.", vi: "Đăng nhập chưa xong. Vui lòng thử lại." })}
              </p>
            ) : null}
          </>
        )}
      </div>
      {signedInAs === null ? (
        <div style={{ textAlign: "center", marginTop: 12 }}>
          <button type="button" className="od-link" onClick={onGuest}>
            {t({ en: "Continue without signing in", vi: "Tiếp tục không đăng nhập" })}
          </button>
          <p className="od-caption" style={{ marginTop: 2 }}>
            {t({ en: "Drawings are kept on this device only.", vi: "Tranh chỉ được lưu trên máy này." })}
          </p>
        </div>
      ) : null}
    </section>
  );
}
