"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useExplorer } from "@/context/explorer-context";
import { ANIMALS, FIRST_ANIMAL, MEMORIAL_ANIMAL, getAnimal } from "@/data/offday/animals";
import {
  emptyState,
  loadState,
  resetState,
  saveState,
  withDrawing,
  type OffdayDrawing,
  type OffdayState,
} from "@/lib/offday/state";
import { WRAPPED_PATH } from "@/lib/offday/map";
import type { LocalizedText } from "@/types/domain";
import { Artboard } from "./artboard";
import { Collection } from "./collection";
import { PersonalMap } from "./personal-map";
import { ResultScreen } from "./result-screen";

type Screen =
  | { name: "welcome" }
  | { name: "pick" }
  | { name: "draw"; animalId: string; runId: number }
  | { name: "result"; animalId: string }
  | { name: "login" }
  | { name: "map" }
  | { name: "collection" };

const GUEST = { name: "Guest", email: "" };

function LocalePill() {
  const { locale, setLocale } = useExplorer();
  useEffect(() => {
    document.documentElement.lang = locale === "vi" ? "vi" : "en";
  }, [locale]);
  return (
    <div className="od-locale" role="group" aria-label={locale === "vi" ? "Ngôn ngữ" : "Language"}>
      {(["en", "vi"] as const).map((code) => (
        <button key={code} type="button" aria-pressed={locale === code} onClick={() => setLocale(code)}>
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

function OffDayMark() {
  return (
    <span className="od-badge">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
      </svg>
      Off Day
    </span>
  );
}

export function OffDayApp() {
  const { t, isAuthenticated, isSupabaseConfigured, signInWithGoogle, user, authError, hydrated } = useExplorer();
  const [state, setState] = useState<OffdayState>(emptyState);
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>({ name: "welcome" });
  const [signInError, setSignInError] = useState<string | null>(null);

  // Load local progress; handle NFC tag links (?tag=capybara) and the OAuth return (?step=map).
  useEffect(() => {
    setState(loadState());
    const params = new URLSearchParams(window.location.search);
    const tag = getAnimal(params.get("tag"));
    if (tag) {
      setScreen({ name: "draw", animalId: tag.id, runId: Date.now() });
    } else if (params.get("auth_error")) {
      setScreen({ name: "login" });
      setSignInError("callback_failed");
    } else if (params.get("step") === "map") {
      setScreen({ name: "map" });
    }
    if (params.has("tag") || params.has("step") || params.has("auth_error")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    setReady(true);
  }, []);

  const update = useCallback((fn: (s: OffdayState) => OffdayState) => {
    setState((prev) => {
      const next = fn(prev);
      saveState(next);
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

  const scanNfc = () => {
    if (state.order.length === 0) startDraw(FIRST_ANIMAL);
    else setScreen({ name: "pick" });
  };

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

  const resetDemo = () => {
    const ok = window.confirm(t({ en: "Reset the demo? Your drawings on this device will be deleted.", vi: "Reset demo? Các bức vẽ trên máy này sẽ bị xóa." }));
    if (!ok) return;
    setState(resetState());
    setScreen({ name: "welcome" });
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
  switch (screen.name) {
    case "welcome":
      content = (
        <Welcome t={t} hasDrawings={hasDrawings} onScan={scanNfc} onMap={() => setScreen({ name: "map" })} onReset={resetDemo} />
      );
      break;
    case "pick":
      content = <PickEnclosure t={t} state={state} onPick={startDraw} onBack={() => setScreen(hasDrawings ? { name: "map" } : { name: "welcome" })} />;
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
      content = drawing ? <ResultScreen animal={animal} drawing={drawing} t={t} onContinue={afterResult} /> : null;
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
            setScreen({ name: "map" });
          }}
          onContinue={() => setScreen({ name: "map" })}
        />
      );
      break;
    case "map":
      content = (
        <PersonalMap
          state={state}
          t={t}
          onScan={scanNfc}
          onCollection={() => setScreen({ name: "collection" })}
          onDraw={startDraw}
          onVisited={(id) => update((s) => ({ ...s, visited: { ...s.visited, [id]: new Date().toISOString() } }))}
          onFinish={() => router.push(WRAPPED_PATH)}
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

function Welcome({ t, hasDrawings, onScan, onMap, onReset }: { t: T; hasDrawings: boolean; onScan: () => void; onMap: () => void; onReset: () => void }) {
  return (
    <section className="od-screen">
      <div className="od-topbar">
        <OffDayMark />
        <LocalePill />
      </div>
      <div className="od-welcome-hero">
        <span className="od-badge">{t({ en: "Saigon Zoo", vi: "Thảo Cầm Viên" })}</span>
        <h1 className="od-h1">Submit Your Drawing</h1>
        <p className="od-sub">
          {t({
            en: "Tap the NFC tag at each enclosure, draw the animal in 60 seconds, and fill your map.",
            vi: "Chạm thẻ NFC ở mỗi chuồng, vẽ con vật trong 60 giây và lấp đầy bản đồ của bạn.",
          })}
        </p>
      </div>
      <div className="od-welcome-art" aria-hidden>
        {(["meerkat", "capybara", "cong"] as const).map((id, i) => (
          <svg key={id} className={`a${i}`} viewBox="0 0 512 512">
            <g fill="none" stroke="#111" strokeWidth={18} strokeLinecap="round" strokeLinejoin="round">
              {getAnimal(id)!.guidePaths.map((d, k) => (
                <path key={k} d={d} />
              ))}
            </g>
          </svg>
        ))}
      </div>
      <p className="od-caption">
        {hasDrawings
          ? t({ en: "Demo: NFC is simulated · pick the enclosure you are at", vi: "Demo giả lập NFC · chọn chuồng bạn đang đứng" })
          : t({ en: "Demo: NFC is simulated · first scan opens Capybara", vi: "Demo giả lập NFC · lần đầu mở chuồng Capybara" })}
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
              <span><span aria-hidden style={{ marginRight: 6 }}>{a.emoji}</span>{t(a.short)}</span>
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
        <OffDayMark />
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
