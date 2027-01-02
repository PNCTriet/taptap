import { FREE_GUIDE_IDS, type OffdayAnimal } from "@/variants/op2/data/offday/animals";

const FREE = new Set<string>(FREE_GUIDE_IDS);

/**
 * Hint strokes we may draw. Only the in-house animals keep outlines
 * (capybara, peafowl, meerkat, gibbon). Stock guide paths stay off.
 * An empty list means the frame is a dashed outline and nothing else.
 */
export function hintPaths(animal: OffdayAnimal): string[] {
  const paths = animal.guidePaths ?? [];
  if (!paths.length || !FREE.has(animal.id)) return [];
  return paths;
}
