import { z } from "zod";
import type { BlockKind } from "@/domain/memory/schema";
import type { Point } from "./brief";

type Paper = { paper: string; ink: string; accent: string; dark: string };
const looks = {
  alpine: { name: "Alpine", font: "Georgia,serif", light: { paper: "#fcf4df", ink: "#123e39", accent: "#c8461c", dark: "#103530" }, night: { paper: "#0f2a27", ink: "#f7eeda", accent: "#ff8a5c", dark: "#091c1a" } },
  orbit: { name: "Orbit", font: "Arial,sans-serif", light: { paper: "#eef4fb", ink: "#0b1a33", accent: "#b4500f", dark: "#123a63" }, night: { paper: "#0b1a33", ink: "#eef4fb", accent: "#ffb454", dark: "#123a63" } },
  press: { name: "Press", font: "Arial,sans-serif", light: { paper: "#ffe9dc", ink: "#281c21", accent: "#cc3024", dark: "#962419" }, night: { paper: "#24161a", ink: "#ffe9dc", accent: "#ff7a66", dark: "#7c1d14" } },
} satisfies Record<string, { name: string; font: string; light: Paper; night: Paper }>;
export type Look = keyof typeof looks;
export type Shade = "light" | "dark";
/** What each template looks like if nobody asks for the other version. */
const natural: Record<Look, Shade> = { alpine: "light", orbit: "dark", press: "light" };
export type Theme = Paper & { name: string; font: string; shade: Shade };
export function themeOf(look: Look, shade: Shade = natural[look]): Theme { const { name, font, light, night } = looks[look]; return { name, font, shade, ...(shade === "dark" ? night : light) }; }
export const themes: Record<Look, Theme> = { alpine: themeOf("alpine"), orbit: themeOf("orbit"), press: themeOf("press") };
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
  /** Left out, the template keeps its natural paper. */
  paper: z.enum(["light", "dark"]).optional(),
}).strict();
export type Recipe = z.infer<typeof recipeSchema>;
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
