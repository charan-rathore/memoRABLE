import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { importSource } from "@/import/import-source";
import { renderMode } from "@/render/render-bundle";
import { onDarkPaper } from "@/render/night";
import { PUBLISH_THEME_IDS } from "@/render/themes";

const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };

describe("a brief on dark paper", () => {
  const raw = readFileSync("tests/fixtures/archetypes/invoice.md", "utf8"), doc = importSource({ raw, label: "invoice.md" });
  if (!doc.ok) throw new Error("fixture");
  it.each(PUBLISH_THEME_IDS.flatMap((t) => (["web", "email", "document"] as const).map((m) => [t, m] as const)))("%s %s has no light background left, and says the same words", (theme, mode) => {
    const light = renderMode(doc.value, mode, theme, raw).html!, dark = onDarkPaper(light, theme);
    const grounds = [...dark.matchAll(/background(?:-color)?:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1]!);
    expect(grounds.filter((c) => lum(c) > 0.6 && !/^#(?:f1f1f3|8fbcff|b3d2ff)$/i.test(c))).toEqual([]);
    const words = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    expect(words(dark)).toBe(words(light));
  });
});
