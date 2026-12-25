import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DailyEngine } from "@/daily/engine";
import { MemoryStore } from "@/daily/store";
import { windowOf } from "@/daily/validity";

type Title = { written: string; text: string; from: string | null; until: string | null; url: string; split: "dev" | "test" };
const { titles } = JSON.parse(readFileSync("bench/validity/real.json", "utf8")) as { titles: Title[] };
const local = (iso?: string) => { if (!iso) return null; const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const read = (text: string, wrote: string) => { const w = windowOf(text, new Date(`${wrote}T10:00:00`)); return [local(w?.from), local(w?.until)]; };

describe("bench/validity", () => {
  it.each(["dev", "test"] as const)("reads real titles: %s", (split) => {
    let dated = 0, right = 0, wrong = 0, invented = 0;
    const report: string[] = [];
    const set = titles.filter((t) => t.split === split);
    for (const t of set) {
      const [from, until] = read(t.text, t.written), says = from || until, ok = from === t.from && until === t.until;
      if (t.from || t.until) { dated++; if (ok) right++; else if (says) wrong++; } else if (says) invented++;
      if (!ok) report.push(`${t.written} ${t.text}\n   said ${from}..${until}, is ${t.from}..${t.until}`);
    }
    if (process.env.VERBOSE) console.log({ split, titles: set.length, dated, right, wrong, invented }, "\n" + report.join("\n"));
    expect(wrong).toBe(0);
    expect(right).toBeGreaterThanOrEqual(split === "dev" ? 35 : 44);
    expect(invented).toBeLessThanOrEqual(split === "dev" ? 3 : 4);
  });

  it.each([
    ["a limit", "Cache up to 2048 entries"], ["a duration", "Retries wait up to 2027 ms"], ["a batch size", "Allow batches of up to 2000 rows"],
    ["ports", "Listen on ports from 2000 to 2050"], ["old and new versions", "Bump the TypeScript target from 2022 to 2024"],
    ["a moved date", "Moved the launch from March to May"], ["a postponed quarter", "Postpone the migration from Q1 to Q2"],
    ["the verb may", "Any request starting may be retried twice"], ["a file name", "Read the defaults from may.yml"], ["someone's dashboard", "Read the errors through Friday's dashboard"],
    ["how it was", "We used Redis for sessions until March 2026, now it is Postgres"], ["what was supported", "The old API was supported until 2025, so its tests can go"],
  ])("doesn't take %s for a date", (_, text) => expect(windowOf(text, new Date("2026-12-25T10:00:00"))).toBeNull());

  it.each([
    ["From 2027 we only support Node 24", "2027-01-01", null], ["Until 2027 we keep the v1 API", null, "2027-01-01"], ["Test on Android through 2027", null, "2028-01-01"],
    ["Starting May we bill monthly", "2027-05-01", null], ["We move to Postgres. Redis stays from January to March", "2027-01-01", "2027-04-01"],
    ["We decided it was simplest to stay on Redis until March", null, "2027-03-01"], ["Support Node 20 until April 2026", null, "2026-04-01"],
  ])("still reads: %s", (text, from, until) => expect(read(text, "2026-12-25")).toEqual([from, until]));

  it("finds no dates in 144 real decision titles that have none", () => {
    const { logs } = JSON.parse(readFileSync("bench/clash/real-logs.json", "utf8")) as { logs: Array<{ decisions: Array<{ title: string }> }> };
    const found = logs.flatMap((l) => l.decisions).filter((d) => windowOf(d.title, new Date("2026-12-22T10:00:00"))).map((d) => d.title);
    expect(found).toEqual([]);
  });
});

describe("windowOf", () => {
  it.each([
    ["Decided: sessions stay in Redis until March", null, "2027-03-01"],
    ["Decided: freeze deploys through Friday", null, "2026-12-26"],
    ["Decided: from Q1 we only support Node 24", "2027-01-01", null],
    ["Decided: use the old invoice flow for the next two weeks", null, "2027-01-06"],
    ["Decided: Vercel until the end of the quarter", null, "2027-01-01"],
    ["Decided: starting 2027-02-01, reviews need two people", "2027-02-01", null],
    // Nothing here names when the decision stops or starts.
    ["Decided: keep logs for 30 days", null, null],
    ["Decided: ship the beta by Friday", null, null],
    ["Decided: use SQLite for now", null, null],
    ["Decided: backups run from Monday to Friday", null, null],
    ["Decided: retry until the queue is empty", null, null],
    ["Decided: raise the timeout from 5 to 30 seconds", null, null],
    ["Decided: we may move to Postgres", null, null],
    // Impossible or contradictory dates are left alone.
    ["Decided: keep the flag until 31 February", null, null],
    ["Decided: Redis until March, Postgres from April", null, null],
  ])("%s", (text, from, until) => expect(read(text, "2026-12-23")).toEqual([from, until]));
});

/** "Revoked but Still Authoritative" (arXiv 2609.08258): is a fact still true when it's read? */
describe("what stands, at the moment of asking", () => {
  const at = async (iso: string) => {
    let t = Date.parse(iso);
    const e = await DailyEngine.open({ workspaceId: "t", store: new MemoryStore(), now: () => new Date(t), deviceId: "t" });
    return { e, go: (to: string) => { t = Date.parse(to); } };
  };

  it("keeps the old decision in force until its replacement starts", async () => {
    const { e, go } = await at("2026-12-23T10:00:00");
    const old = await e.record({ kind: "decided", text: "Decided: store sessions in Redis" });
    const next = await e.record({ kind: "decided", text: "Decided: from 1 April sessions move to Postgres", supersedes: old.id });

    let [first] = e.recall("sessions").hits;
    expect(first).toMatchObject({ entryId: old.id, stale: false, supersededBy: next.id });
    expect(e.standing(next.id)).toMatchObject({ now: "later" });
    expect(e.standing(old.id, new Date("2027-04-02T10:00:00"))).toEqual({ now: "replaced", by: next.id });

    // Nothing is written. The day changes, and so does the answer, cache or not.
    go("2027-04-01T00:00:00");
    [first] = e.recall("sessions").hits;
    expect(first).toMatchObject({ entryId: next.id, stale: false });
    expect(e.recall("sessions").hits.find((h) => h.entryId === old.id)).toMatchObject({ stale: true });
  });

  it("stops calling a decision current once its own end date passes, and asks", async () => {
    const { e, go } = await at("2026-12-23T10:00:00");
    const d = await e.record({ kind: "decided", text: "Decided: freeze deploys until 2 January" });
    expect(e.recall("deploys").hits[0]).toMatchObject({ stale: false });
    go("2027-01-02T23:00:00");
    expect(e.standing(d.id)!.now).toBe("holds");
    go("2027-01-03T09:00:00");
    expect(e.recall("deploys").hits[0]).toMatchObject({ entryId: d.id, stale: true });
    expect(e.dueForReconfirm()[0]).toMatchObject({ entryId: d.id, endedAt: expect.any(String) });
    // "Still holds" settles it, without rewriting the decision.
    await e.reconfirm(d.id, "holds");
    expect(e.standing(d.id)).toEqual({ now: "holds" });
    expect(e.recall("deploys").hits[0]).toMatchObject({ stale: false });
    expect(e.dueForReconfirm()).toEqual([]);
  });

  it("doesn't call two decisions a contradiction when they never overlap", async () => {
    const { e } = await at("2026-12-23T10:00:00");
    const old = await e.record({ kind: "decided", text: "Decided: sessions stay in Redis until March" });
    expect(e.clashes("Decided: from April sessions go in Postgres")).toEqual([]);
    expect(e.clashes("Decided: sessions go in Postgres").map((c) => c.entryId)).toEqual([old.id]);
  });

  it("can look ahead as well as back", async () => {
    const { e } = await at("2026-12-23T10:00:00");
    const d = await e.record({ kind: "decided", text: "Decided: from Q2 every service ships an SBOM" });
    expect(e.standing(d.id)!.now).toBe("later");
    expect(e.standing(d.id, new Date("2027-05-01"))!.now).toBe("holds");
    expect(e.dueForReconfirm()).toEqual([]);
    await expect(e.reconfirm(d.id, "holds")).rejects.toThrow(/started/);
  });

  it("reads a revised decision from the day it was revised", async () => {
    const { e, go } = await at("2026-01-10T10:00:00");
    const d = await e.record({ kind: "decided", text: "Decided: keep the beta flag until March" });
    go("2026-12-23T10:00:00");
    expect(e.standing(d.id)!.now).toBe("ended");
    await e.revise(d.id, "Decided: keep the beta flag until March, one more round");
    expect(local((e.standing(d.id) as { until: string }).until)).toBe("2027-03-01");
  });

  it("keeps the first date when only the spelling was fixed", async () => {
    const { e, go } = await at("2026-02-01T10:00:00");
    const d = await e.record({ kind: "decided", text: "We will use Reddis until March" });
    go("2026-05-01T10:00:00");
    await e.revise(d.id, "We will use Redis until March.");
    expect(e.standing(d.id)!.now).toBe("ended");
    await e.revise(d.id, "We will use Postgres until March");
    expect(e.standing(d.id)!.now).toBe("holds");
  });
});

it("a window that starts later this year ends the year after", () => {
  const w = windowOf("Discounts run from October until March", new Date(2027, 1, 10))!;
  expect([local(w.from!), local(w.until!)]).toEqual(["2027-10-01", "2028-03-01"]);
  expect(windowOf("Until March, then from April", new Date(2027, 1, 10))).toBeNull();
  expect(windowOf("Route traffic through 2027 tickets", new Date(2027, 1, 10))).toBeNull();
});
