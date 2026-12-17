/**
 * A flat trend written with the arrow glyph must read the same as the word.
 *
 * trendOf() anchored its flat branch with `\b`, and the arrow is not a word
 * character, so "₹4.2M →" matched nothing while "₹4.2M flat" matched. The
 * up and down branches carry no such anchor, so ▲ and ▼ always worked and
 * only the flat arrow was silently dropped.
 */
import { describe, expect, it } from "vitest";
import { parseSignalLine } from "@/import/text/patterns";

describe("signal trend markers", () => {
  it("reads the flat arrow the same way as the word", () => {
    expect(parseSignalLine("Revenue: ₹4.2M flat")?.trend).toBe("flat");
    expect(parseSignalLine("Revenue: ₹4.2M →")?.trend).toBe("flat");
    expect(parseSignalLine("Revenue: ₹4.2M (→)")?.trend).toBe("flat");
    expect(parseSignalLine("Revenue | ₹4.2M | →")?.trend).toBe("flat");
  });

  it("keeps the up and down arrows working", () => {
    expect(parseSignalLine("Revenue: ₹4.2M ▲")?.trend).toBe("up");
    expect(parseSignalLine("Revenue: ₹4.2M ▼")?.trend).toBe("down");
  });
});
