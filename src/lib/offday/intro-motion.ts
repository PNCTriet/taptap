/** Words over the intro film, as a function of the film's own clock, so they never drift from the picture. */
type Copy = { chao: string; di: string; mot: string; la: string; thu: string[]; hoi: string; ket: string; nhip: string[] };
type Cue = { className: string; from: number; to: number; text: string; quick?: boolean };

/** Where each scene of the film starts, in seconds: a tap on the screen jumps to the next one. The film has a key frame at each. */
export const INTRO_SCENES = [0, 2.75, 6, 9.5, 14.3, 16.3, 19.3, 21.4];
/** From here on the question stands on black. */
export const INTRO_END = 24.1;

/** Every line stays up for at least 1.5 seconds, long enough to read once without hurrying. */
const cues = (copy: Copy): Cue[] => [
  { className: "is-hello", from: 0.45, to: 2.75, text: copy.chao },
  { className: "", from: 2.95, to: 5.95, text: copy.di },
  { className: "", from: 6.2, to: 9.45, text: copy.mot },
  { className: "is-lead", from: 9.6, to: 14.25, text: copy.la },
  ...copy.thu.map((text, i) => ({ className: "is-animal", from: 9.75 + i * 1.6, to: Math.min(14.25, 11.3 + i * 1.6), text, quick: true })),
  { className: "is-ask", from: 14.5, to: 16.25, text: copy.hoi },
  { className: "", from: 16.5, to: 18.85, text: copy.nhip[0]! },
  { className: "is-tape", from: 19.35, to: 21.35, text: copy.nhip[1]! },
  { className: "is-tape is-long", from: 21.5, to: 23.9, text: copy.nhip[2]! },
  { className: "is-end", from: INTRO_END, to: Infinity, text: copy.ket },
];

const spring = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Fills `root` with the words and returns `draw(seconds)`. */
export function mountIntroWords(root: HTMLElement, copy: Copy): (t: number) => void {
  root.replaceChildren();
  const items = cues(copy).map((cue) => {
    const p = document.createElement("p");
    p.className = cue.className;
    const letters: HTMLElement[] = [];
    const rows: HTMLElement[] = [];
    for (const line of cue.text.split("\n")) {
      const row = document.createElement("span");
      for (const word of line.split(" ")) {
        const box = document.createElement("b");
        for (const letter of word) {
          const i = document.createElement("i");
          i.textContent = letter;
          letters.push(i);
          box.append(i);
        }
        row.append(box, " ");
      }
      rows.push(row);
      p.append(row);
    }
    root.append(p);
    return { cue, p, letters, rows: cue.className.includes("is-tape") ? rows : [] };
  });
  return (t) => {
    for (const { cue, p, letters, rows } of items) {
      const on = t >= cue.from && t < cue.to;
      p.style.visibility = on ? "visible" : "hidden";
      if (!on) continue;
      p.style.opacity = String(clamp((cue.to - t) / 0.12));
      // The strips of paper are pulled out just ahead of their letters.
      rows.forEach((row, k) => (row.style.clipPath = `inset(-6px ${100 - 102 * clamp((t - cue.from - k * 0.13) / 0.2)}% -6px -6px)`));
      const step = Math.min(0.022, (cue.quick ? 0.1 : 0.3) / letters.length);
      letters.forEach((el, k) => {
        const at = clamp((t - cue.from - k * step) / (cue.quick ? 0.16 : 0.26));
        const b = at ? spring(at) : 0;
        el.style.transform = `translateY(${(1 - b) * 0.55}em) rotate(${(1 - b) * (k % 2 ? 14 : -14)}deg) scale(${0.4 + 0.6 * b})`;
        el.style.opacity = String(Math.min(1, at * 3));
      });
    }
  };
}
