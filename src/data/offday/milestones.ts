/** What opens at which number of animals. Change the numbers here when a visit has fewer stations. */
import { ANIMALS } from "@/data/offday/animals";
import { WRAP_PROGRESS } from "@/data/offday/wrap-lines";

export type Milestone = "album" | "finals" | "wrapped";
export const MILESTONES: { id: Milestone; at: number }[] = [
  { id: "album", at: 3 },
  { id: "finals", at: 8 },
  { id: "wrapped", at: 12 },
];

/** Animals photographed so far. Hidden spots are a bonus and do not count. */
export const animalsMet = (state: { drawings: Record<string, unknown> }): number => ANIMALS.filter((animal) => state.drawings[animal.id]).length;

export const milestoneAt = (id: Milestone): number => MILESTONES.find((one) => one.id === id)!.at;
export const isOpen = (id: Milestone, met: number): boolean => met >= milestoneAt(id);
/** The next thing to open, or null when everything is. */
export const nextMilestone = (met: number) => MILESTONES.find((one) => met < one.at) ?? null;
/** What this very photo opened. */
export const justOpened = (met: number): Milestone | null => MILESTONES.find((one) => one.at === met)?.id ?? null;

const TEXT = { album: "album", finals: "chungket", wrapped: "cuoi" } as const;
export const milestoneText = (id: Milestone) => TEXT[id];

/** "2 more stops until your album". */
export function goalText(met: number, lang: "en" | "vi"): string {
  const goal = nextMilestone(met);
  if (!goal) return lang === "vi" ? "mở wrapped" : "open your wrap";
  const text = WRAP_PROGRESS[lang][TEXT[goal.id]];
  return goal.at - met === 1 ? text.sat : text.con.replace("{con}", String(goal.at - met));
}
