"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getEgg, getSpot } from "@/data/offday/animals";
import { MILESTONES, animalsMet, goalText, isOpen, justOpened, milestoneText } from "@/data/offday/milestones";
import { WRAP_CLUE_TEXT, WRAP_MILESTONES, WRAP_NEXT } from "@/data/offday/wrap-lines";
import { loadInstaxFonts } from "@/lib/offday/instax";
import { nearestUndrawn, walkMinutes } from "@/lib/offday/route";
import { loadShots } from "@/lib/offday/shots-store";
import type { OffdayState } from "@/lib/offday/state";
import { pilotLog } from "@/lib/offday/pilot-track";
import { saveNotes } from "@/lib/offday/wrap-notes";
import { chooseWords, clueSpot, linesFor, nameIn } from "@/lib/offday/wrap-words";
import { OdLogo, OdPill, type Lang } from "./ink";
import { settleFinalists } from "./finals-screen";
import { captionsOf, type Walk } from "./print-result";

const COPY = {
  vi: {
    empty: "chụp tấm đầu tiên\nđể mở hồ sơ",
    strip: "Ảnh đã vào wrap",
    slot: "Chỗ trống",
    suspect: "Bóng của con vật giống bạn",
    walk: (n: number) => `đi bộ khoảng ${n} phút`,
    all: "gặp đủ 12 con rồi",
    album: "Coi album",
    duel: "Vô chung kết",
    again: "Coi chung kết",
    go: "Đi tiếp",
    map: "Xem bản đồ",
    keep: "Ảnh chỉ nằm trên máy này. Nhớ lưu trước khi về nha.",
  },
  en: {
    empty: "take a first photo\nto open your file",
    strip: "Photos in your wrap",
    slot: "Empty",
    suspect: "The shadow of an animal like you",
    walk: (n: number) => `about ${n} min on foot`,
    all: "all 12 met",
    album: "See the album",
    duel: "Meet the finalists",
    again: "See the finalists",
    go: "Keep going",
    map: "See the map",
    keep: "Your photos are only on this phone. Save them before you go.",
  },
} as const;

/** How blurred the shadow is after each stop, in px. It clears up, but never says a name. */
const HAZE = [16, 13, 11, 10, 9, 8, 7];
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The wrap while it is still growing: the new print falls in, the empty places wait. */
export function WrapStrip({
  state,
  added,
  walk,
  lang,
  onMap,
  onOpen,
  onFinals,
}: {
  state: OffdayState;
  /** The stop just photographed. Null when opened from the map. */
  added: string | null;
  walk: Walk;
  lang: Lang;
  /** To the map, on the way to a stop when one is given. */
  onMap: (spotId?: string) => void;
  /** The album, or the wrap at the last stop. */
  onOpen: () => void;
  onFinals: () => void;
}) {
  const copy = COPY[lang];
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const stripRef = useRef<HTMLOListElement>(null);
  const order = useMemo(() => state.order.filter((id) => state.drawings[id] && getSpot(id)), [state]);
  const [notes, setNotes] = useState(() => settleFinalists(state, walk));
  const { words, clue, suspects } = useMemo(() => {
    const { facts, words } = captionsOf(state, notes, walk, lang);
    const [leader] = linesFor({ key: "ketqua", slot: "ketqua" }, facts, notes);
    return {
      words,
      clue: added ? chooseWords(state.order.map(clueSpot), facts, notes, lang)[`m:${added}`] : undefined,
      suspects: notes.finalists.length ? notes.finalists : leader && "animal" in leader ? [leader.animal!] : [],
    };
  }, [state, notes, walk, lang, added]);
  // Kept, so the next stops bring other hints.
  useEffect(() => {
    if (!added || !clue?.id || notes.picks[`m:${added}`] === clue.id) return;
    const next = { ...notes, picks: { ...notes.picks, [`m:${added}`]: clue.id } };
    setNotes(next);
    saveNotes(next);
  }, [added, clue?.id, notes]);
  const next = useMemo(() => nearestUndrawn(order.at(-1) ?? "cong-a", state.drawings), [order, state.drawings]);
  const met = animalsMet(state);
  /** Set when this very photo reached a milestone. */
  const opened = added && !getEgg(added) ? justOpened(met) : null;
  const last = MILESTONES[MILESTONES.length - 1]!.at;
  const slots = met < last ? Math.max(1, 3 - order.length) : 0;

  useEffect(() => {
    if (opened) pilotLog("milestone", { step: "strip", stationId: added ?? undefined, payload: { id: opened, met } });
  }, [opened, added, met]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      loadInstaxFonts(),
      ...order.map(async (id): Promise<[string, string]> => {
        const shots = await loadShots(id);
        const drawing = state.drawings[id]!;
        return [id, shots?.photos[0] ?? drawing.photoDataUrl ?? drawing.dataUrl];
      }),
    ]).then(([, ...loaded]) => {
      if (!active) return;
      setPhotos(Object.fromEntries(loaded));
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [order, state.drawings]);

  // The newest print and the empty place after it are the ones to see.
  useEffect(() => {
    const strip = stripRef.current;
    if (ready && strip) strip.scrollLeft = strip.scrollWidth;
  }, [ready]);

  const said = WRAP_MILESTONES[lang];
  const news = opened ? said[milestoneText(opened)][0]! : null;
  const nth = order.indexOf(added ?? "") + 1;
  const lead = next ? WRAP_NEXT[lang][(notes.seed + nth) % 5]! : null;
  const goal = goalText(met, lang);
  return (
    <section className="od-ink od-strip" data-testid="od-wrap-strip" data-count={order.length} data-opened={opened ?? undefined}>
      <OdLogo />
      <ol className="od-goals" role="img" aria-label={`${met}/${last}. ${goal}`}>
        {Array.from({ length: last }, (_, i) => (
          <li key={i} className={`${i < met ? "is-met" : ""}${MILESTONES.some((one) => one.at === i + 1) ? " is-goal" : ""}`} />
        ))}
      </ol>
      <h1>{!order.length ? copy.empty : (news?.to ?? goal)}</h1>
      {suspects.length && order.length ? (
        <div className="od-strip-clue" data-testid="od-strip-clue">
          <span role="img" aria-label={copy.suspect}>
            {suspects.map((id) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={id} src={`/offday/wrap/thu/${id}-bong.webp`} alt="" style={suspects.length > 1 ? undefined : { filter: `blur(${(HAZE[met - 1] ?? 7) / 2}px)` }} />
            ))}
          </span>
          <p>
            {clue?.text[0] && (!news || opened === "album") ? (
              <>
                <small>{WRAP_CLUE_TEXT[lang].nhan.replace("{n}", String(nth))}</small>
                {clue.text[0]}
              </>
            ) : (
              (news?.nho ?? said[isOpen("finals", met) ? "chungket" : "album"][0]!.ke.replace("{moc}", String(MILESTONES[1]!.at)))
            )}
          </p>
        </div>
      ) : null}
      <div className="od-strip-fall">
      <ol ref={stripRef} aria-label={copy.strip} className={`${ready ? "is-ready" : ""}${order.length + slots > 3 ? " is-long" : ""}`}>
        {order.map((id) => (
          <li key={id} className={id === added ? "is-new" : undefined} data-stop={id}>
            {photos[id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photos[id]} alt={getSpot(id)!.name[lang]} />
            ) : (
              <i />
            )}
            <span>{words[`c:${id}`]?.text[0] ?? ""}</span>
          </li>
        ))}
        {Array.from({ length: slots }, (_, i) => (
          <li key={`slot-${i}`} className="is-empty" aria-label={copy.slot}>
            {i === 0 && next ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/offday/wrap/thu/${next.animal.id}.svg`} alt="" />
            ) : (
              <b aria-hidden>?</b>
            )}
          </li>
        ))}
      </ol>
      </div>
      {next && lead ? (
        <p className="od-strip-next" data-testid="od-strip-next" data-stop={next.animal.id}>
          {capital(lead.replace("{ke}", nameIn(next.animal.id, lang) ?? "").replace("\n", " "))}
          <small>{copy.walk(walkMinutes(next.route.dist))}</small>
        </p>
      ) : (
        <p className="od-strip-next">{capital(copy.all)}</p>
      )}
      <div className="od-strip-bar">
        {isOpen("wrapped", met) ? (
          <OdPill className="is-ink" onClick={onOpen} data-testid="od-strip-open">
            {capital(said.cuoi[0]!.nut)}
          </OdPill>
        ) : (
          <>
            {isOpen("finals", met) ? (
              <OdPill className={opened ? "is-ink" : undefined} onClick={onFinals} data-testid="od-strip-finals">
                {opened ? copy.duel : copy.again}
              </OdPill>
            ) : isOpen("album", met) ? (
              <OdPill className={opened ? "is-ink" : undefined} onClick={onOpen} data-testid="od-strip-open">
                {copy.album}
              </OdPill>
            ) : null}
            <OdPill className={opened ? undefined : "is-ink"} onClick={() => onMap(next?.animal.id)} data-testid="od-strip-go">
              {next ? copy.go : copy.map}
            </OdPill>
          </>
        )}
      </div>
      {order.length > notes.saved ? <p className="od-wrap-note">{copy.keep}</p> : null}
    </section>
  );
}
