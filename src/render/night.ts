import { colors } from "./tokens";
import { resolveTheme, type PublishThemeId } from "./themes";

/** Dark partners for the fixed status colours. */
const STATUS: Record<string, string> = { ok: "#5ee0b5", okSoft: "#0f2a21", warn: "#f5c451", warnSoft: "#2c2310", err: "#ff8a8a", errSoft: "#321616" };
/** Each role of a preset, turned over: paper goes dark, ink goes light, and everything between keeps its order. */
const ROLES: Record<string, string> = { paper: "#0c0c0e", surface: "#141417", surface2: "#1d1d21", ink: "#f1f1f3", ink2: "#bcbcc4", ink3: "#93939c", line: "#2a2a30", line2: "#3a3a42", heroInk: "#2f2f36", heroMuted: "#55555e", accent: "#8fbcff", accentHover: "#b3d2ff", accentSoft: "#15233a" };

/**
 * The same brief on dark paper. The renderers write plain hex colours from one
 * table, so turning that table over keeps every pair as readable as it was.
 * Only the preview uses it: what you export stays on white, for print and mail.
 */
export function onDarkPaper(html: string, id: PublishThemeId): string {
  const own = resolveTheme(id).colors as Record<string, string>, map = new Map<string, string>([["#ffffff", ROLES.surface!], ["#fff", ROLES.surface!], ["#dddddd", ROLES.line!]]);
  for (const [role, dark] of [...Object.entries(ROLES), ...Object.entries(STATUS)]) for (const table of [own, colors as Record<string, string>]) { const from = table[role]?.toLowerCase(); if (from && !map.has(from)) map.set(from, dark); }
  // Roles that share one colour in a preset (white paper and white cards) land on the first of them.
  const turned = html.replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, (hex) => map.get(hex.toLowerCase()) ?? hex);
  return turned.replace(/<head>/i, "<head><style>:root{color-scheme:dark}body{background:#0c0c0e}</style>");
}
