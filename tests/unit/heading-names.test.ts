import { describe, expect, it } from "vitest";
import { importSource } from "@/import/import-source";
import { classifyHeading, matchHeading, resumeFacetForHeading } from "@/import/text/sections";

// The heading tables were plain objects, so a heading called "Constructor"
// found JavaScript's own `Object` there and was filed under a kind that does
// not exist. Everything beneath it was dropped, with no error.
describe("a heading named like a JavaScript built-in", () => {
  it("is not a known kind of section", () => {
    for (const name of ["Constructor", "__proto__", "3. Constructor:"]) {
      expect(classifyHeading(name)).toBeNull();
      expect(resumeFacetForHeading(name)).toBeNull();
      expect(matchHeading(name)).toBeNull();
    }
  });

  it("keeps the notes under it", () => {
    const result = importSource({
      raw: "# API\n\n## Constructor\n\n- Pay Asha 500 by Friday\n- We decided to use Postgres\n",
      label: "notes",
    });
    expect(result.ok).toBe(true);
    const saved = JSON.stringify(result);
    expect(saved).toContain("Pay Asha 500 by Friday");
    expect(saved).toContain("We decided to use Postgres");
  });

  it("still knows the headings it knew", () => {
    expect(classifyHeading("Risks")).toBe("risks");
    expect(classifyHeading("Key Decisions")).toBe("decisions");
    expect(resumeFacetForHeading("Work Experience")).toBe("employment");
  });
});
