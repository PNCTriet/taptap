"use client";

import { useEffect, useRef, useState } from "react";
import { maskSrc, outlineSrc, stickerSrc } from "@/data/offday/stickers";
import { loadAnimalArt, type AnimalArt } from "@/lib/offday/animal-art";
import { nightScene } from "@/lib/offday/special";
import { drawCover, loadHandFont, loadPicture, makeCanvas, type Picture } from "@/lib/offday/canvas-kit";
import { compressPhotoBlob } from "@/lib/offday/drawing";
import { FILMS, RARE_FILM, develop, filmOf, loadFilmChoice, saveFilmChoice, stampDate, type FilmChoice } from "@/lib/offday/film";
import { PHOTO_MODES, renderFilterShot, type PhotoMode } from "@/lib/offday/filters";
import {
  BOOTH_SHOTS,
  TEMPLATE_H,
  TEMPLATE_W,
  isTemplate,
  loadTemplateArt,
  paintTemplate,
  templateFor,
  type TemplateArt,
} from "@/lib/offday/templates";
import { loadInstaxFonts } from "@/lib/offday/instax";
import type { LocalizedText } from "@/types/domain";
import { readPilotGroup, showsNewWrap } from "@/lib/offday/pilot-group";
import { pilotLog } from "@/lib/offday/pilot-track";
import { isOpen, milestoneAt } from "@/data/offday/milestones";
import { OdLang, OdLogo, type Lang } from "./ink";

export interface PhotoShot {
  mode: PhotoMode;
  dataUrl: string;
  /** Plain photos behind the picture (four for a photobooth strip). */
  photos: string[];
  /** The second before the shutter, oldest first. Empty for a library photo. */
  burst: string[];
  /** Front camera. False for the back camera and for a library photo. */
  selfie: boolean;
  /** Seconds the camera was open. */
  secs: number;
  /** The film look, for an instant print. */
  film: string | null;
}

interface PhotoStudioProps {
  animalId: string;
  animalName: LocalizedText;
  /** Printed on the templates. */
  shortName: LocalizedText;
  /** 1-based position among the enclosures, null for a hidden spot. */
  place: number | null;
  /** Animals photographed so far; the rare film opens at the finals. */
  met: number;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onCancel: () => void;
  onConfirm: (shot: PhotoShot) => void | Promise<void>;
}

const COPY = {
  en: {
    print: "Instant",
    frame: "Frame",
    mask: "Cutout",
    scatter: "Stickers",
    library: "Library",
    camOff: "Camera is off. Pick a photo from your library.",
    camWait: "Starting camera…",
    flip: "Flip camera",
    shutter: "Take photo",
    close: "Close",
    dialog: "Take a photo",
    zoom: "1x",
    booth: "Photobooth",
    ticket: "Ticket",
    cover: "Cover",
    hidden: "Special",
    making: "Putting it together…",
    films: "Film",
    plain: "no film",
    locked: (n: number) => `Rare film. Opens at stop ${n}`,
    stamp: "Print the date on the photo",
  },
  vi: {
    print: "Lấy liền",
    frame: "Khung",
    mask: "Bóng thú",
    scatter: "Sticker",
    library: "Thư viện",
    camOff: "Chưa mở được camera. Chọn ảnh trong thư viện.",
    camWait: "Đang bật camera…",
    flip: "Đổi camera",
    shutter: "Chụp ảnh",
    close: "Đóng",
    dialog: "Chụp ảnh",
    zoom: "1x",
    booth: "Photobooth",
    ticket: "Vé",
    cover: "Bìa báo",
    hidden: "Đặc biệt",
    making: "Đang ghép ảnh…",
    films: "Film",
    plain: "không film",
    locked: (n: number) => `Film hiếm, tới điểm ${n} mới mở`,
    stamp: "In ngày chụp lên ảnh",
  },
} as const;

/** One frame every 130 ms, the last 8 kept: about the second before the shutter. */
const BURST_EVERY_MS = 130;
const BURST_KEEP = 8;
const LIVE_W = 540;
const LIVE_H = 720;
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Centre 3:4 crop of the camera, mirrored for the front camera. */
function grab(v: HTMLVideoElement, ctx: CanvasRenderingContext2D, w: number, h: number, mirror: boolean) {
  ctx.save();
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  drawCover(ctx, { el: v, w: v.videoWidth, h: v.videoHeight }, 0, 0, w, h, 0.5);
  ctx.restore();
}

/** The copy kept with the visit. The full photo is in the phone's photo store, which has more room. */
async function smaller(photo: string): Promise<string> {
  const pic = await loadPicture(photo);
  const made = pic && makeCanvas(720, 960);
  if (!pic || !made) return photo;
  drawCover(made.ctx, pic, 0, 0, 720, 960, 0.5);
  return made.canvas.toDataURL("image/jpeg", 0.82);
}

const FRAME_IDS = ["huou", "voi", "ngua", "soc", "gaumeo"];
const SCATTER = [
  { id: "huou", left: "2%", top: "4%", size: 64, rot: -16 },
  { id: "voi", left: "72%", top: "2%", size: 70, rot: 12 },
  { id: "soc", left: "4%", top: "78%", size: 62, rot: 10 },
  { id: "casau", left: "68%", top: "80%", size: 74, rot: -8 },
  { id: "meerkat", left: "78%", top: "40%", size: 52, rot: 8 },
  { id: "hama", left: "0%", top: "42%", size: 56, rot: -10 },
];

export function PhotoStudio({ animalId, animalName, shortName, place, met, lang, onLang, onCancel, onConfirm }: PhotoStudioProps) {
  const copy = COPY[lang];
  const template = templateFor(animalId);
  const [withTemplate] = useState(() => showsNewWrap(readPilotGroup()));
  const [mode, setMode] = useState<PhotoMode>(withTemplate ? "print" : "frame");
  const [count, setCount] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);
  const [art, setArt] = useState<TemplateArt | null>(null);
  const [openedAt] = useState(() => new Date());
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [camError, setCamError] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const name = lang === "vi" ? animalName.vi : animalName.en;
  const short = lang === "vi" ? shortName.vi : shortName.en;
  const mask = maskSrc(animalId);
  const outline = outlineSrc(animalId);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const boothRef = useRef<Picture[]>([]);
  const burstRef = useRef<HTMLCanvasElement[]>([]);
  const aliveRef = useRef(true);
  const onTemplate = isTemplate(mode);
  const filmRef = useRef<HTMLCanvasElement>(null);
  const filmsRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<number | null>(null);
  const nightRef = useRef(new Map<string, HTMLCanvasElement>());
  const nightArtRef = useRef<(AnimalArt | null)[]>([]);
  const rareOpen = isOpen("finals", met);
  const [choice, setChoice] = useState<FilmChoice>(() => {
    const kept = loadFilmChoice();
    return kept.film === RARE_FILM.id && !rareOpen ? { ...kept, film: FILMS[0]!.id } : kept;
  });
  const [told, setTold] = useState<{ text: string; n: number } | null>(null);
  const film = mode === "print" ? filmOf(choice.film) : null;
  const stamped = mode === "print" && choice.stamp;

  const tell = (text: string) => setTold((last) => ({ text, n: (last?.n ?? 0) + 1 }));
  const choose = (next: FilmChoice) => {
    setChoice(next);
    saveFilmChoice(next);
  };
  const pickFilm = (id: string | null) => {
    if (busy) return;
    if (id === RARE_FILM.id && !rareOpen) return tell(copy.locked(milestoneAt("finals")));
    choose({ ...choice, film: id });
    tell(filmOf(id)?.name[lang] ?? copy.plain);
    pilotLog("filter_chosen", { stationId: animalId, step: "camera", payload: { filterId: "print", film: id ?? "none" } });
  };
  // Keeps the chosen film in sight in its row.
  useEffect(() => {
    filmsRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [choice.film, mode]);
  /** Swiping the picture goes through the films, like the filters people know. */
  const nextFilm = (step: number) => {
    const all = [...FILMS.map((one) => one.id), ...(rareOpen ? [RARE_FILM.id] : []), null];
    pickFilm(all[(all.indexOf(choice.film) + step + all.length) % all.length]!);
  };
  /** The rare film draws the zoo at night around the visitor. Kept for each size: the viewfinder asks 25 times a second. */
  const layNight = (ctx: CanvasRenderingContext2D) => {
    const { width: w, height: h } = ctx.canvas;
    const kept = nightRef.current;
    if (!kept.has(`${w}x${h}`)) {
      const made = nightScene(w, h, nightArtRef.current[0] ?? null, nightArtRef.current.slice(1));
      if (!made) return;
      kept.set(`${w}x${h}`, made);
    }
    ctx.drawImage(kept.get(`${w}x${h}`)!, 0, 0);
  };
  const finishFilm = (ctx: CanvasRenderingContext2D, at = new Date()) => {
    if (film) develop(ctx, film);
    if (film === RARE_FILM) layNight(ctx);
    if (stamped) stampDate(ctx, at, film);
  };
  const finishRef = useRef(finishFilm);
  useEffect(() => {
    finishRef.current = finishFilm;
  });

  useEffect(() => {
    if (withTemplate) void loadInstaxFonts();
  }, [withTemplate]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([loadTemplateArt(loadAnimalArt(animalId)), loadHandFont()]).then(([loaded]) => {
      if (active) setArt(loaded);
    });
    return () => {
      active = false;
    };
  }, [animalId]);

  // The stop's own animal on the hill, and two that are awake at night behind it.
  useEffect(() => {
    if (!withTemplate || !rareOpen) return;
    let active = true;
    const friends = ["capybara", "meerkat", "soc"].filter((id) => id !== animalId).slice(0, 2);
    void Promise.all([animalId, ...friends].map(loadAnimalArt)).then((loaded) => {
      if (!active) return;
      nightArtRef.current = loaded;
      nightRef.current.clear();
    });
    return () => {
      active = false;
    };
  }, [withTemplate, rareOpen, animalId]);

  // The last second of the camera, for the moving wrap. Stays on the phone.
  useEffect(() => {
    if (!camReady) return;
    burstRef.current = [];
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!v?.videoWidth) return;
      const kept = burstRef.current;
      const spare = kept.length >= BURST_KEEP ? kept.shift()! : makeCanvas(360, 480)?.canvas;
      const ctx = spare?.getContext("2d");
      if (!spare || !ctx) return;
      grab(v, ctx, spare.width, spare.height, facing === "user");
      kept.push(spare);
    }, BURST_EVERY_MS);
    return () => window.clearInterval(id);
  }, [camReady, facing]);

  // Live view through the film: the same code that develops the saved photo.
  useEffect(() => {
    const canvas = filmRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx || !camReady || !(film || stamped)) return;
    let raf = 0;
    let last = 0;
    let cost = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const v = videoRef.current;
      if (!v?.videoWidth || now - last < 1000 / 25) return;
      last = now;
      const began = performance.now();
      grab(v, ctx, canvas.width, canvas.height, facing === "user");
      finishRef.current(ctx, openedAt);
      // A slow phone gets a smaller picture instead of a stuttering one.
      cost = cost * 0.9 + (performance.now() - began) * 0.1;
      if (cost > 30 && canvas.width > 300) {
        canvas.width = 300;
        canvas.height = 400;
        cost = 0;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [camReady, facing, film, stamped, openedAt]);

  // Live view of a template: the same painter that makes the saved picture.
  useEffect(() => {
    if (!isTemplate(mode) || !art) return;
    const ctx = liveRef.current?.getContext("2d");
    const frame = makeCanvas(LIVE_W, LIVE_H);
    if (!ctx || !frame) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = videoRef.current;
      let now: Picture | null = null;
      if (v?.videoWidth) {
        grab(v, frame.ctx, LIVE_W, LIVE_H, facing === "user");
        now = { el: frame.canvas, w: LIVE_W, h: LIVE_H };
      }
      const photos = mode === "booth" ? [...boothRef.current, ...(boothRef.current.length < BOOTH_SHOTS ? [now] : [])] : [now];
      ctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
      paintTemplate(ctx, mode, art, { name: short, at: openedAt, place, locale: lang }, photos);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [mode, art, facing, short, place, lang, openedAt]);

  useEffect(() => {
    let active = true;
    setCamError(false);
    setCamReady(false);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCamError(true);
      pilotLog("camera_fail", { stationId: animalId, step: "camera", payload: { message: "unsupported" } });
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: facing } }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setCamReady(true);
        pilotLog("camera_ok", { stationId: animalId, step: "camera" });
      })
      .catch(() => {
        if (active) {
          setCamError(true);
          pilotLog("camera_fail", { stationId: animalId, step: "camera", payload: { message: "getUserMedia" } });
        }
      });
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing, animalId]);

  /** Builds the saved picture. The plain photos and the burst go along for the wrap. */
  const finish = async (photos: string[], burst: string[], selfie: boolean) => {
    const secs = (Date.now() - openedAt.getTime()) / 1000;
    let dataUrl = photos[0]!;
    if (isTemplate(mode)) {
      const made = makeCanvas(TEMPLATE_W, TEMPLATE_H);
      const loaded = await Promise.all(photos.map(loadPicture));
      if (made && art) {
        paintTemplate(made.ctx, mode, art, { name: short, at: new Date(), place, locale: lang }, loaded);
        dataUrl = made.canvas.toDataURL("image/jpeg", 0.86);
      }
    } else if (mode === "print") dataUrl = await smaller(photos[0]!);
    else dataUrl = await renderFilterShot(photos[0]!, animalId, mode);
    if (aliveRef.current) await onConfirm({ mode, dataUrl, photos, burst, selfie, secs, film: film?.id ?? null });
  };

  const snapOne = (width: number): string | null => {
    const v = videoRef.current;
    const made = v?.videoWidth ? makeCanvas(width, (width * 4) / 3) : null;
    if (!v || !made) return null;
    grab(v, made.ctx, made.canvas.width, made.canvas.height, facing === "user");
    finishFilm(made.ctx);
    setFlash((n) => n + 1);
    return made.canvas.toDataURL("image/jpeg", 0.88);
  };

  const snapPhoto = async () => {
    if (busy || !camReady) return;
    setBusy(true);
    try {
      const shots: string[] = [];
      if (mode === "booth") {
        boothRef.current = [];
        for (let i = 0; i < BOOTH_SHOTS; i++) {
          for (let left = i === 0 ? 3 : 2; left > 0; left--) {
            setCount(left);
            await wait(700);
            if (!aliveRef.current) return;
          }
          setCount(null);
          const shot = snapOne(720);
          if (!shot) return;
          shots.push(shot);
          const pic = await loadPicture(shot);
          if (pic) boothRef.current = [...boothRef.current, pic];
          await wait(350);
        }
      } else {
        const shot = snapOne(1080);
        if (shot) shots.push(shot);
      }
      if (!shots.length) return;
      const burst = mode === "booth" ? [] : burstRef.current.map((c) => {
              const ctx = c.getContext("2d");
              if (ctx) finishFilm(ctx);
              return c.toDataURL("image/jpeg", 0.72);
            });
      await finish(shots, burst, facing === "user");
    } finally {
      if (aliveRef.current) {
        boothRef.current = [];
        setCount(null);
        setBusy(false);
      }
    }
  };

  const throughFilm = async (photo: string): Promise<string> => {
    if (!film && !stamped) return photo;
    const pic = await loadPicture(photo);
    // The night is drawn for the print's own shape, so the picture is cut to it first.
    const [w, h] = !pic ? [0, 0] : film === RARE_FILM ? [1080, 1440] : [pic.w, pic.h];
    const made = pic && makeCanvas(w, h);
    if (!pic || !made) return photo;
    drawCover(made.ctx, pic, 0, 0, w, h);
    finishFilm(made.ctx);
    return made.canvas.toDataURL("image/jpeg", 0.88);
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].slice(0, mode === "booth" ? BOOTH_SHOTS : 1);
    e.target.value = "";
    if (!files.length || busy) return;
    setBusy(true);
    try {
      const picked = (await Promise.all(files.map((file) => compressPhotoBlob(file)))).filter(Boolean);
      if (!picked.length) return;
      // Fewer than four from the library: repeat them down the strip.
      const photos = mode === "booth" ? Array.from({ length: BOOTH_SHOTS }, (_, i) => picked[i % picked.length]!) : await Promise.all(picked.map(throughFilm));
      await finish(photos, [], false);
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  };

  return (
    <div className={`od-ink od-cam${withTemplate ? " is-mono" : ""}`} role="dialog" aria-modal="true" aria-label={copy.dialog} data-testid="od-photo-live" data-animal={animalId}>
      <div className="od-cam-head">
        <button type="button" className="od-cam-close" aria-label={copy.close} onClick={onCancel}>
          ×
        </button>
        <OdLogo />
        <OdLang lang={lang} onLang={onLang} />
      </div>

      <input ref={fileRef} type="file" accept="image/*" multiple={mode === "booth"} className="sr-only" onChange={(e) => void onPickFile(e)} />

      <div className={`od-cam-view${mode === "mask" ? " is-mask" : ""}${onTemplate ? " is-template" : ""}${mode === "print" ? " is-print" : ""}${film || stamped ? " is-film" : ""}`}
        onPointerDown={mode === "print" ? (e) => (swipeRef.current = e.clientX) : undefined}
        onPointerUp={
          mode === "print"
            ? (e) => {
                const by = e.clientX - (swipeRef.current ?? e.clientX);
                swipeRef.current = null;
                if (Math.abs(by) > 40) nextFilm(by < 0 ? 1 : -1);
              }
            : undefined
        }
      >
        {mode === "mask" ? <div className="od-cam-mask" aria-hidden /> : null}
        {/* The cut-out sits on the wrapper: on the video itself it would be mirrored too, away from its outline. */}
        <div className={`od-cam-feed${mode === "mask" ? " is-cutout" : ""}`} style={mode === "mask" ? { WebkitMaskImage: `url(${mask})`, maskImage: `url(${mask})` } : undefined}>
          <video ref={videoRef} playsInline muted autoPlay className={facing === "user" ? "is-mirror" : undefined} />
        </div>
        {film || stamped ? <canvas ref={filmRef} className="od-cam-film" width={480} height={640} data-testid="od-film-live" data-film={film?.id} aria-hidden /> : null}
        {told && mode === "print" ? (
          <p key={told.n} className="od-cam-told" role="status">
            {told.text}
          </p>
        ) : null}
        {mode === "mask" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="sil" src={outline} alt="" />
        ) : null}
        {mode === "frame" ? (
          <>
            <div className="od-cam-frame-bar top">
              {FRAME_IDS.map((id) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`t-${id}`} src={stickerSrc(id === "huou" ? animalId : id)} alt="" width={52} height={52} />
              ))}
            </div>
            <div className="od-cam-frame-bar bot">
              {FRAME_IDS.map((id) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`b-${id}`} src={stickerSrc(id)} alt="" width={52} height={52} />
              ))}
            </div>
          </>
        ) : null}
        {mode === "scatter" ? (
          <div className="od-cam-scatter">
            {SCATTER.map((spot) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={spot.id}
                className="od-ink-sticker"
                src={stickerSrc(spot.id === "huou" ? animalId : spot.id)}
                alt=""
                style={{ left: spot.left, top: spot.top, width: spot.size, height: spot.size, transform: `rotate(${spot.rot}deg)` }}
              />
            ))}
          </div>
        ) : null}
        {mode === "print" ? <p className="od-cam-foot">{short}</p> : null}
        {onTemplate ? (
          <canvas ref={liveRef} className="od-cam-live" width={TEMPLATE_W / 2} height={TEMPLATE_H / 2} data-testid="od-template-live" data-template={mode} aria-hidden />
        ) : null}
        {flash ? <div key={flash} className="od-cam-flash" aria-hidden /> : null}
        {count !== null ? (
          <div className="od-cam-count" role="status">
            {count}
          </div>
        ) : busy && mode !== "booth" ? (
          <div className="od-cam-empty">
            <p>{copy.making}</p>
          </div>
        ) : null}
        {!camReady ? (
          <div className="od-cam-empty">
            <p>{camError ? copy.camOff : copy.camWait}</p>
          </div>
        ) : null}
      </div>

      {mode === "print" ? (
        <div ref={filmsRef} className="od-cam-films" role="group" aria-label={copy.films}>
          {[...FILMS, RARE_FILM].map((one) => {
            const locked = one === RARE_FILM && !rareOpen;
            return (
              <button key={one.id} type="button" aria-pressed={film === one} className={locked ? "is-locked" : undefined} disabled={busy} onClick={() => pickFilm(one.id)} data-testid={`od-film-${one.id}`}>
                {locked ? <span aria-label={copy.locked(milestoneAt("finals"))}>???</span> : one.name[lang]}
              </button>
            );
          })}
          <button type="button" aria-pressed={film === null} disabled={busy} onClick={() => pickFilm(null)} data-testid="od-film-none">
            {copy.plain}
          </button>
        </div>
      ) : null}

      <div className="od-cam-filters" role="tablist" aria-label={copy.dialog}>
        {(withTemplate ? (["print", template] as PhotoMode[]) : PHOTO_MODES).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            disabled={busy}
            data-testid={id === "print" ? "od-photo-mode-print" : isTemplate(id) ? "od-photo-mode-template" : id === "frame" ? "od-photo-mode-pose" : id === "scatter" ? "od-photo-mode-collage" : "od-photo-mode-mask"}
            className={mode === id ? "is-on" : undefined}
            onClick={() => {
              setMode(id);
              pilotLog("filter_chosen", { stationId: animalId, step: "camera", payload: { filterId: id } });
            }}
          >
            {copy[id]}
          </button>
        ))}
      </div>

      <div className="od-cam-controls">
        {mode === "print" ? (
          <button type="button" className="od-cam-zoom is-stamp" aria-label={copy.stamp} aria-pressed={choice.stamp} disabled={busy} onClick={() => choose({ ...choice, stamp: !choice.stamp })} data-testid="od-film-stamp">
            {`’${String(openedAt.getFullYear()).slice(2)}`}
          </button>
        ) : (
          <button type="button" className="od-cam-zoom" aria-label={copy.zoom}>
            {copy.zoom}
          </button>
        )}
        <button type="button" className="od-cam-shutter" aria-label={copy.shutter} onClick={() => void snapPhoto()} disabled={!camReady || busy} data-testid="od-photo-shutter">
          <span />
        </button>
        <button type="button" className="od-cam-flip" aria-label={copy.flip} onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}>
          ↻
        </button>
      </div>
      <p className="od-cam-name">{name}</p>
      <button type="button" className="od-cam-lib" onClick={() => fileRef.current?.click()} disabled={busy}>
        {copy.library}
      </button>
    </div>
  );
}
