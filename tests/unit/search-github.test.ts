import { describe, expect, it } from "vitest";
import { cleanMarkdown, syncRepo, validRepo } from "@/search/github";

function res(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(status === 304 ? null : JSON.stringify(body), { status, headers });
}

const issue = (n: number, updated: string, pr = false) => ({
  number: n, title: `Issue ${n}`, body: `<!-- template -->Body ${n}`, state: "open", html_url: `https://github.com/o/r/issues/${n}`,
  created_at: "2026-01-01T00:00:00Z", updated_at: updated, labels: [{ name: "bug" }], comments: 1, ...(pr ? { pull_request: {} } : {}),
});

describe("GitHub connector", () => {
  it("accepts owner/repo and github.com URLs only", () => {
    expect(validRepo("https://github.com/vercel/next.js")).toBe("vercel/next.js");
    expect(validRepo("vercel/next.js.git")).toBe("vercel/next.js");
    expect(validRepo("not a repo")).toBeNull();
    expect(cleanMarkdown("<!-- x -->hi ![img](a.png)")).toBe("hi");
  });

  it("pages issues, attaches comments, and advances the cursor", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push(`${url} ${(init?.headers as Record<string, string>)["if-none-match"] ?? ""}`.trim());
      if (url.includes("/issues/comments")) return res(200, [{ id: 1, issue_url: "https://api.github.com/repos/o/r/issues/2", body: "Fixed in 16.4.6", updated_at: "2026-02-03T00:00:00Z", author_association: "MEMBER" }]);
      if (url.includes("page=2")) return res(200, [issue(2, "2026-02-02T00:00:00Z", true)], { "x-ratelimit-remaining": "57" });
      return res(200, [issue(1, "2026-02-01T00:00:00Z")], { etag: 'W/"abc"', link: '<https://api.github.com/repos/o/r/issues?page=2>; rel="next"' });
    }) as typeof fetch;

    const r = await syncRepo({ repo: "o/r" }, { fetchImpl });
    expect(r.docs.map((d) => [d.id, d.kind])).toEqual([["o/r#1", "issue"], ["o/r#2", "pr"]]);
    expect(r.docs[1]!.body).toContain("Fixed in 16.4.6");
    expect(r.docs[0]!.body).toBe("Body 1");
    expect(r.cursor).toMatchObject({ repo: "o/r", since: "2026-02-02T00:00:00Z", etag: 'W/"abc"' });
    expect(r.requests).toBe(3);

    // Unchanged repo: one conditional request, 304, nothing re-downloaded.
    const r2 = await syncRepo(r.cursor, { fetchImpl: (async () => res(304, null)) as unknown as typeof fetch });
    expect(r2).toMatchObject({ notModified: true, requests: 1, docs: [] });
    expect(calls[0]).not.toContain("if-none-match");
  });

  it("stops cleanly at the rate limit and keeps what it fetched", async () => {
    let n = 0;
    const fetchImpl = (async () => (n++ === 0
      ? res(200, [issue(1, "2026-02-01T00:00:00Z")], { link: '<https://api.github.com/x?page=2>; rel="next"' })
      : res(403, { message: "rate limit" }, { "x-ratelimit-reset": "1800000000" }))) as unknown as typeof fetch;
    const r = await syncRepo({ repo: "o/r" }, { fetchImpl });
    expect(r.docs).toHaveLength(1);
    expect(r.stoppedBecause).toMatch(/rate limit/i);
    expect(r.stoppedBecause).toMatch(/token/);
  });
});

describe("comments across syncs", () => {
  /** A repo that answers the way GitHub does: filtered by `since`, sorted by update, two to a page. */
  const github = () => {
    const issues = new Map<number, ReturnType<typeof issue>>(), comments: Array<{ id: number; issue_url: string; body: string; updated_at: string; author_association: string }> = [];
    let clock = 0;
    const tick = () => new Date(Date.UTC(2026, 0, 1, 0, clock++)).toISOString();
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      const u = new URL(url), since = u.searchParams.get("since") ?? "", page = Number(u.searchParams.get("page") ?? 1);
      const all = [...(u.pathname.endsWith("/comments") ? comments : issues.values())].filter((x) => x.updated_at >= since).sort((a, b) => (a.updated_at < b.updated_at ? -1 : 1));
      const etag = `"${since}|${JSON.stringify(all).length}"`;
      if ((init?.headers as Record<string, string>)["if-none-match"] === etag) return res(304, null);
      u.searchParams.set("page", String(page + 1));
      return res(200, all.slice((page - 1) * 2, page * 2), { etag, ...(all.length > page * 2 ? { link: `<${u}>; rel="next"` } : {}) });
    }) as typeof fetch;
    return {
      open: (n: number) => issues.set(n, issue(n, tick())),
      touch: (n: number, title?: string) => issues.set(n, { ...issues.get(n)!, ...(title ? { title } : {}), updated_at: tick() }),
      say: (n: number, body: string) => { const at = tick(); comments.push({ id: comments.length + 1, issue_url: `https://api.github.com/repos/o/r/issues/${n}`, body, updated_at: at, author_association: "NONE" }); issues.set(n, { ...issues.get(n)!, updated_at: at }); },
      edit: (id: number, body: string) => { const c = comments[id - 1]!, n = Number(c.issue_url.split("/").pop()); c.body = body; c.updated_at = tick(); issues.set(n, { ...issues.get(n)!, updated_at: c.updated_at }); },
      fetchImpl,
    };
  };
  /** What the workspace does with each sync. */
  const workspace = (fetchImpl: typeof fetch, maxRequests = 50) => {
    const docs = new Map<string, SearchDoc>();
    let cursor: GithubCursor = { repo: "o/r" };
    return {
      docs,
      body: (n: number) => docs.get(`o/r#${n}`)?.body,
      forget: () => { cursor = { repo: "o/r", since: cursor.since!, ...(cursor.etag ? { etag: cursor.etag } : {}) }; for (const [k, d] of docs) { const old = { ...d }; delete old.own; delete old.thread; docs.set(k, old); } },
      sync: async () => { const r = await syncRepo(cursor, { fetchImpl, maxRequests, known: (id) => docs.get(id) }); for (const d of r.docs) docs.set(d.id, d); cursor = r.cursor; return r; },
    };
  };

  it("keeps the answer when the issue changes later", async () => {
    const gh = github(), ws = workspace(gh.fetchImpl);
    gh.open(1); gh.say(1, "Fixed in 16.4.6");
    await ws.sync();
    gh.touch(1, "Login loops [solved]");
    await ws.sync();
    expect(ws.docs.get("o/r#1")!.title).toBe("Login loops [solved]");
    expect(ws.body(1)).toBe("Body 1\n\nFixed in 16.4.6");
    gh.say(1, "Thanks, works"); gh.edit(1, "Fixed in 16.4.7");
    await ws.sync();
    expect(ws.body(1)).toBe("Body 1\n\nFixed in 16.4.7\n\nThanks, works");
  });

  it("reads every comment in the end, however often it runs out of requests", async () => {
    const gh = github(), ws = workspace(gh.fetchImpl, 3);
    for (let n = 1; n <= 7; n++) gh.open(n);
    for (let n = 1; n <= 7; n++) gh.say(n, `Answer ${n}`);
    let syncs = 0;
    while ((await ws.sync()).stoppedBecause) expect(++syncs).toBeLessThan(12);
    for (let n = 1; n <= 7; n++) expect(ws.body(n)).toBe(`Body ${n}\n\nAnswer ${n}`);
    expect(await ws.sync()).toMatchObject({ docs: [] });
    expect(await ws.sync()).toMatchObject({ notModified: true, requests: 1 });
  });

  it("brings back comments lost by syncs from before this was tracked", async () => {
    const gh = github(), ws = workspace(gh.fetchImpl);
    gh.open(1); gh.say(1, "The answer"); gh.open(2);
    await ws.sync();
    ws.docs.set("o/r#1", { ...ws.docs.get("o/r#1")!, body: "Body 1" });
    ws.forget();
    await ws.sync();
    expect(ws.body(1)).toBe("Body 1\n\nThe answer");
  });

  it("keeps long threads within the limit", async () => {
    const gh = github(), ws = workspace(gh.fetchImpl);
    gh.open(1); for (let i = 0; i < 9; i++) gh.say(1, `${i}`.repeat(500));
    await ws.sync(); await ws.sync();
    expect(ws.body(1)!.length).toBeLessThanOrEqual(6000 + 2400 + 2);
    expect(ws.docs.get("o/r#1")!.thread!.length).toBeLessThan(9);
  });
});

it.each([
  ["https://github.com/vercel/next.js/issues/12?x=1", "vercel/next.js"], ["github.com/a/b", "a/b"], ["https://www.github.com/a/b/", "a/b"], ["https://github.com/a/b.git", "a/b"],
  ["https://github.com/a/b#readme", "a/b"], ["a/b/c", null], ["https://gitlab.com/a/b", null], ["https://github.com/a", null],
])("reads the repo from %s", (text, repo) => expect(validRepo(text)).toBe(repo));

import type { SearchDoc } from "@/search/engine";
import type { GithubCursor } from "@/search/github";
import { dequantize, quantize, vectorKey } from "@/search/store";

describe("vector cache", () => {
  it("int8 round-trips within a step, and keys change with content or model", () => {
    const v = Float32Array.from([0.5, -0.25, 0.125, -1]);
    const back = dequantize(quantize(v));
    for (let i = 0; i < v.length; i++) expect(Math.abs(back[i]! - v[i]!)).toBeLessThan(1 / 127 + 1e-6);
    expect(vectorKey("m@q8", "a", "x")).not.toBe(vectorKey("m@q8", "a", "y"));
    expect(vectorKey("m@q8", "a", "x")).not.toBe(vectorKey("m2@q8", "a", "x"));
  });
});
