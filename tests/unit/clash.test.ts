import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clashBetween, clashesWith, type Clash } from "@/daily/clash";
import { DailyEngine } from "@/daily/engine";
import { MemoryStore } from "@/daily/store";

type Pair = { earlier: string; later: string; replaces: boolean; split: "dev" | "holdout" };
const { pairs } = JSON.parse(readFileSync("bench/clash/pairs.json", "utf8")) as { pairs: Pair[] };
type Log = { source: string; decisions: Array<{ n: number; title: string; status: string; by: number | null }> };
const { logs } = JSON.parse(readFileSync("bench/clash/real-logs.json", "utf8")) as { logs: Log[] };

const open = () => DailyEngine.open({ workspaceId: "t", store: new MemoryStore() });

describe("bench/clash", () => {
  it("tells a changed decision from a new one, on the written pairs", () => {
    for (const split of ["dev", "holdout"] as const) {
      // A contradiction, that is. Asking about a shared subject is a softer question, scored on the real logs below.
      const says = (p: Pair) => { const c = clashBetween(p.earlier, p.later); return !!c && c.kind !== "subject"; };
      const wrong = pairs.filter((p) => p.split === split && says(p) !== p.replaces);
      expect(wrong.map((p) => `${p.earlier} | ${p.later}`)).toEqual([]);
    }
  });

  /** Replay each real log in order. Every new decision may ask about one earlier one, as the composer does. */
  it("asks about the right decision in real decision logs, and rarely about a wrong one", async () => {
    let added = 0, asked = 0, right = 0, replaced = 0, hardWrong = 0;
    const report: string[] = [];
    for (const log of logs) {
      const e = await open(), ids = new Map<number, string>(), titles = new Map(log.decisions.map((d) => [d.n, d.title]));
      for (const d of log.decisions) {
        const olds = log.decisions.filter((x) => x.by === d.n).map((x) => x.n);
        const [c] = clashesWith(e.workspace, d.title);
        added++; if (olds.length) replaced++;
        const about = c && [...ids].find(([, id]) => id === c.entryId)![0];
        if (c) { asked++; const ok = olds.includes(about!); if (ok) right++; else if (c.kind !== "subject") hardWrong++; report.push(`${ok ? "right" : "wrong"} (${c.kind}): ${titles.get(about!)} | ${d.title}`); }
        else if (olds.length) report.push(`missed: ${titles.get(olds[0]!)} | ${d.title}`);
        ids.set(d.n, (await e.record({ kind: "decided", text: d.title })).id);
        for (const o of olds) if (ids.has(o)) await e.supersede(ids.get(o)!, ids.get(d.n)!);
      }
    }
    if (process.env.VERBOSE) console.log({ added, replaced, asked, right, hardWrong }, "\n" + report.join("\n"));
    expect({ added, replaced }).toEqual({ added: 144, replaced: 10 });
    expect(right).toBeGreaterThanOrEqual(6);
    expect(asked).toBeLessThanOrEqual(21);
    // "These can't both be true" is a strong thing to say. It has never been wrong here.
    expect(hardWrong).toBe(0);
  });
});

describe("clashBetween", () => {
  it.each([
    ["Use Redis for sessions", "Don't use Redis for sessions", "redis", "no redis"],
    ["Don't use Redis for sessions", "Use Redis for sessions", "no redis", "redis"],
    ["Never commit to main directly", "Commit to main directly for hotfixes", "no commit", "commit"],
    ["We won't support IE11", "We support IE11", "no ie11", "ie11"],
    ["Free plan has 1,000 requests", "Free plan has 5,000 requests", "1000 requests", "5000 requests"],
    ["Uploads are limited to 10 MB", "Uploads are limited to 1,000 MB", "10 mb", "1000 mb"],
    ["Pin React to v18", "Pin React to v19", "18", "19"],
    ["Pin React to 18.2.0", "Pin React to 18.3.1", "18.2.0", "18.3.1"],
    ["Python 3.1 is the minimum", "Python 3.10 is the minimum", "3.1", "3.10"],
    ["Two reviewers per PR", "One reviewer per PR", "2 reviewers", "1 reviewer"],
  ])("%s / %s", (earlier, later, was, now) => expect(clashBetween(earlier, later)).toMatchObject({ was, now }));

  it.each([
    ["Cache pages in Redis", "Don't use Redis for sessions"], ["Don't use Redis for sessions", "Cache pages in Redis"],
    ["Don't deploy on Fridays", "Deploy docs on every merge"], ["Never log passwords", "Log request ids"], ["Don't retry payments", "Retry webhooks 5 times"],
    ["Avoid class components in React", "Use React for the dashboard"], ["One database per tenant", "One repo per service"],
    ["Uploads are limited to 1 GB", "Uploads are limited to 1,000 MB"], ["Don't use Redis for sessions", "Don't use Redis for sessions or queues"],
  ])("both can hold: %s / %s", (earlier, later) => { const c = clashBetween(earlier, later); expect(c && c.kind !== "subject").toBeFalsy(); });
});

describe("clashesWith", () => {
  it("asks about decisions in force only, and never replaces one by itself", async () => {
    const e = await open();
    const old = await e.record({ kind: "decided", text: "Decided: store sessions in Redis" });
    await e.record({ kind: "learned", text: "Learned: Redis evicts sessions when memory is full" });
    const next = "Decided: sessions move to Postgres";
    expect(e.clashes(next)).toEqual([expect.objectContaining({ entryId: old.id, kind: "rival", was: "redis", now: "postgres" })]);
    const now = await e.record({ kind: "decided", text: next });
    expect(e.entry(old.id)!.supersededBy).toBeUndefined();
    await e.supersede(old.id, now.id);
    expect(e.clashes("Decided: sessions go in MySQL").map((c) => c.entryId)).toEqual([now.id]);
  });
  it("puts a contradiction before a shared subject", async () => {
    const e = await open();
    const value = await e.record({ kind: "decided", text: "Decided: request timeout is 5 seconds" });
    await e.record({ kind: "decided", text: "Decided: request timeout errors go to the on-call channel" });
    expect((e.clashes("Decided: request timeout is 30 seconds") as Clash[])[0]).toMatchObject({ entryId: value.id, kind: "value" });
  });
  it("reads a revised decision again instead of answering from the old wording", async () => {
    const e = await open();
    const d = await e.record({ kind: "decided", text: "Decided: store sessions in Redis" });
    const draft = "Decided: sessions move to Postgres";
    expect(e.clashes(draft)).toHaveLength(1);
    await e.revise(d.id, "Decided: store sessions in Postgres");
    expect(e.clashes(draft).filter((c) => c.kind === "rival")).toEqual([]);
    await e.revise(d.id, "Decided: store sessions in MySQL");
    expect(e.clashes(draft)[0]).toMatchObject({ was: "mysql", now: "postgres" });
  });
});

describe("everyday words that are also product names", () => {
  it.each([
    ["Logs go to S3", "Logs service in Python"], ["Keep the rest of the API private", "API uses GraphQL"],
    ["Render charts on the server", "Charts hosted on Vercel"], ["Swift reply to support emails", "Support emails app in Flutter"],
    ["Error logs kept for 30 days", "Debug logs kept for 7 days"],
  ])("%s / %s", (a, b) => { expect(clashBetween(a, b)).toBeNull(); });
  it.each([
    ["Write the worker in Go", "Write the worker in Rust"], ["Host the site on Render", "Host the site on Vercel"],
    ["API stays REST", "API stays GraphQL"], ["Log level is info", "Log level is debug"], ["Go for the worker", "Rust for the worker"],
  ])("%s / %s", (a, b) => { expect(clashBetween(a, b)?.kind).toBe("rival"); });
});
