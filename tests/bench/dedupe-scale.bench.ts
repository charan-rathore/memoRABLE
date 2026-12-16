import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { importSource } from "@/import/import-source";

// Absolute wall-clock budgets for the two dedupe paths that used to go
// quadratic. They are not part of `npm test`: under parallel load the number
// they produce is the machine's, not the code's. The suite keeps a growth guard
// instead, in tests/unit/day10-dedupe-scale.test.ts.
describe("dedupe scale budgets", () => {
  it("imports a long task dump in linear-ish time", () => {
    const doc = Array.from(
      { length: 3000 },
      (_, i) => `- Task ${i} due October ${(i % 28) + 1}, 2026`,
    ).join("\n");
    const t0 = performance.now();
    const r = importSource({ raw: doc, label: "perf-budget" });
    const ms = performance.now() - t0;
    expect(r.ok).toBe(true);
    // Base: ~8.5s here (quadratic). Fixed: ~0.2s. Budget 3s splits them.
    expect(ms).toBeLessThan(3000);
  });

  it("imports a header-heavy document within its performance budget", () => {
    // dropContainedPhrases re-tokenized every kept concept per comparison.
    const doc = Array.from({ length: 4000 }, (_, i) => `# H${i}\ntext ${i}`).join("\n");
    const t0 = performance.now();
    const r = importSource({ raw: doc, label: "header-perf" });
    const ms = performance.now() - t0;
    expect(r.ok).toBe(true);
    // Base: ~3.5s here (quadratic). Fixed: ~0.55s. Budget 2s splits them.
    expect(ms).toBeLessThan(2000);
  });
});
