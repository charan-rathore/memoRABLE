import { describe, expect, it } from "vitest";
import { highlight } from "@/components/today/compose";
import { DailyEngine } from "@/daily/engine";
import { tokenize } from "@/daily/lexical";
import { review } from "@/daily/review";
import { MemoryStore } from "@/daily/store";
import { analyze } from "@/search/analyze";

const open = (now?: () => Date) => DailyEngine.open({ workspaceId: "w", store: new MemoryStore(), ...(now ? { now } : {}) });

describe("notes in any language", () => {
  it.each([
    ["Hindi", "सेशन अब रेडिस में रहेंगे", "रेडिस"],
    ["Hindi, joined two ways", "यह क्\u200dया है", "क्या"],
    ["Hinglish", "Decided: cache ko Redis mein रखना है", "रखना"],
    ["French", "Le café du déploiement est cassé", "cafe"],
    ["accents typed two ways", "Déploiement du cafe\u0301", "café"],
    ["German", "Schlüssel liegen in Zürich", "zürich"],
    ["Russian", "Сессии храним в базе", "храним"],
    ["Arabic", "نحفظ الجلسات في قاعدة البيانات", "الجلسات"],
    ["Japanese", "セッションは全部データベースに保存する", "データベース"],
    ["Chinese", "会话保存在数据库里", "数据库"],
    ["Korean", "세션은 데이터베이스에 저장", "저장"],
    ["Thai", "เก็บเซสชันในฐานข้อมูล", "ฐานข้อมูล"],
  ])("finds a note in %s", async (_, note, query) => {
    const e = await open();
    await e.record({ kind: "learned", text: "Learned: something else, 別の話, और कुछ" });
    const made = await e.record({ kind: "learned", text: note });
    expect(e.recall(query).hits[0]?.entryId).toBe(made.id);
    expect(highlight(note, e.recall(query).hits[0]!.matched).some((r) => r.hit)).toBe(true);
  });

  it("marks only the characters that matched where words aren't spaced", () => {
    expect(highlight("会话保存在数据库里", tokenize("数据库"))).toEqual([{ t: "会话保存在", hit: false }, { t: "数据库", hit: true }, { t: "里", hit: false }]);
  });

  it("leaves English and code the way they were", () => {
    expect(tokenize("Decided: caching keys in Redis #a1b2c3")).toEqual(["decid", "cach", "keys", "redi", "#a1b2c3"]);
    expect(analyze("ERR_REQUIRE_ESM in fs.readFileSync at next@16.4.5")).toEqual(["err_require_esm", "err", "requir", "esm", "fs.readfilesync", "fs", "read", "fil", "sync", "16.4.5", "next"]);
    expect(highlight("Redis caches", ["cach"])).toEqual([{ t: "Redis ", hit: false }, { t: "caches", hit: true }]);
  });

  it("searches issues written in other languages", () => {
    expect(analyze("登录失败 after upgrade")).toEqual(["登录", "录失", "失败", "upgrad"]);
    expect(analyze("Fehler beim Öffnen")).toContain("offnen");
  });
});

it("counts an entry on the writer's day, not the UTC one", async () => {
  // 1 am local time, whatever zone the tests run in, and 11 pm the same day.
  for (const hour of [1, 23]) {
    const at = new Date(2026, 11, 25, hour), e = await open(() => at);
    await e.record({ kind: "learned", text: "Learned: late work" });
    const { days } = review(e.workspace, [], 7, at);
    expect(days.at(-1)).toMatchObject({ day: "2026-12-25", counts: { learned: 1 } });
    expect(days[0]!.day).toBe("2026-12-19");
  }
});

it("finds a one-character word between kana", () => {
  expect(tokenize("猫が好き")).toContain("猫");
  expect(tokenize("毎朝薬を飲む")).not.toContain("薬");
});
