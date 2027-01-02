"use client";

import { ANIMALS } from "@/variants/op2/data/offday/animals";
import { DOODLE_SRC } from "@/variants/op2/data/offday/doodles";
import { isBlankDrawing } from "@/variants/op2/lib/offday/drawing";
import type { OffdayState } from "@/variants/op2/lib/offday/state";
import { trackStats, type OffdayTrack } from "@/variants/op2/lib/offday/track";
import { hms, kmLabel } from "@/variants/op2/features/offday/wrapped/paint";
import { V2Bg, V2Logo, V2Pill, V2Stage, box, type T } from "./v2";

/**
 * "Profile" (WIREFRAME v2 › 12 profile; Thư's frame is still a copy of the showcase, so this
 * keeps to the v2 kit: logo, 24px title, stats box, the library's thumbnails, a dark pill).
 */
export function ProfileScreen({
  state,
  track,
  avatarUrl,
  t,
  onBack,
  onRecap,
  onSignOut,
}: {
  state: OffdayState;
  track: OffdayTrack | null;
  avatarUrl?: string | null;
  t: T;
  onBack: () => void;
  onRecap: () => void;
  onSignOut?: () => void;
}) {
  const name = state.user && state.user.name !== "Guest" ? state.user.name : "Khách";
  const email = state.user?.email ?? "";
  const drawn = ANIMALS.filter((a) => state.drawings[a.id] && !isBlankDrawing(state.drawings[a.id]!.dataUrl)).length;
  const stats = trackStats(track);
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  return (
    <V2Stage label="Hồ sơ">
      <V2Logo />
      <h1 className="od-v2-text" style={{ left: 21, top: 118, width: 361, fontSize: 24, lineHeight: "30px" }}>
        Hồ sơ
      </h1>
      <div className="od-v2-abs od-v2-avatar" aria-hidden>
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" referrerPolicy="no-referrer" />
        ) : (
          initial
        )}
      </div>
      <p className="od-v2-text" data-testid="od-profile-name" style={{ left: 21, top: 252, width: 361, fontSize: 18, lineHeight: "24px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {name}
      </p>
      {email ? (
        <p className="od-v2-text" style={{ left: 21, top: 277, width: 361, fontSize: 13, lineHeight: "18px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {email}
        </p>
      ) : null}
      <div className="od-v2-abs od-v2-stats" style={{ top: 304 }}>
        <V2Bg name="stats.svg" />
        {[
          ["Đã vẽ", `${drawn}/${ANIMALS.length}`],
          ["Đã đi", kmLabel(stats.distanceMeters)],
          ["Thời gian", hms(stats.elapsedSec)],
        ].map(([label, value], i) => (
          <div key={label} style={{ left: [2, 129, 258][i] }}>
            <small>{label}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <ul className="od-v2-abs od-v2-pgrid" aria-label="Bộ sưu tập">
        {ANIMALS.map((animal) => {
          const stored = state.drawings[animal.id];
          const done = Boolean(stored && (stored.photoDataUrl || !isBlankDrawing(stored.dataUrl)));
          const src = stored?.photoDataUrl ?? (done ? stored!.dataUrl : DOODLE_SRC[animal.id]);
          return (
            <li key={animal.id} className={done ? "drawn" : "undrawn"}>
              <span className="th">
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt="" />
                ) : (
                  <span aria-hidden>{animal.emoji}</span>
                )}
              </span>
              <b>{t(animal.short)}</b>
            </li>
          );
        })}
      </ul>
      <V2Pill x={91} y={700} onClick={onBack} testId="od-profile-back">
        Về bản đồ
      </V2Pill>
      <button type="button" className="od-v2-link" style={box(56, 778, 140, 40)} onClick={onRecap} disabled={drawn === 0}>
        Xem hành trình
      </button>
      {onSignOut ? (
        <button type="button" className="od-v2-link" style={box(206, 778, 140, 40)} onClick={onSignOut}>
          Đăng xuất
        </button>
      ) : null}
    </V2Stage>
  );
}
