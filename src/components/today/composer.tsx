"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DailyEngine } from "@/daily/engine";
import type { EntryKind } from "@/daily/types";
import { stem } from "@/daily/lexical";
import { dayKey, dayLabel, detectKind, formatMs, highlight, KIND_LABEL, parseReplaces, whenLabel } from "./compose";
import { settles } from "@/daily/clash";
import { windowOf } from "@/daily/validity";
import { DRAFT_KEY, draftId, readDraft, writeDraft, type Draft } from "./draft";
import { Glyph } from "./glyph";

const KINDS: EntryKind[] = ["worked", "learned", "decided", "task"];
const TEXT_TYPES = ".md,.markdown,.txt,.json,.csv,.log,.yml,.yaml,text/*,application/json";

export function Composer({
  engine,
  rev,
  run,
  onSaved,
  inputRef,
  prefill,
}: {
  engine: DailyEngine;
  rev: number;
  run: <T>(fn: (e: DailyEngine) => Promise<T> | T) => Promise<T | undefined>;
  onSaved: (msg: string, id: string) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  prefill?: { text: string; select: [number, number]; n: number } | null;
}) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<EntryKind | null>(null);
  const [sources, setSources] = useState<Array<{ id: string; name: string }>>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Unsaved text lives on this device too (draft.ts), so a reload or a
  // navigation does not lose it. `kept` means the device copy matches the box.
  const draft = useRef({ loaded: false, restoring: false, rev: 0, last: "" });
  const [keep, setKeep] = useState<"kept" | "unavailable" | { newer: Draft }>("kept");
  const textNow = useRef(text);
  useEffect(() => { textNow.current = text; }, [text]);

  useEffect(() => {
    const d = readDraft();
    const ref = draft.current;
    ref.rev = d?.rev ?? 0;
    ref.last = d?.text ?? "";
    ref.restoring = Boolean(d?.text);
    ref.loaded = !ref.restoring;
    if (d?.text) setText(d.text);
  }, []);

  useEffect(() => {
    const ref = draft.current;
    if (ref.restoring) {
      // Wait for the restored text to reach the box before writing again,
      // or the empty first render would overwrite the draft it restores.
      if (text === ref.last) { ref.restoring = false; ref.loaded = true; }
      return;
    }
    if (!ref.loaded || text === ref.last) return;
    const r = writeDraft(text, ref.rev);
    if (r.ok) { ref.rev = r.rev; ref.last = text; setKeep("kept"); }
    else setKeep(r.reason === "newer" ? { newer: r.newer } : "unavailable");
  }, [text]);

  // Another tab changed the draft. Follow it unless this tab has edits of its own.
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== DRAFT_KEY) return;
      const d = readDraft();
      const ref = draft.current;
      if (!d || d.rev <= ref.rev) return;
      if (textNow.current !== ref.last) { setKeep({ newer: d }); return; }
      ref.rev = d.rev;
      ref.last = d.text;
      setText(d.text);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Leaving is only worth a warning when the text exists nowhere else.
  const unsafe = text.trim() !== "" && keep !== "kept";
  useEffect(() => {
    if (!unsafe) return;
    const onLeave = (ev: BeforeUnloadEvent) => { ev.preventDefault(); ev.returnValue = ""; };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [unsafe]);

  /**
   * Clear the box and the stored draft, but only the revision this tab saved:
   * if another tab's draft took over while the save was in flight, that text
   * is not ours to clear, so leave the box and the device copy alone.
   * Returns whether the box was cleared. Escape clears whatever is there.
   * `saved` fingerprints the entry being committed, so a stale tab can tell
   * that this draft was saved rather than thrown away.
   */
  function clearDraft(submittedRev?: number, saved?: string): boolean {
    const ref = draft.current;
    if (submittedRev !== undefined && ref.rev !== submittedRev) return false;
    const r = writeDraft("", ref.rev, saved ? { saved } : {});
    if (r.ok) ref.rev = r.rev;
    else if (r.reason === "newer") return false;
    ref.last = "";
    setKeep("kept");
    return true;
  }

  function resolveConflict(choice: "theirs" | "mine") {
    if (typeof keep !== "object") return;
    const ref = draft.current;
    if (choice === "theirs") {
      ref.rev = keep.newer.rev; ref.last = keep.newer.text;
      setText(keep.newer.text);
      setKeep("kept");
      return;
    }
    const r = writeDraft(text, ref.rev, { force: true });
    if (r.ok) { ref.rev = r.rev; ref.last = text; setKeep("kept"); } else setKeep("unavailable");
  }

  useEffect(() => {
    if (!prefill) return;
    // Never overwrite what's already typed: the template goes below it, and
    // the selection lands on the template's placeholder either way.
    const typed = textNow.current.replace(/\s+$/, "");
    const offset = typed.trim() ? typed.length + 2 : 0;
    setText(offset ? `${typed}\n\n${prefill.text}` : prefill.text);
    setPicked("decided");
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(prefill.select[0] + offset, prefill.select[1] + offset);
    });
  }, [prefill, inputRef]);

  // "Sessions move to Postgres" doesn't say it's a decision. It is one when it's
  // put like one and an earlier decision can't hold beside it.
  const found = useMemo(
    () => (text.trim().length > 8 ? engine.clashes(text)[0] : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [text, rev, engine],
  );
  const auto = detectKind(text) ?? (found && found.kind !== "subject" && settles(text) ? "decided" : null);
  const kind: EntryKind = picked ?? auto ?? "worked";
  const replaces = parseReplaces(text);
  // The dates it will be held to, shown while typing so a misread is caught here.
  const applies = useMemo(() => {
    const now = new Date(), w = kind === "decided" ? windowOf(text, now) : null;
    return w && ((w.from && Date.parse(w.from) > now.getTime()) || (w.until && Date.parse(w.until) > now.getTime())) ? w : null;
  }, [text, kind]);
  // An earlier decision this one can't hold together with (daily/clash.ts).
  // It asks once per draft; the answer lives with the draft and nowhere else.
  const [answer, setAnswer] = useState<{ id: string; replaces: boolean } | null>(null);
  useEffect(() => { if (!text.trim()) setAnswer(null); }, [text]);
  const clash = kind === "decided" && !replaces ? found : undefined;
  const clashEntry = clash ? engine.entry(clash.entryId) : undefined;
  const replaceTarget = replaces ? engine.findByHandle(replaces) : answer?.replaces && answer.id === clash?.entryId ? clashEntry : undefined;

  // Capture triggers recall: what you already know about this, as you type.
  const related = useMemo(() => {
    const q = text.trim();
    if (q.length < 3) return null;
    const r = engine.recall(q, 3);
    return { hits: r.hits.filter((h) => h.score > 0), ms: engine.receipts.at(-1)?.ms ?? 0, cache: r.cache };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, rev, engine]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [text, inputRef]);

  async function save() {
    const body = text.trim();
    if (!body) return;
    // Remember which revision we are saving before the await: another tab's
    // draft may land in this one while the save is in flight.
    const submittedRev = draft.current.rev;
    // Another tab may already have saved this exact text while this one was
    // behind. Recording it again would put the same entry in twice.
    const device = readDraft();
    if (device && device.rev > submittedRev && device.text === "" && device.saved === draftId(kind, body, sources.map((s) => s.id))) {
      draft.current.rev = device.rev;
      draft.current.last = "";
      setText(""); setPicked(null); setSources([]);
      setNotice("Already saved in another tab. Nothing was recorded here.");
      return;
    }
    const e = await run((en) => en.record({ kind, text: body, sourceIds: sources.map((s) => s.id), ...(replaceTarget ? { supersedes: replaceTarget.id } : {}) }));
    if (!e) return;
    if (clearDraft(submittedRev, draftId(kind, body, sources.map((s) => s.id)))) { setText(""); setPicked(null); setSources([]); }
    onSaved(`Saved as ${KIND_LABEL[e.kind].toLowerCase()} #${e.handle}${replaceTarget ? `, replacing #${replaceTarget.handle}` : ""}`, e.id);
  }

  async function attach(files: FileList | null) {
    setFileError(null);
    for (const f of Array.from(files ?? [])) {
      const isText = f.type.startsWith("text/") || f.type === "application/json" || /\.(md|markdown|txt|json|csv|log|ya?ml)$/i.test(f.name);
      if (!isText) { setFileError(`${f.name} isn't a text file. Attach .md, .txt, .json or .csv for now.`); continue; }
      if (f.size > 2_000_000) { setFileError(`${f.name} is over 2 MB. Attach a smaller excerpt.`); continue; }
      const content = await f.text();
      const id = await run((en) => en.attachSource({ name: f.name, mime: f.type || "text/plain", text: content, bytes: f.size }));
      if (id) setSources((s) => [...s, { id, name: f.name }]);
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  function linkHandle(handle: string) {
    setText((t) => `${t.replace(/\s*$/, "")} #${handle} `);
    inputRef.current?.focus();
  }

  return (
    <section className="td-composer" aria-label="Record">
      <div className="td-kinds" role="radiogroup" aria-label="What is this?">
        {KINDS.map((k, i) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            className={`td-kind td-k-${k}${kind === k ? " is-on" : ""}${!picked && auto === k ? " is-auto" : ""}`}
            onClick={() => setPicked(picked === k ? null : k)}
            title={`${KIND_LABEL[k]} (Alt+${i + 1})`}
          >
            <Glyph kind={k} />
            <span>{KIND_LABEL[k]}</span>
          </button>
        ))}
      </div>
      <div className={`td-input td-k-${kind}`}>
        <textarea
          ref={inputRef}
          value={text}
          rows={1}
          placeholder="What did you work on, learn or decide?"
          aria-label="Entry text"
          onChange={(e) => { setNotice(null); setText(e.target.value); }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); }
            if (e.altKey && /^[1-4]$/.test(e.key)) { e.preventDefault(); setPicked(KINDS[Number(e.key) - 1]!); }
            if (e.key === "Escape" && text) { e.preventDefault(); clearDraft(); setText(""); setPicked(null); }
          }}
        />
        <div className="td-input-bar">
          <div className="td-attached">
            {sources.map((s) => (
              <span key={s.id} className="td-chip">
                {s.name}
                <button type="button" aria-label={`Remove ${s.name}`} onClick={() => setSources((x) => x.filter((y) => y.id !== s.id))}>×</button>
              </span>
            ))}
            {replaceTarget && <span className="td-chip td-chip-replace">Replaces #{replaceTarget.handle}{applies?.from ? ` ${whenLabel({ startsAt: applies.from })!.replace("From", "from")}` : ""}</span>}
            {applies && !(replaceTarget && applies.from) && <span className="td-chip" title={`Read from “${applies.said.join("”, “")}”`}>{whenLabel({ ...(applies.from ? { startsAt: applies.from } : { endsAt: applies.until! }) })}</span>}
            {replaces && !replaceTarget && <span className="td-chip td-chip-warn">No entry #{replaces}</span>}
          </div>
          <input ref={fileRef} type="file" accept={TEXT_TYPES} multiple hidden onChange={(e) => void attach(e.target.files)} />
          <button type="button" className="td-ghost" onClick={() => fileRef.current?.click()}>Attach source</button>
          <button type="button" className="td-save" aria-keyshortcuts="Control+Enter Meta+Enter" title="Save with Ctrl+Enter or ⌘+Enter" disabled={!text.trim()} onClick={() => void save()}>
            Save <kbd>⌘↵</kbd>
          </button>
        </div>
      </div>
      {fileError && <p className="td-error" role="alert">{fileError}</p>}
      {notice && <p className="td-error" role="status">{notice}</p>}
      {typeof keep === "object" && (
        <div className="td-error" role="alert">
          This draft changed in another tab. Your text here is not kept until you choose.{" "}
          <button type="button" className="td-ghost" onClick={() => resolveConflict("theirs")}>Use the other tab&apos;s</button>{" "}
          <button type="button" className="td-ghost" onClick={() => resolveConflict("mine")}>Keep this one</button>
        </div>
      )}
      {keep === "unavailable" && text.trim() !== "" && (
        <p className="td-error" role="status">This browser won&apos;t keep a draft. Save the entry before you leave.</p>
      )}

      {clash && clashEntry && answer?.id !== clash.entryId && (
        <div className="td-clash" role="status">
          <p className="td-clash-ask">
            {clash.kind === "subject" ? "You already decided something about this." : "These can't both be true."} Does this replace it?
          </p>
          <p className="td-clash-old">
            <Glyph kind="decided" />
            <span>
              {highlight(clashEntry.text, clash.kind === "subject" ? clash.about : clash.was.toLowerCase().split(/\s+/).map(stem)).map((r, i) => (r.hit ? <mark key={i}>{r.t}</mark> : <span key={i}>{r.t}</span>))}
              <em> {dayLabel(dayKey(clashEntry.createdAt))}</em>
            </span>
          </p>
          <div className="td-clash-do">
            <button type="button" className="td-save sm" onClick={() => { setAnswer({ id: clash.entryId, replaces: true }); inputRef.current?.focus(); }}>Yes, it replaces #{clashEntry.handle}</button>
            <button type="button" className="td-ghost" onClick={() => { setAnswer({ id: clash.entryId, replaces: false }); inputRef.current?.focus(); }}>No, both hold</button>
          </div>
        </div>
      )}

      {related && related.hits.length > 0 && !(clash && answer?.id !== clash.entryId) && (
        <div className="td-related" aria-live="polite">
          <p className="td-related-head">
            You have {related.hits.length === 1 ? "one related entry" : `${related.hits.length} related entries`}
            <span className="td-receipt-inline">{formatMs(related.ms)}{related.cache === "hit" ? ", cached" : ""}</span>
          </p>
          <ul>
            {related.hits.map((h) => {
              const e = engine.entry(h.entryId);
              if (!e) return null;
              const by = h.supersededBy ? engine.entry(h.supersededBy) : undefined;
              const when = whenLabel({ ...h, then: by?.handle });
              return (
                <li key={h.entryId} className={h.stale ? "is-stale" : ""}>
                  <Glyph kind={e.kind} task={e.task} />
                  <span className="td-related-text">
                    {highlight(e.text, h.matched).map((r, i) => (r.hit ? <mark key={i}>{r.t}</mark> : <span key={i}>{r.t}</span>))}
                    {by && h.stale && <em className="td-stale-note"> replaced by #{by.handle}</em>}
                    {when && <> <em className="td-stale-note">{when[0]!.toLowerCase() + when.slice(1)}</em></>}
                  </span>
                  <button type="button" className="td-link-btn" onClick={() => linkHandle(e.handle)} aria-label={`Link #${e.handle} in this entry`}>
                    #{e.handle}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
