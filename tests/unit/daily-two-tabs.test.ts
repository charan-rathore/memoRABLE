import { describe, expect, it } from "vitest";
import { DailyEngine } from "@/daily/engine";
import { MemoryStore } from "@/daily/store";

const setup = () => {
  const store = new MemoryStore();
  let t = Date.parse("2026-12-01T10:00:00Z");
  const now = () => new Date((t += 60_000));
  return { store, tab: () => DailyEngine.open({ workspaceId: "w", store, now, deviceId: "laptop" }) };
};

describe("the same workspace in two tabs", () => {
  it("keeps the newest edit, whichever tab made it", async () => {
    const { tab } = setup();
    const older = await tab();
    const d = await older.record({ kind: "decided", text: "Decided: sessions in Redis" });
    const newer = await tab();
    for (let i = 0; i < 5; i++) await newer.record({ kind: "learned", text: `Learned: thing ${i}` });
    await newer.revise(d.id, "Decided: sessions in Postgres");
    await older.revise(d.id, "Decided: sessions in MySQL");
    const reloaded = (await tab()).entry(d.id)!;
    expect(reloaded.text).toBe("Decided: sessions in MySQL");
    expect(reloaded.history.map((h) => h.text.split(" ").at(-1))).toEqual(["Redis", "Postgres", "MySQL"]);
  });

  it("doesn't store new text for an entry the other tab deleted", async () => {
    const { store, tab } = setup();
    const a = await tab();
    const e = await a.record({ kind: "learned", text: "Learned: the old key" });
    const b = await tab();
    await a.delete(e.id);
    await expect(b.revise(e.id, "Learned: the secret key")).rejects.toThrow("deleted");
    expect(store.dump("w")).not.toContain("secret");
    expect(b.recall("key").hits).toEqual([]);
  });

  it("finds and links what the other tab wrote", async () => {
    const { tab } = setup();
    const a = await tab(), b = await tab();
    const e = await b.record({ kind: "decided", text: "Decided: invoices are generated in Typst" });
    expect(a.recall("typst").hits).toEqual([]);
    expect(await a.catchUp()).toBe(true);
    expect(a.recall("typst").hits[0]?.entryId).toBe(e.id);
    expect(await a.catchUp()).toBe(false);
    expect((await b.record({ kind: "learned", text: `Learned: Typst is fast, see #${e.handle}` })).refs).toEqual([e.id]);
  });

  it("applies every write once when several start together", async () => {
    const { tab } = setup();
    const a = await tab(), b = await tab();
    const e = await a.record({ kind: "learned", text: "Learned: v0" });
    await Promise.all([a.revise(e.id, "Learned: v1"), b.record({ kind: "learned", text: "Learned: other" }), a.revise(e.id, "Learned: v2"), a.catchUp(), b.revise(e.id, "Learned: v3")]);
    await a.catchUp(); await b.catchUp();
    const fresh = await tab();
    for (const x of [a, b]) {
      expect(x.entry(e.id)).toEqual(fresh.entry(e.id));
      expect(x.timeline()).toEqual(fresh.timeline());
    }
    expect(fresh.entry(e.id)!.version).toBe(4);
  });
});
