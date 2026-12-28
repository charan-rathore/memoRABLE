import { readFileSync } from "node:fs";
export type Found = { kind: string; text: string; owner?: string };
type Gold = [kind: string, words: string, owner?: string];
const DIR = "tests/fixtures/reader/";
export const labels = JSON.parse(readFileSync(DIR + "expected.json", "utf8")) as { seen: string[]; unseen: string[]; fresh: string[]; expected: Record<string, Gold[]> };
export const documentNamed = (name: string) => readFileSync(`${DIR}${name}.md`, "utf8");
/** Finds each labelled item once. Anything found that nobody labelled counts against it, except plain details. */
export function score(names: string[], reader: (text: string) => Found[]) {
  let right = 0, wanted = 0, given = 0; const missed: string[] = [], extra: string[] = [];
  for (const name of names) {
    const found = reader(documentNamed(name)).filter((f) => f.kind !== "detail"), used = new Set<Found>(), gold = labels.expected[name]!;
    wanted += gold.length; given += found.length;
    for (const [kind, words, owner] of gold) {
      const hit = found.find((f) => !used.has(f) && f.kind === kind && f.text.toLowerCase().includes(words.toLowerCase()) && (!owner || f.owner === owner));
      if (hit) { used.add(hit); right++; } else missed.push(`${name}: ${kind} “${words}”${owner ? " @" + owner : ""}`);
    }
    for (const f of found) if (!used.has(f)) extra.push(`${name}: ${f.kind} “${f.text}”${f.owner ? " @" + f.owner : ""}`);
  }
  return { found: right / wanted, correct: given ? right / given : 0, right, wanted, given, missed, extra };
}
