import { describe, expect, it } from "vitest";
import { read } from "@/reader/read";
import { sentences, split } from "@/reader/split";
import { amounts, change, dueIn } from "@/reader/words";
import { documentNamed, labels, score } from "./reader-score";

const kinds = (text: string) => read(text).items.map((i) => i.kind), one = (text: string) => read(text).items[0]!;

describe("the reader, on documents labelled by hand", () => {
  for (const set of ["seen", "unseen", "fresh"] as const) it(`finds at least 95% of what matters in the ${set} set, and 90% of what it says is right`, () => {
    const s = score(labels[set], (t) => read(t).items);
    expect({ missed: s.missed, extra: s.extra, found: s.found >= 0.95, right: s.correct >= 0.9 }).toMatchObject({ found: true, right: true });
  });
});

describe("what a sentence is", () => {
  it.each([
    ["No files were lost.", "detail"], ["If the bank is late we lose the slot.", "risk"], ["The first cleanup job could lock the table.", "risk"],
    ["We agreed to keep Stripe.", "decision"], ["We are not going to redesign the page.", "decision"], ["We won't add a manual step.", "decision"], ["You approved the second design.", "decision"],
    ["Do we keep people signed in?", "question"], ["Could you share the photos?", "task"], ["Please send the contract back.", "task"], ["1,280 uploads failed.", "number"], ["Signups grew 18% in May.", "number"], ["Their contract ends on 28 February 2027.", "date"],
  ])("%s is a %s", (text, kind) => { expect(kinds("# Notes\n\n" + text)).toEqual([kind]); });
  it("does not call a condition a decision", () => { expect(kinds("# N\n\nWe might agree to a discount later.")).not.toContain("decision"); });
});

describe("who, when and why", () => {
  it("knows who a task belongs to, and who “she” is", () => {
    expect(one("Priya will ship it by Friday 16 January.")).toMatchObject({ kind: "task", owner: "Priya", due: "Friday 16 January" });
    expect(read("# N\n\nI told Dana we can wait. She said she needs to check with finance and will reply by Thursday.").items.at(-1)).toMatchObject({ kind: "task", owner: "Dana", due: "Thursday" });
  });
  it("does not mistake a label or an instruction for a person", () => {
    for (const t of ["Bill to: Meridian Ports", "Issued: 2 February 2027", "- Write to both for one week"]) expect(read("# N\n\n" + t).items[0]?.owner).toBeUndefined();
  });
  it("keeps a turned down option apart from a decision, with the reason", () => {
    expect(one("## Alternatives\n- Keep Redis. Rejected: one more thing to run.")).toMatchObject({ kind: "decision", status: "rejected", text: "Keep Redis", why: "One more thing to run" });
  });
  it("reads ticked and open boxes", () => { expect(read("## Actions\n- [x] Roll back\n- [ ] Sam: read the limit").items).toMatchObject([{ done: true }, { done: false, owner: "Sam" }]); });
  it("sees what a number was before", () => {
    expect(change("31% drop off there, up from 24% in October")).toEqual({ value: "31%", before: "24%" });
    expect(change("They stay at $84,000 a year instead of $96,000")).toEqual({ value: "$84,000", before: "$96,000" });
    expect(change("It went from 480 ms to 120 ms")).toEqual({ value: "120 ms", before: "480 ms" });
  });
  it("does not read dates, times or years as amounts", () => { expect(amounts("On 3 December 2026 at 14:05 we met")).toEqual([]); expect(dueIn("send it by the end of March")).toBe("the end of March"); });
});

describe("arithmetic", () => {
  const bill = (total: string) => `Invoice\n\nSeats: $12,000\nWorkshop: $3,500\nSubtotal: $15,500\nVAT: $3,100\nTotal: ${total}`;
  it("says when an invoice adds up", () => { expect(read(bill("$18,600")).checks).toMatchObject([{ ok: true }, { ok: true }]); });
  it("says when it does not, and by how much", () => { expect(read(bill("$19,600")).checks.at(-1)).toEqual({ ok: false, text: "Subtotal and extras come to $18,600, but the total says $19,600.", lines: [5, 6, 7] }); });
  it("adds up a table", () => { expect(read(documentNamed("bill")).checks.every((c) => c.ok)).toBe(true); });
});

describe("splitting", () => {
  it("is not fooled by decimals, abbreviations or initials", () => { const t = "It took 3.1 seconds, e.g. on phones. Dr. Lee agreed. J. Smith did not."; expect(sentences(t).map(([a, b]) => t.slice(a, b))).toEqual(["It took 3.1 seconds, e.g. on phones.", "Dr. Lee agreed.", "J. Smith did not."]); });
  it("joins lines a PDF broke, and still knows where each sentence is", () => { expect(split("The deploy was rolled\nback at noon. Nobody\nnoticed.")).toMatchObject([{ text: "The deploy was rolled back at noon.", from: 1, to: 2 }, { text: "Nobody noticed.", from: 2, to: 3 }]); });
  it("skips code", () => { expect(split("```\nwe decided x\n```")).toEqual([]); });
});

describe("promises that hold for any input", () => {
  const words = "We decided to ship 40% by Friday if Dana agrees because $3,500 | - [ ] # : ? . 14:05 2026-02-30 é 雪 ``` ** ( Rejected risk".split(" ");
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  it("never breaks, never points outside the document, and never makes words up", () => {
    for (let n = 0; n < 400; n++) {
      const text = Array.from({ length: 1 + Math.floor(rand() * 60) }, () => words[Math.floor(rand() * words.length)]! + (rand() < 0.2 ? "\n" : rand() < 0.05 ? "\n\n" : " ")).join(""), total = text.split("\n").length;
      for (const i of read(text).items) {
        expect(i.from).toBeGreaterThanOrEqual(1); expect(i.to).toBeLessThanOrEqual(total);
        const near = text.split("\n").slice(i.from - 1, i.to).join(" ").toLowerCase();
        for (const w of i.text.toLowerCase().match(/[a-z]{3,}/g) ?? []) expect(near).toContain(w);
      }
    }
  });
  it("reads a very long document quickly", () => { const long = documentNamed("incident").repeat(400), t = performance.now(); expect(read(long).items.length).toBeGreaterThan(5); expect(performance.now() - t).toBeLessThan(4000); });
});
