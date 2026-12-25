import { z } from "zod";
import type { BlockKind } from "@/domain/memory/schema";
import type { Point } from "./brief";

export const themes = {
  alpine: { name: "Alpine", paper: "#fcf4df", ink: "#123e39", accent: "#df5326", dark: "#103530", font: "Georgia,serif" },
  orbit: { name: "Orbit", paper: "#161537", ink: "#f3efff", accent: "#b7a8ff", dark: "#322880", font: "Arial,sans-serif" },
  press: { name: "Press", paper: "#ffe9dc", ink: "#281c21", accent: "#cc3024", dark: "#962419", font: "Arial,sans-serif" },
} as const;
export const priorities: Record<string, BlockKind[]> = {
  digest: ["snapshot", "signals", "decisions", "actions", "risks", "timeline"],
  delivery: ["actions", "decisions", "risks", "timeline", "signals", "snapshot"],
  numbers: ["signals", "timeline", "snapshot", "risks", "decisions", "actions"],
};
export const formats = ["postcard", "email", "sheet"] as const;
export const recipeSchema = z.object({
  version: z.literal(1),
  theme: z.enum(["alpine", "orbit", "press"]),
  focus: z.enum(["digest", "delivery", "numbers"]),
  format: z.enum(formats),
  count: z.number().int().min(1).max(12),
}).strict();
export type Recipe = z.infer<typeof recipeSchema>;
export type Theme = (typeof themes)[Recipe["theme"]];
export const defaults: Recipe = { version: 1, theme: "alpine", focus: "digest", format: "postcard", count: 5 };
export const focusLabels = { digest: "Balanced brief", delivery: "Decisions & tasks", numbers: "Numbers first" };

// Recipes contain only presentation instructions, never document contents.
// Round-robin across sections for a digest. Specialist recipes exhaust their
// highest priority sections first, then fall back to what the file contains.
export function selectPoints(points: Point[], recipe: Recipe): number[] {
  const order = priorities[recipe.focus]!;
  const ranks = new Map<BlockKind, number>();
  // Stable within a tier. A bare issue ID or a heading with a number
  // is weaker evidence than a measured signal in the value column.
  const measured = (p: Point) => p.kind === "signals" &&
    /(?:^|·\s*|\s[$€£₹])[-+−]?(?:[$€£₹]\s*)?\d[\d.,]*(?=\s|%|$|[KMB]\b)/i.test(p.text);
  const candidates = points.map((p,index) => ({index,kind:p.kind,measured:measured(p)}));
  candidates.sort((a,b) => Number(b.measured) - Number(a.measured));
  return candidates.map(({ kind, index }) => {
    const rank = ranks.get(kind) ?? 0;
    ranks.set(kind, rank + 1);
    const priority = order.indexOf(kind);
    const score = recipe.focus === "digest" ? rank * order.length + priority : priority * points.length + rank;
    return { index, score };
  }).sort((a, b) => a.score - b.score).slice(0, recipe.count).map(({ index }) => index);
}
