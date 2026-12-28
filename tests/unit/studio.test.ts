import { afterEach, describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { example, parseBrief } from "@/studio/brief";
import { defaults, recipeSchema, selectPoints, themes } from "@/studio/design";
import { workbook } from "@/studio/sheet";
import { emailHtml } from "@/studio/publish";
import { createDraft, mime } from "@/studio/gmail";
import { POST } from "@/app/api/gmail/token/route";

const brief = parseBrief(example, "private-example.md");
const hostile = { ...brief.points[0]!, text: '=1+1 <img src="https://example.com"> & 雪', excerpt: "secret evidence" };

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("document studio", () => {
  it("keeps the intro and later task separate and includes evidence", () => {
    expect(brief.title).toBe("Alpine restoration");
    expect(brief.points[0]?.text).toBe("Above the tree line, volunteers brought three damaged trails back to life.");
    expect(brief.points.filter((p) => p.text.includes("Maya"))).toHaveLength(1);
    expect(brief.points.find((p) => p.text.includes("12,840"))?.excerpt).toContain("Native seedlings");
    expect(brief.points.every((p) => p.locator)).toBe(true);
  });
  it("chooses a diverse digest, and preserves the actual numbers when focusing", () => {
    const choose = (focus: typeof defaults.focus) => selectPoints(brief.points, { ...defaults, focus }).map((i) => brief.points[i]!);
    expect(choose("digest").map((p) => p.kind)).toEqual(["snapshot", "signals", "decisions", "actions", "risks"]);
    expect(choose("numbers").slice(0, 3).map((p) => p.text)).toEqual(["Native seedlings · 12,840", "Trail restored · 18 km", "Volunteers · 216"]);
    expect(choose("delivery")[0]?.text).toContain("Maya");
    expect(selectPoints([hostile],defaults)).toEqual([0]);
  });
  it("prioritizes a measured value over a descriptive signal or a ticket number", () => {
    const rows = ["Qualitative feedback", "Related issue · PSTD-5922", "Time saved · 70% reduction"].map(
      (text) => ({...hostile, kind: "signals" as const, text}),
    );
    expect(selectPoints(rows, { ...defaults, focus:"numbers", count:1 })).toEqual([2]);
    expect(selectPoints(rows, { ...defaults, count:1 })).toEqual([2]);
  });
  it.each(["", "x\u0000a", "{oops", "a".repeat(1048577)])("rejects malformed or oversized input %#", (raw) => {
    expect(() => parseBrief(raw, "input.txt")).toThrow();
  });
  it("only allows whitelisted agent preferences, no raw content or active code", () => {
    expect(recipeSchema.parse(defaults)).toEqual(defaults);
    for (const patch of [{ theme: "javascript:bad" }, { html: "bad" }, { count: 1.5 }, { count: 0 }, { count: 13 }, { body: "secret" }, { version: 2 }]) {
      expect(recipeSchema.safeParse({ ...defaults, ...patch }).success).toBe(false);
    }
  });
  it("escapes email text and excludes evidence and filenames", () => {
    const mail = emailHtml("<link>", [hostile], themes.alpine);
    expect(mail).toContain("&lt;img");
    expect(mail).not.toMatch(/<link>|<img|secret evidence|private-example/);
  });
  it("writes real zipped OOXML with safe strings, frozen headings and filtering", async () => {
    const file = workbook("Snow 🌨", [hostile], themes.orbit);
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()));
    const sheet = strFromU8(zip["xl/worksheets/sheet1.xml"]!);
    expect(sheet).toContain("=1+1 &lt;img");
    expect(sheet).toContain("Snow 🌨");
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('autoFilter ref="A2:D3"');
    expect(sheet).not.toMatch(/<f>|secret evidence|private-example/);
  });
});

describe("Gmail draft boundary", () => {
  it("folds Unicode subjects, strips newlines and preserves the body", () => {
    const [headers,body] = mime("雪🌻".repeat(40) + "\r\nBcc: bad", "Café 🌻").split("\r\n\r\n");
    expect(headers).not.toContain("Bcc:");
    expect(headers!.split("\r\n").every((s) => s.length <= 78)).toBe(true);
    expect(Buffer.from(body!, "base64").toString()).toBe("Café 🌻");
  });
  it("only creates an unaddressed draft and does not retry an uncertain failure", async () => {
    const mock = vi.fn().mockResolvedValueOnce(Response.json({ id: "sample" })).mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", mock);
    await createDraft("temp", "Update", "hello");
    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe("https://gmail.googleapis.com/gmail/v1/users/me/drafts");
    const raw = JSON.parse(init.body).message.raw;
    expect(raw).toMatch(/^[a-zA-Z0-9_-]+$/);
    expect(Buffer.from(raw, "base64url").toString()).toBe(mime("Update","hello"));
    await expect(createDraft("temp", "Update", "hello")).rejects.toThrow();
    expect(mock).toHaveBeenCalledTimes(2);
  });
  it("only exchanges an origin-checked authorization code and PKCE verifier", async () => {
    const origin = "https://example.test";
    vi.stubEnv("GMAIL_ORIGIN",origin);
    vi.stubEnv("NEXT_PUBLIC_GMAIL_CLIENT_ID","id");
    vi.stubEnv("GMAIL_CLIENT_SECRET","private");
    const mock = vi.fn().mockResolvedValue(Response.json({ scope:"https://www.googleapis.com/auth/gmail.compose", access_token:"short", refresh_token:"long" }));
    vi.stubGlobal("fetch",mock);
    const post = (from: string, extra = {}) => POST(new Request(origin+"/api/gmail/token", {
      method:"POST", headers: { origin:from,"content-type":"application/json" },
      body:JSON.stringify({code:"auth",verifier:"v".repeat(43),...extra}),
    }));
    expect((await post("https://elsewhere.test")).status).toBe(403);
    expect((await post(origin,{html:"unwanted"})).status).toBe(400);
    expect(mock).not.toHaveBeenCalled();
    const res = await post(origin);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({token:"short"});
    expect(mock.mock.calls[0]![1].body.get("code_verifier")).toBe("v".repeat(43));
  });
});

describe("Gmail opt-in flow", () => {
  it("keeps the message out of authentication and binds the grant to its browser session", async () => {
    vi.stubEnv("NEXT_PUBLIC_GMAIL_CLIENT_ID", "test.apps.googleusercontent.com");
    vi.resetModules();
    const { authorizeAndDraft } = await import("@/studio/gmail");
    const origin = "https://studio.example";
    vi.stubGlobal("location", { origin });
    let auth: URL | undefined;
    vi.stubGlobal("window", { isSecureContext:true, open:(url:string) => {
      auth = new URL(url);
      const channel = new BroadcastChannel("studio-" + auth.searchParams.get("state"));
      channel.postMessage("demo-code");
      channel.close();
    }});
    const requests = vi.fn()
      .mockResolvedValueOnce(Response.json({ token:"short-lived" }))
      .mockResolvedValueOnce(Response.json({ id:"draft" }));
    vi.stubGlobal("fetch",requests);
    await authorizeAndDraft("Sensitive title", "<b>private</b>", new AbortController().signal);
    expect(auth?.origin).toBe("https://accounts.google.com");
    expect(auth?.href).not.toMatch(/Sensitive|private/);
    expect(auth?.searchParams.get("redirect_uri")).toBe(origin+"/gmail/callback");
    expect(requests).toHaveBeenCalledTimes(2);
    const [path, init] = requests.mock.calls[0]!;
    expect(path).toBe("/api/gmail/token");
    const exchange = JSON.parse(init.body);
    expect(exchange).toEqual({ code:"demo-code", verifier:expect.any(String) });
    const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(exchange.verifier));
    expect(auth?.searchParams.get("code_challenge")).toBe(Buffer.from(digest).toString("base64url"));
    expect(requests.mock.calls[1]![1].headers.Authorization).toBe("Bearer short-lived");
  });
});

it("keeps quantified accomplishments under their parent employment block", async () => {
  const { readFileSync } = await import("node:fs");
  const resume = parseBrief(readFileSync("tests/fixtures/archetypes/resume-subheadings.md", "utf8"), "resume.md");
  for (const metric of ["22%", "30%", "45%"]) {
    const point = resume.points.find((p) => p.text.includes(metric));
    expect(point?.locator).toBeTruthy();
    expect(`${point?.label} ${point?.text}`).toMatch(/Acme Analytics|Teaching Assistant/);
  }
});
