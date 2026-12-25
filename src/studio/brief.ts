import type { BlockKind, MemoryDocument } from "@/domain/memory/schema";
import { importSource } from "@/import/import-source";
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

export function parseBrief(raw: string, label: string): Brief {
  const result = importSource({ raw, label });
  if (!result.ok) throw new Error(result.errors[0]?.message ?? "Could not read this document.");
  return toBrief(result.value);
}
