import { describe, expect, it } from "vitest";
import { DRAFT_KEY, readDraft, writeDraft, type Draft } from "@/components/today/draft";

// Two tabs share one localStorage slot and localStorage has no compare-and-set:
// each tab reads, decides, then writes. These pin what happens when the other
// tab's write lands in between, which used to be a silent loss of whichever
// draft was written second.

function memorySlot(initial?: Draft) {
  const map = new Map<string, string>();
  if (initial) map.set(DRAFT_KEY, JSON.stringify(initial));
  let onWrite: (() => void) | null = null;
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
      const hook = onWrite;
      onWrite = null;
      hook?.();
    },
    /** Run `fn` just after this tab's next write, standing in for the other tab. */
    onNextWrite(fn: () => void) {
      onWrite = fn;
    },
  };
}

describe("draft compare-and-set", () => {
  it("keeps a normal write when nothing else moves", () => {
    const s = memorySlot();
    const r = writeDraft("hello", 0, {}, s);
    expect(r).toEqual({ ok: true, rev: 1 });
    expect(readDraft(DRAFT_KEY, s)?.text).toBe("hello");
  });

  it("refuses to write over a newer revision", () => {
    const s = memorySlot({ text: "theirs", rev: 5, at: 0 });
    const r = writeDraft("mine", 2, {}, s);
    expect(r.ok).toBe(false);
    if (!r.ok && r.reason === "newer") expect(r.newer.text).toBe("theirs");
  });

  it("reports a lost race instead of claiming the write landed", () => {
    const s = memorySlot({ text: "base", rev: 1, at: 0 });
    // The other tab writes at the same revision number between our setItem and
    // our read-back, exactly as two tabs can.
    s.onNextWrite(() => s.setItem(DRAFT_KEY, JSON.stringify({ text: "theirs", rev: 2, at: 0 })));
    const r = writeDraft("mine", 1, {}, s);
    expect(r.ok).toBe(false);
    if (!r.ok && r.reason === "newer") expect(r.newer.text).toBe("theirs");
    expect(readDraft(DRAFT_KEY, s)?.text).toBe("theirs");
  });

  it("does not mistake its own write for someone else's", () => {
    const s = memorySlot({ text: "base", rev: 1, at: 0 });
    const r = writeDraft("mine", 1, {}, s);
    expect(r).toEqual({ ok: true, rev: 2 });
  });
});
