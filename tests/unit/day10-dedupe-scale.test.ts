import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { dedupeByMeaning } from "@/understanding/language";
import { importSource } from "@/import/import-source";

// dedupeByMeaning re-tokenized both sides of every pairwise comparison, so a
// few thousand distinct lines (a long task dump) took ~15s to import and the
// time quadrupled per doubling of the line count.
describe("dedupeByMeaning keeps its meaning rules", () => {
  it("drops exact restatements, keeps the first phrasing", () => {
    const out = dedupeByMeaning(
      ["Pay the EMI of Rs 42,500", "Pay the EMI of Rs 42,500.", "Call the dentist"],
      (x) => x,
    );
    expect(out).toEqual(["Pay the EMI of Rs 42,500", "Call the dentist"]);
  });

  it("treats differing numbers as different events", () => {
    const out = dedupeByMeaning(
      ["6E 5342 Bengaluru to Jaipur December 18", "6E 5319 Jaipur to Bengaluru December 20"],
      (x) => x,
    );
    expect(out).toHaveLength(2);
  });

  it("normalizes number grouping separators", () => {
    expect(dedupeByMeaning(["1,500 seats booked", "1500 seats booked"], (x) => x)).toHaveLength(1);
  });

  it("skips blank texts and empty-token strings", () => {
    expect(dedupeByMeaning(["", "   ", "!!!", "!!!"], (x) => x)).toEqual(["!!!"]);
  });

  it("imports a long task dump in linear-ish time", () => {
    const doc = Array.from({ length: 3000 }, (_, i) => `- Task ${i} due October ${(i % 28) + 1}, 2026`).join("\n");
    const t0 = performance.now();
    const r = importSource({ raw: doc, label: "perf-budget" });
    const ms = performance.now() - t0;
    expect(r.ok).toBe(true);
    // Base: ~8.5s here (quadratic). Fixed: ~0.2s. Budget 3s splits them.
    expect(ms).toBeLessThan(3000);
  });

  it("imports a header-heavy document without going quadratic", () => {
    // dropContainedPhrases re-tokenized every kept concept per comparison.
    //
    // A wall-clock budget measured the box, not the code: this test failed at
    // 2.7s under the parallel suite while passing in 0.5s alone, and two
    // commits back it failed the same way. What it should pin is the growth.
    // The quadratic version took about four times as long for twice the lines;
    // the fixed one stays near linear. Each size is the fastest of three runs,
    // so a busy machine can delay a run without inflating the number, and the
    // ratio is what gets asserted. The absolute budget lives in
    // tests/bench/dedupe-scale.bench.ts, which `npm test` does not run.
    const docOf = (lines: number) =>
      Array.from({ length: lines }, (_, i) => `# H${i}\ntext ${i}`).join("\n");
    const fastestImport = (raw: string) => {
      let best = Number.POSITIVE_INFINITY;
      for (let run = 0; run < 3; run += 1) {
        const t0 = performance.now();
        const r = importSource({ raw, label: "header-scale" });
        best = Math.min(best, performance.now() - t0);
        expect(r.ok).toBe(true);
      }
      return best;
    };
    const small = fastestImport(docOf(2000));
    const large = fastestImport(docOf(4000));
    // Linear doubles (~2x), quadratic quadruples (~4x). Three times the small
    // run plus 60ms of slack sits between them and does not care how fast the
    // box is.
    expect(large).toBeLessThan(small * 3 + 60);
  }, 30_000);
});
