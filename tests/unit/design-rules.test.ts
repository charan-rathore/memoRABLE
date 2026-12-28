import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The rules in docs/design/SYSTEM.md that a machine can hold us to. */
const styles = (readdirSync("src", { recursive: true }) as string[])
  .filter((f) => f.endsWith(".css"))
  .map((f) => ({ file: f, css: readFileSync(join("src", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));

const offenders = (css: string, pattern: RegExp) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) => pattern.test(body!)).map(([, selector]) => selector!.trim());

describe("design rules", () => {
  it("marks nothing with a coloured bar down its left side: use a background or the kind's shape", () => {
    const bar = /border-left:\s*(?:[2-9]|\d\d)(?:\.\d+)?px\s+(?!solid transparent)|box-shadow:[^;]*inset\s+[1-9]\d*(?:\.\d+)?px\s+0(?:px)?\s+0/;
    const found = styles.filter(({ file }) => !file.startsWith("story")).flatMap(({ file, css }) => offenders(css, bar).map((s) => `${file}: ${s}`));
    expect(found).toEqual([]);
  });

  it("sets the site in Geist: the display serif belongs to /story only", () => {
    const found = styles.filter(({ file }) => !file.startsWith("story")).flatMap(({ file, css }) => offenders(css, /Instrument Serif|--font-display|Georgia/).map((s) => `${file}: ${s}`));
    expect(found).toEqual([]);
  });
});
