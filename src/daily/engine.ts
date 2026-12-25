import { clashesWith, type Clash } from "./clash";
import { DESIRED_RETENTION, dueOf, intervalDays, review as fsrsReview, type Grade } from "./fsrs";
import { apply, createsReplacementCycle, handleOf, project, projectAsOf, RECONFIRM_KINDS } from "./projection";
import { rankNext, type PlanCandidate } from "./planner";
import { Recall, type RecallHit, type RecallResult } from "./recall";
import { review, type Review } from "./review";
import type { EventStore } from "./store";
import { standing, type Standing } from "./validity";
import {
  DAILY_SCHEMA, type DailyEvent, type DailyEventBody, type DecisionStatus, type Entry, type EntryKind,
  type Receipt, type TaskState, type WorkspaceState,
} from "./types";

export interface EngineOptions {
  workspaceId: string;
  store: EventStore;
  now?: () => Date;
  /** High-resolution timer for receipts. */
  timer?: () => number;
  deviceId?: string;
  /** Keep at most this many receipts in memory. */
  receiptLimit?: number;
}

export interface RecallWithLinks extends RecallResult {
  /** Entries reached by one explicit link (#handle) from a hit. Not scored by BM25. */
  linked: Array<{ entryId: string; from: string }>;
}

const HANDLE_RE = /#([a-z0-9]{6})\b/gi;

/** Plain answers to "does this still hold?", mapped to FSRS grades. */
export type ReconfirmAnswer = "holds" | "unsure" | "changed";
const GRADE: Record<ReconfirmAnswer, Grade> = { holds: 3, unsure: 2, changed: 1 };

export interface ReconfirmItem {
  entryId: string;
  /** Predicted probability you still recall why this holds (FSRS). */
  retrievability: number;
  dueAt: string;
  overdueDays: number;
  reviews: number;
  /** It said when it would stop applying, and that day has passed. */
  endedAt?: string;
  /** Days until the next check if you answer "still holds" now. Shown so the schedule can be argued with. */
  nextIfHolds: number;
}

/**
 * The daily memory engine: append-only events in, projections and receipts
 * out. Deterministic, no network, no model calls. Everything a UI needs to
 * open instantly and work offline.
 */
export class DailyEngine {
  private state: WorkspaceState;
  readonly recallIndex = new Recall();
  private receiptsLog: Receipt[] = [];
  private counter = 0;
  private last: Promise<unknown> = Promise.resolve();
  private readonly now: () => Date;
  private readonly timer: () => number;
  private readonly device: string;
  private readonly limit: number;

  private constructor(private opts: EngineOptions, state: WorkspaceState, private known: number) {
    this.state = state;
    this.now = opts.now ?? (() => new Date());
    this.timer = opts.timer ?? (() => (globalThis.performance?.now?.() ?? Date.now()));
    this.device = (opts.deviceId ?? "local").replace(/[^a-z0-9]/gi, "").slice(0, 8) || "local";
    this.limit = opts.receiptLimit ?? 2000;
  }

  static async open(opts: EngineOptions): Promise<DailyEngine> {
    const t0 = (opts.timer ?? (() => (globalThis.performance?.now?.() ?? Date.now())))();
    const events = await opts.store.load(opts.workspaceId);
    const state = project(opts.workspaceId, events);
    const engine = new DailyEngine(opts, state, events.length);
    for (const e of state.entries.values()) engine.recallIndex.upsert(e);
    engine.receipt({ op: "load", started: t0, scanned: events.length, cache: "n/a", invalidated: 0 });
    return engine;
  }

  get workspace(): Readonly<WorkspaceState> { return this.state; }
  get receipts(): readonly Receipt[] { return this.receiptsLog; }
  entry(id: string): Entry | undefined { return this.state.entries.get(id); }
  findByHandle(handle: string): Entry | undefined {
    const h = handle.replace(/^#/, "").toLowerCase();
    for (const e of this.state.entries.values()) if (e.handle === h) return e;
    return undefined;
  }

  /** Newest first. */
  timeline(limit = 50): Entry[] {
    return [...this.state.entries.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? 1 : -1)).slice(0, limit);
  }

  /**
   * Take in what another tab wrote since. True when there was something new.
   *
   * Every write does this first. Without it, an older tab numbers its events
   * from where it left off, so its newest edit sorts under an older one after
   * a reload, and it can write to an entry the other tab deleted.
   */
  catchUp(): Promise<boolean> {
    return this.alone(async () => {
      const ws = this.state.workspaceId;
      if ((await this.opts.store.count(ws)) === this.known) return false;
      const events = await this.opts.store.load(ws), before = this.state.entries;
      this.state = project(ws, events);
      this.known = events.length;
      for (const id of before.keys()) if (!this.state.entries.has(id)) this.recallIndex.remove(id);
      for (const e of this.state.entries.values()) this.recallIndex.upsert(e);
      return true;
    });
  }

  /** One at a time: an event that is stored but not applied yet would look like another tab's. */
  private alone<T>(job: () => Promise<T>): Promise<T> {
    const run = this.last.then(job);
    this.last = run.catch(() => {});
    return run;
  }

  // ── writes ────────────────────────────────────────────────────────────

  async record(input: { kind: EntryKind; text: string; tags?: string[]; sourceIds?: string[]; supersedes?: string }): Promise<Entry> {
    await this.catchUp();
    const text = input.text.trim();
    if (!text) throw new Error("Nothing to record.");
    const t0 = this.timer();
    let entryId = this.newId("e");
    while (this.findByHandle(handleOf(entryId))) entryId = this.newId("e");
    const refs = this.resolveRefs(text);
    let invalidated = await this.commit({ type: "entry.recorded", entryId, kind: input.kind, text, tags: normTags(input.tags), sourceIds: input.sourceIds ?? [], refs });
    if (input.supersedes && this.state.entries.has(input.supersedes)) {
      invalidated += await this.commit({ type: "entry.superseded", entryId: input.supersedes, by: entryId });
    }
    this.receipt({ op: "record", started: t0, scanned: refs.length, cache: "n/a", invalidated });
    return this.state.entries.get(entryId)!;
  }

  async revise(entryId: string, text: string, tags?: string[]): Promise<Entry> {
    await this.catchUp();
    const cur = this.must(entryId);
    const t0 = this.timer();
    const clean = text.trim();
    if (!clean) throw new Error("Text cannot be empty; delete the entry instead.");
    const invalidated = await this.commit({ type: "entry.revised", entryId, text: clean, tags: normTags(tags ?? cur.tags), refs: this.resolveRefs(clean, entryId) });
    this.receipt({ op: "revise", started: t0, scanned: 0, cache: "n/a", invalidated });
    return this.state.entries.get(entryId)!;
  }

  async setStatus(entryId: string, status: Exclude<DecisionStatus, "superseded">): Promise<Entry> {
    await this.catchUp();
    this.must(entryId);
    const t0 = this.timer();
    const invalidated = await this.commit({ type: "entry.status", entryId, status, basis: "set by you" });
    this.receipt({ op: "status", started: t0, scanned: 0, cache: "n/a", invalidated });
    return this.state.entries.get(entryId)!;
  }

  async supersede(entryId: string, by: string): Promise<void> {
    await this.catchUp();
    this.must(entryId); this.must(by);
    if (entryId === by) throw new Error("An entry cannot supersede itself.");
    if (createsReplacementCycle(this.state, entryId, by)) throw new Error("That replacement would create a cycle.");
    const t0 = this.timer();
    const invalidated = await this.commit({ type: "entry.superseded", entryId, by });
    this.receipt({ op: "supersede", started: t0, scanned: 0, cache: "n/a", invalidated });
  }

  /**
   * Explicit deletion: the entry leaves every view, index and cached answer,
   * and its text is redacted from stored events. A tombstone records that a
   * deletion happened. This removes stored and derived data held here; it is
   * not machine unlearning, and copies synced elsewhere are out of scope.
   */
  async delete(entryId: string): Promise<{ redactedEvents: number; invalidated: number }> {
    await this.catchUp();
    this.must(entryId);
    const t0 = this.timer();
    const invalidated = await this.commit({ type: "entry.deleted", entryId });
    const redactedEvents = await this.opts.store.redact(this.state.workspaceId, entryId);
    this.receipt({ op: "delete", started: t0, scanned: redactedEvents, cache: "n/a", invalidated });
    return { redactedEvents, invalidated };
  }

  async attachSource(input: { name: string; mime: string; text: string; bytes?: number }): Promise<string> {
    await this.catchUp();
    const t0 = this.timer();
    const sourceId = this.newId("s");
    const contentHash = await sha256(input.text);
    await this.commit({ type: "source.attached", sourceId, name: input.name, mime: input.mime, bytes: input.bytes ?? new TextEncoder().encode(input.text).length, contentHash, excerpt: input.text.slice(0, 280) });
    this.receipt({ op: "attach", started: t0, scanned: 0, cache: "n/a", invalidated: 0 });
    return sourceId;
  }

  async setTask(entryId: string, state: TaskState): Promise<void> {
    await this.catchUp();
    const e = this.must(entryId);
    if (e.kind !== "task") throw new Error("Only tasks have a task state.");
    await this.commit({ type: "task.state", entryId, state });
  }

  // ── reads ─────────────────────────────────────────────────────────────

  recall(query: string, k = 8): RecallWithLinks {
    const t0 = this.timer();
    const r = this.recallIndex.query(this.state, { query, k, at: this.now() });
    const seen = new Set(r.hits.map((h) => h.entryId));
    const linked: RecallWithLinks["linked"] = [];
    for (const h of r.hits) {
      const e = this.state.entries.get(h.entryId);
      if (!e) continue;
      const neighbours = [...e.refs, ...e.supersedes, ...(e.supersededBy ? [e.supersededBy] : [])];
      for (const n of neighbours) if (!seen.has(n) && this.state.entries.has(n)) { seen.add(n); linked.push({ entryId: n, from: h.entryId }); }
    }
    this.receipt({ op: "recall", started: t0, scanned: r.scanned, cache: r.cache, invalidated: 0 });
    return { ...r, linked };
  }

  /**
   * Earlier decisions still in force that this text can't hold together with
   * (clash.ts). Only ever a question for the person writing: nothing is
   * superseded until they say so.
   */
  clashes(text: string, except?: string): Clash[] {
    return clashesWith(this.state, text, { now: this.now(), ...(except ? { except } : {}) });
  }

  /** Whether an entry is true at a moment: now by default, or any past or future date. */
  standing(entryId: string, at: Date = this.now()): Standing | undefined {
    const e = this.state.entries.get(entryId);
    return e && standing(this.state, e, at);
  }

  next(limit = 3): PlanCandidate[] {
    const t0 = this.timer();
    const c = rankNext(this.state, this.now(), limit);
    this.receipt({ op: "plan", started: t0, scanned: this.state.entries.size, cache: "n/a", invalidated: 0 });
    return c;
  }

  /** Accept, revise (records a replacement task), or skip the suggestion. */
  async decide(candidateId: string | null, decision: "accepted" | "revised" | "skipped", revisedText?: string): Promise<Entry | undefined> {
    await this.catchUp();
    let revised: Entry | undefined;
    if (decision === "revised") {
      if (!revisedText?.trim()) throw new Error("A revision needs the new task text.");
      revised = await this.record({ kind: "task", text: revisedText });
      if (candidateId && this.state.entries.get(candidateId)?.kind === "task") await this.setTask(candidateId, "dropped");
    }
    if (decision === "accepted" && candidateId && this.state.entries.get(candidateId)?.kind === "task") await this.setTask(candidateId, "accepted");
    await this.commit({ type: "plan.decided", candidateId, decision, ...(revised ? { revisedEntryId: revised.id } : {}) });
    return revised;
  }

  review(lastDays = 7): Review { return review(this.state, this.receiptsLog, lastDays, this.now()); }

  /**
   * Decisions past the end date they gave, longest ago first, then decisions
   * and lessons whose predicted recall has fallen below the target retention,
   * weakest first. Superseded entries never come back, and
   * proposed/unresolved decisions are already in the next-action planner.
   */
  dueForReconfirm(limit = 5, retention = DESIRED_RETENTION): ReconfirmItem[] {
    const now = this.now();
    const out: ReconfirmItem[] = [];
    for (const e of this.state.entries.values()) {
      if (!e.memory || !RECONFIRM_KINDS.has(e.kind) || e.supersededBy) continue;
      if (e.status === "proposed" || e.status === "unresolved") continue;
      const s = standing(this.state, e, now), endedAt = s.now === "ended" ? s.at : undefined;
      if (s.now === "later") continue;
      const d = dueOf(e.memory, now, retention);
      if (d.retrievability >= retention && !endedAt) continue;
      const after = fsrsReview(e.memory, 3, now.toISOString());
      out.push({ entryId: e.id, retrievability: round3(d.retrievability), dueAt: d.dueAt, overdueDays: round3(d.overdueDays), reviews: e.memory.reviews, nextIfHolds: Math.max(1, Math.round(intervalDays(after.stability, retention))), ...(endedAt ? { endedAt } : {}) });
    }
    out.sort((a, b) => (ended(a) === ended(b) ? 0 : ended(a) - ended(b)) || a.retrievability - b.retrievability || (a.entryId < b.entryId ? -1 : 1));
    return out.slice(0, limit);
  }

  /** The next time anything will need re-confirming, for an honest empty state. */
  nextReconfirmAt(retention = DESIRED_RETENTION): string | null {
    let best: string | null = null;
    for (const e of this.state.entries.values()) {
      if (!e.memory || !RECONFIRM_KINDS.has(e.kind) || e.supersededBy || e.status === "proposed" || e.status === "unresolved") continue;
      const s = standing(this.state, e, this.now());
      if (s.now === "later") continue;
      const due = dueOf(e.memory, this.now(), retention).dueAt, at = s.now === "holds" && s.until && s.until < due ? s.until : due;
      if (!best || at < best) best = at;
    }
    return best;
  }

  /**
   * Answer "does this still hold?". "changed" on a decision also reopens it
   * (status unresolved, basis recorded), so it enters the planner instead of
   * silently staying authoritative.
   */
  async reconfirm(entryId: string, answer: ReconfirmAnswer): Promise<Entry> {
    await this.catchUp();
    const e = this.must(entryId);
    if (!e.memory) throw new Error("Only decisions and lessons are re-confirmed.");
    if (e.supersededBy) throw new Error("That entry was already replaced.");
    if (this.standing(entryId)?.now === "later") throw new Error("That decision hasn't started yet.");
    const t0 = this.timer();
    let invalidated = await this.commit({ type: "entry.reviewed", entryId, grade: GRADE[answer] });
    if (answer === "changed" && e.kind === "decided") {
      invalidated += await this.commit({ type: "entry.status", entryId, status: "unresolved", basis: "you said it no longer holds" });
    }
    this.receipt({ op: "reconfirm", started: t0, scanned: 0, cache: "n/a", invalidated });
    return this.state.entries.get(entryId)!;
  }

  /**
   * The workspace as it stood at `at`, rebuilt from the event log. Read-only;
   * deleted entries stay deleted in every past view.
   */
  async asOf(at: Date): Promise<WorkspaceState> {
    const t0 = this.timer();
    const events = await this.opts.store.load(this.state.workspaceId);
    const past = projectAsOf(this.state.workspaceId, events, at);
    this.receipt({ op: "asof", started: t0, scanned: events.length, cache: "n/a", invalidated: 0 });
    return past;
  }

  // ── internals ─────────────────────────────────────────────────────────

  private commit(body: DailyEventBody): Promise<number> {
    return this.alone(async () => {
      const event = { ...body, id: this.newId("v"), seq: this.state.lastSeq + 1, at: this.now().toISOString(), workspaceId: this.state.workspaceId, schema: DAILY_SCHEMA } as DailyEvent;
      await this.opts.store.append(event);
      this.known++;
      const touched = apply(this.state, event);
      let invalidated = 0;
      for (const id of new Set(touched)) {
        const e = this.state.entries.get(id);
        invalidated += e ? this.recallIndex.upsert(e) : this.recallIndex.remove(id);
      }
      return invalidated;
    });
  }

  private resolveRefs(text: string, self?: string): string[] {
    const out = new Set<string>();
    for (const m of text.matchAll(HANDLE_RE)) {
      const e = this.findByHandle(m[1]!);
      if (e && e.id !== self) out.add(e.id);
    }
    return [...out];
  }

  private must(id: string): Entry {
    const e = this.state.entries.get(id);
    if (!e) throw new Error(this.state.deleted.has(id) ? "That entry was deleted." : "No such entry.");
    return e;
  }

  private newId(prefix: string): string {
    this.counter = (this.counter + 1) % 1_679_616;
    return `${prefix}${this.now().getTime().toString(36)}${this.counter.toString(36).padStart(4, "0")}${this.device}`;
  }

  private receipt(r: { op: Receipt["op"]; started: number; scanned: number; cache: Receipt["cache"]; invalidated: number }) {
    this.receiptsLog.push({ op: r.op, ms: Math.max(0, this.timer() - r.started), scanned: r.scanned, cache: r.cache, invalidated: r.invalidated, modelCalls: 0, costUsd: 0, at: this.now().toISOString() });
    if (this.receiptsLog.length > this.limit) this.receiptsLog.splice(0, this.receiptsLog.length - this.limit);
  }
}

export { handleOf };
export type { RecallHit, PlanCandidate, Review };

const ended = (x: ReconfirmItem) => (x.endedAt ? Date.parse(x.endedAt) : Infinity);
const round3 = (n: number) => Math.round(n * 1000) / 1000;

function normTags(tags?: string[]): string[] {
  return [...new Set((tags ?? []).map((t) => t.trim().toLowerCase().replace(/^#/, "")).filter(Boolean))].slice(0, 12);
}

async function sha256(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return "unavailable";
  const buf = await subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
