/**
 * The Today composer's unsaved text, kept on this device so a reload, a
 * navigation or a crash does not lose it.
 *
 * Several tabs share one slot. Each write carries a revision, and a tab may
 * only write over the revision it last read or wrote (compare-and-set). A tab
 * that slept through another tab's edit therefore cannot save its stale copy
 * over the newer one: the write is refused and the tab is told.
 */

export const DRAFT_KEY = "memorable.today.draft";

export type Draft = { text: string; rev: number; at: number; saved?: string };

type Slot = Pick<Storage, "getItem" | "setItem">;

function slot(): Slot | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // storage disabled: reading the property itself throws
  }
}

export function readDraft(key = DRAFT_KEY, s: Slot | null = slot()): Draft | null {
  try {
    const raw = s?.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<Draft>;
    if (typeof d.text !== "string" || typeof d.rev !== "number") return null;
    return { text: d.text, rev: d.rev, at: typeof d.at === "number" ? d.at : 0, ...(typeof d.saved === "string" ? { saved: d.saved } : {}) };
  } catch {
    return null;
  }
}

/**
 * A short, stable fingerprint of one submitted entry: kind, text and the
 * sources attached to it. Two tabs that mean the same entry agree on this;
 * the same text filed under a different kind or with different sources does
 * not, so it is not mistaken for a duplicate.
 */
export function draftId(kind: string, text: string, sourceIds: string[] = []): string {
  const input = `${kind}\u0000${text}\u0000${sourceIds.join("\u0001")}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export type WriteResult =
  | { ok: true; rev: number }
  | { ok: false; reason: "newer"; newer: Draft }
  | { ok: false; reason: "unavailable" };

/**
 * Write `text` if the stored draft is still at `baseRev`. An empty `text`
 * clears the draft, under the same rule. `force` writes over a newer revision
 * and is only for when the person has chosen to keep this tab's copy.
 * `saved` records a fingerprint of the entry a clear committed, so another tab
 * holding that same entry can tell it was already saved rather than save it a
 * second time. It is a fingerprint, not the text: the slot must not keep a copy
 * of an entry the person may later delete.
 */
export function writeDraft(text: string, baseRev: number, opts: { key?: string; force?: boolean; now?: number; saved?: string } = {}, s: Slot | null = slot()): WriteResult {
  const key = opts.key ?? DRAFT_KEY;
  if (!s) return { ok: false, reason: "unavailable" };
  const current = readDraft(key, s);
  const currentRev = current?.rev ?? 0;
  if (!opts.force && currentRev > baseRev) return { ok: false, reason: "newer", newer: current! };
  const rev = Math.max(currentRev, baseRev) + 1;
  const stored = text.trim() === "" ? "" : text;
  try {
    // A cleared draft is kept as an empty revision, not removed: revisions
    // only grow, so a stale tab can never count up to a newer one's number.
    s.setItem(key, JSON.stringify({ text: stored, rev, at: opts.now ?? Date.now(), ...(stored === "" && opts.saved ? { saved: opts.saved } : {}) } satisfies Draft));
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  // Read it back. Two tabs can pass the check above at the same revision and
  // both write; the loser would otherwise believe its text was kept while the
  // other tab's write is what is stored. Reporting that as a conflict turns a
  // silent loss into the same "another tab changed this" choice as any other.
  const after = readDraft(key, s);
  if (after && after.rev === rev && after.text !== stored) {
    return { ok: false, reason: "newer", newer: after };
  }
  return { ok: true, rev };
}
