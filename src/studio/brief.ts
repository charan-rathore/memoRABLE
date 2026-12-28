import type { BlockKind, MemoryDocument } from "@/domain/memory/schema";
import { importSource } from "@/import/import-source";
import { read, topicOf, type Item } from "@/reader/read";
import { isNotApplicableBlock } from "@/understanding/projection-profiles";

export const example = `# Alpine restoration
Above the tree line, volunteers brought three damaged trails back to life.

## Signals
- Native seedlings: 12,840
- Trail restored: 18 km
- Volunteers: 216

## Decisions
- Keep the upper trail closed until the new roots take hold.

## Risks
- An early frost could damage the youngest trees.

## Actions
- Maya will check the north ridge on October 12.`;

export interface Point {
  kind: BlockKind;
  label: string;
  text: string;
  locator: string;
  excerpt: string;
}

export interface Brief {
  title: string;
  label: string;
  type: string;
  warnings: string[];
  points: Point[];
}

const join = (...parts: (string | number | undefined)[]) =>
  parts.filter((x) => x !== undefined && x !== "").join(" · ");

// Keep the parser's status, negation and qualifiers. Never manufacture a quote
// from a generated statement. Evidence is explicitly the source block.
export function toBrief(doc: MemoryDocument): Brief {
  const points: Point[] = [];
  const seen = new Set<string>();
  for (const block of doc.blocks) {
    if (isNotApplicableBlock(block)) continue;
    const { kind, provenance, payload } = block;
    const add = (text: string, label = block.title) => {
      text = text.trim();
      const key = kind + "|" + label + "|" + text.replace(/\s+/g, " ").toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      points.push({ kind, text, label, locator: provenance.locator, excerpt: provenance.excerpt });
    };
    if ("summary" in payload) {
      // If the first paragraph is verbatim, keep it separate from inferred tasks.
      const intro = provenance.excerpt.trim();
      const overview = intro && payload.summary.startsWith(intro) ? intro : payload.summary;
      add(overview.replace(/(?<=[.!?]) Outstanding work \([^)]+\): .+$/, ""), "Overview");
      continue;
    }
    for (const entry of payload.entries) {
      const section = entry.facet ?? block.title;
      if ("label" in entry) {
        add(join(entry.label, entry.value, entry.delta, entry.implication), entry.claimKind === "hypothesis" ? "Hypothesis" : section);
      } else if ("risk" in entry) {
        add(join(entry.risk, entry.because, entry.consequence, entry.mitigation), join(section, entry.severity));
      } else if ("task" in entry) {
        const parent = join(entry.task, entry.owner, entry.due);
        add(parent, join(section, entry.status));
        for (const detail of entry.details ?? []) add(join(parent, detail), join(section, entry.status));
      } else if ("date" in entry) {
        const parent = join(entry.date, entry.title);
        add(parent, join(section, entry.state));
        for (const detail of entry.details ?? []) add(join(parent, detail), join(section, entry.state));
      } else {
        add(join(entry.text, entry.because), join(section, entry.status, entry.commitment));
      }
    }
  }
  if (!points.length) throw new Error("No usable passages found. Try pasting a paragraph from the document.");
  return {
    title: doc.title, label: doc.sourceLabel, type: doc.archetype?.label ?? "Document",
    warnings: doc.warnings.map((warning) => warning.message), points,
  };
}

const SECTION: Record<Item["kind"], { kind: BlockKind; label: string }> = {
  number: { kind: "signals", label: "Numbers" }, decision: { kind: "decisions", label: "Decisions" }, task: { kind: "actions", label: "To do" }, risk: { kind: "risks", label: "Risks" },
  date: { kind: "timeline", label: "Dates" }, question: { kind: "decisions", label: "Open questions" }, reason: { kind: "snapshot", label: "Why" }, detail: { kind: "snapshot", label: "Details" },
};
const KIND: Record<string, string> = { invoice: "Invoice", "meeting notes": "Meeting notes", "incident report": "Incident report", email: "Email", proposal: "Proposal", report: "Report", notes: "Notes" };

/** What one item says on a card: its own words, with the name, date or reason that goes with it. */
export function wording(i: Item): string {
  if (i.kind === "number" && i.label) return i.label + " · " + i.text.slice(i.text.indexOf(i.label) + i.label.length).replace(/^\s*[:=·–—-]?\s*/, "");
  if (i.kind === "date" && i.when && !i.text.includes(i.when)) return join(i.when, i.text);
  if (i.kind === "task" && i.owner && !new RegExp("^" + i.owner.split(" ")[0], "i").test(i.text)) return i.owner + ": " + i.text;
  if (i.status === "rejected") return join(i.text, i.why);
  return i.text;
}

/** Plain text and Markdown go through the reader (src/reader), which keeps the author's words and knows every line. */
export function parseBrief(raw: string, label: string): Brief {
  const result = importSource({ raw, label });
  if (!result.ok) throw new Error(result.errors[0]?.message ?? "Could not read this document.");
  if (raw.trimStart().startsWith("{")) return toBrief(result.value);
  const reading = read(raw), lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const quote = (from: number, to: number) => lines.slice(from - 1, to).join("\n").trim(), at = (from: number, to: number) => (from === to ? `line ${from}` : `lines ${from}–${to}`);
  const useful = reading.items.filter((i) => i.kind !== "detail"), points: Point[] = [];
  if (reading.summary) points.push({ kind: "snapshot", label: "Overview", text: reading.summary.text, locator: at(reading.summary.from, reading.summary.to), excerpt: quote(reading.summary.from, reading.summary.to) });
  for (const i of useful.length ? useful : reading.items) {
    if (reading.summary && i.kind === "reason" && reading.summary.text.includes(i.text)) continue;
    const { kind, label: name } = SECTION[i.kind], state = i.status === "rejected" ? "turned down" : i.status === "proposed" ? "proposed" : i.done ? "done" : "";
    // A heading of the document's own (an employer, a product) says more than the name of the kind.
    const own = i.section && i.section !== reading.title && !topicOf(i.section) && i.kind !== "question" ? i.section : name;
    points.push({ kind, label: join(own, state), text: wording(i), locator: join(i.section, at(i.from, i.to)), excerpt: quote(i.from, i.to) });
  }
  if (!points.length) return toBrief(result.value);
  return { title: reading.title === "Untitled" ? result.value.title : reading.title, label, type: KIND[reading.kind]!, warnings: result.value.warnings.map((w) => w.message), points };
}
