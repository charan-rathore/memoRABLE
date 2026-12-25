import type { Standing } from "@/daily/validity";
import { stem } from "@/daily/lexical";
import { tokenize } from "@/daily/lexical";
import type { EntryKind } from "@/daily/types";

/** Kind follows how the line starts, until the person picks one. */
export function detectKind(text: string): EntryKind | null {
  const t = text.trimStart().toLowerCase();
  if (/^(decided|decision|approved|agreed|going with|we will|we'll|propose|proposal|should we|open question)\b/.test(t)) return "decided";
  if (/^(learned|learnt|til\b|noticed|found that|turns out)/.test(t)) return "learned";
  if (/^(?:(?:todo|to do|task|need to|follow up|remember to)\b|next:)/.test(t)) return "task";
  if (/^(worked on|built|fixed|shipped|wrote|refactored|profiled|did)\b/.test(t)) return "worked";
  return null;
}

/** "Replaces #a1b2c3" / "supersedes #a1b2c3" links a new decision to the one it replaces. */
export function parseReplaces(text: string): string | null {
  return /\b(?:replaces|supersedes)\s+#([a-z0-9]{6})\b/i.exec(text)?.[1]?.toLowerCase() ?? null;
}

/** Split text into runs, marking words whose stem was matched by recall. */
export function highlight(text: string, matched: string[]): Array<{ t: string; hit: boolean }> {
  if (!matched.length) return [{ t: text, hit: false }];
  const set = new Set(matched);
  const out: Array<{ t: string; hit: boolean }> = [];
  const add = (t: string, hit: boolean) => {
    const last = out.at(-1);
    if (last && last.hit === hit) last.t += t; else out.push({ t, hit });
  };
  for (const part of text.split(/([\p{L}\p{M}\p{N}\u200c\u200d]+)/u)) {
    if (!part) continue;
    const terms = tokenize(part);
    if (terms.length < 2) { add(part, !!terms[0] && set.has(terms[0])); continue; }
    // Words without spaces are matched by pairs of characters: mark the pairs that matched.
    const chars = [...part], on = new Set<number>();
    chars.forEach((c, k) => { if (set.has(tokenize(c + (chars[k + 1] ?? ""))[0] ?? "")) { on.add(k); on.add(k + 1); } });
    chars.forEach((c, k) => add(c, on.has(k)));
  }
  return out;
}

export const KIND_LABEL: Record<EntryKind, string> = { worked: "Worked on", learned: "Learned", decided: "Decided", task: "Task" };

export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function dayLabel(key: string, now = new Date()): string {
  const today = dayKey(now.toISOString());
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (key === today) return "Today";
  if (key === dayKey(y.toISOString())) return "Yesterday";
  const [yy, mm, dd] = key.split("-").map(Number);
  return new Date(yy!, mm! - 1, dd!).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}

const shortDay = (d: Date, now: Date) =>
  d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });

/**
 * When a decision applies, in a few words: "From 1 Apr", "Until 28 Feb",
 * "Until 31 Mar, then #k2m4p1", "Ended 28 Feb". Null when it simply holds.
 * Ends are stored as the first moment it no longer applies, so the day shown
 * is the last one it did.
 */
export function whenLabel(s: { startsAt?: string; endsAt?: string; endedAt?: string; then?: string }, now = new Date()): string | null {
  const last = (iso: string) => { const d = new Date(iso); d.setDate(d.getDate() - 1); return shortDay(d, now); };
  if (s.startsAt) return `From ${shortDay(new Date(s.startsAt), now)}`;
  if (s.endedAt) return `Ended ${last(s.endedAt)}`;
  if (s.endsAt) return `Until ${last(s.endsAt)}${s.then ? `, then #${s.then}` : ""}`;
  return null;
}

/** The same, from where a decision stands. */
export function whenOf(s: Standing | undefined, then?: string, now = new Date()): string | null {
  if (!s) return null;
  if (s.now === "later") return whenLabel({ startsAt: s.from }, now);
  if (s.now === "ended") return whenLabel({ endedAt: s.at }, now);
  if (s.now === "holds" && s.until) return whenLabel({ endsAt: s.until, ...(then && s.by ? { then } : {}) }, now);
  return null;
}

export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

export function formatMs(ms: number): string {
  if (ms < 0.01) return "<0.01 ms";
  if (ms < 1) return `${ms.toFixed(2)} ms`;
  if (ms < 100) return `${ms.toFixed(1)} ms`;
  return `${Math.round(ms)} ms`;
}
