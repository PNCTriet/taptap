/** Words over the intro film, as a function of the film's own clock, so they never drift from the picture. */
type Copy = { chao: string; la: string; thu: string[]; hoi: string; nhip: string[]; phu: string };
type Cue = { className: string; from: number; to: number; text: string; quick?: boolean };

/** When each animal lands, in seconds of the film. The last one is where the "?" takes over. */
const LANDS = [1.45, 2.5, 3.3, 3.95, 4.5, 4.98, 5.4, 5.95];
export const INTRO_END = 11.75;

const cues = (copy: Copy): Cue[] => [
  { className: "is-big", from: 0.45, to: 1.38, text: copy.chao },
  { className: "is-lead", from: 1.42, to: 5.95, text: copy.la },
  ...copy.thu.map((text, i) => ({ className: "is-animal", from: LANDS[i]!, to: LANDS[i + 1]!, text, quick: true })),
  { className: "is-big", from: 6.15, to: 7.5, text: copy.hoi },
  { className: "is-shade", from: 8, to: 11.8, text: "" },
  { className: "is-beat", from: 8, to: 9.1, text: copy.nhip[0]! },
  { className: "is-beat", from: 9.15, to: 10.1, text: copy.nhip[1]! },
  { className: "is-beat is-long", from: 10.15, to: 11.7, text: copy.nhip[2]! },
  { className: "is-ask", from: INTRO_END, to: Infinity, text: copy.hoi },
  { className: "is-sub", from: 12, to: Infinity, text: copy.phu },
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
      p.append(row);
    }
    root.append(p);
    return { cue, p, letters };
  });
  return (t) => {
    for (const { cue, p, letters } of items) {
      const on = t >= cue.from && t < cue.to;
      p.style.visibility = on ? "visible" : "hidden";
      if (!on) continue;
      p.style.opacity = String(clamp((cue.to - t) / 0.12));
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
