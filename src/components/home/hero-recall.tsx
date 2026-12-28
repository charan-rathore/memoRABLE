"use client";

import { GitHubMark } from "../ui/github-mark";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SearchIndex, type SearchDoc } from "@/search/engine";
import { analyze } from "@/search/analyze";

/** Live search over a sample memory: one engineer's notes and real Next.js issues. */

type NoteKind = "worked" | "learned" | "decided" | "task";
interface DemoNote { id: string; kind: NoteKind; text: string; createdAt: string; status?: string; supersededBy?: string }
interface DemoIssue { id: string; kind: "issue" | "pr"; title: string; body: string; labels: string[]; url: string; createdAt: string; state: string }
interface DemoMemory { notes: DemoNote[]; issues: DemoIssue[] }

const EXAMPLES = ["hydration mismatch", "why did we stop using Redis?", "ERR_REQUIRE_ESM", "turbopack memory", "flaky test on windows"];
const KIND_LABEL: Record<NoteKind, string> = { worked: "Worked on", learned: "Learned", decided: "Decided", task: "Task" };
const STATUS_LABEL: Record<string, string> = { approved: "Approved", proposed: "Proposed", unresolved: "Unresolved", superseded: "Replaced" };

interface Result {
  id: string;
  title: string;
  kind: NoteKind | "issue" | "pr";
  meta: string;
  url?: string;
  status?: string;
  replacedBy?: string;
  promoted?: boolean;
  matched: Set<string>;
}

const prefersReducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function ago(iso: string, now: number) {
  const d = Math.round((now - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}

function Mark({ text, terms }: { text: string; terms: Set<string> }) {
  if (!terms.size) return <>{text}</>;
  const parts = text.split(/([A-Za-z0-9_]+)/);
  return (
    <>
      {parts.map((p, i) => {
        const hit = /^[A-Za-z0-9_]+$/.test(p) && analyze(p).some((t) => terms.has(t));
        return hit ? <mark key={i}>{p}</mark> : <span key={i}>{p}</span>;
      })}
    </>
  );
}

export function KindGlyph({ kind, size = 10 }: { kind: NoteKind | "issue" | "pr"; size?: number }) {
  const c = { width: size, height: size, viewBox: "0 0 10 10", "aria-hidden": true as const, className: `kg kg-${kind}` };
  switch (kind) {
    case "worked": return <svg {...c}><circle cx="5" cy="5" r="4" fill="currentColor" /></svg>;
    case "learned": return <svg {...c}><path d="M5 .8 9.2 5 5 9.2.8 5Z" fill="currentColor" /></svg>;
    case "decided": return <svg {...c}><rect x="1" y="1" width="8" height="8" rx="1.5" fill="currentColor" /></svg>;
    case "task": return <svg {...c}><circle cx="5" cy="5" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>;
    case "pr": return <svg {...c}><circle cx="2.5" cy="2.5" r="1.4" fill="none" stroke="currentColor" strokeWidth="1.1" /><circle cx="2.5" cy="7.5" r="1.4" fill="none" stroke="currentColor" strokeWidth="1.1" /><circle cx="7.5" cy="7.5" r="1.4" fill="none" stroke="currentColor" strokeWidth="1.1" /><path d="M2.5 3.9v2.2M7.5 6.1V4a1.5 1.5 0 0 0-1.5-1.5H5" fill="none" stroke="currentColor" strokeWidth="1.1" /></svg>;
    default: return <svg {...c}><circle cx="5" cy="5" r="3.8" fill="none" stroke="currentColor" strokeWidth="1.2" /><circle cx="5" cy="5" r="1.2" fill="currentColor" /></svg>;
  }
}

/** The box opens on a question that is already answered. Click into it and typing replaces it. */
const FIRST = "why did we stop using Redis?";

export function HeroRecall({ onOpenWorkspace }: { onOpenWorkspace: () => void }) {
  const [memory, setMemory] = useState<DemoMemory | null>(null);
  const [query, setQuery] = useState(FIRST);
  const [results, setResults] = useState<Result[] | null>(null);
  const [receipt, setReceipt] = useState<string>("");
  const [placeholder, setPlaceholder] = useState(EXAMPLES[0]!);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const now = useMemo(() => Date.now(), []);

  useEffect(() => {
    let alive = true;
    fetch("/demo/memory.json").then((r) => r.json()).then((m: DemoMemory) => { if (alive) setMemory(m); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const index = useMemo(() => {
    if (!memory) return null;
    const idx = new SearchIndex();
    for (const n of memory.notes) idx.upsert({ id: n.id, kind: "note", title: n.text, body: "", labels: [n.kind], source: "notes", createdAt: n.createdAt } satisfies SearchDoc);
    for (const i of memory.issues) idx.upsert({ id: i.id, kind: i.kind, title: i.title, body: i.body, labels: i.labels, source: "vercel/next.js", url: i.url, createdAt: i.createdAt, state: i.state } satisfies SearchDoc);
    return idx;
  }, [memory]);

  // Run the search (lexical arm chosen by the benchmark; no model, no network).
  useEffect(() => {
    if (!index || !memory) return;
    const q = query.trim();
    if (q.length < 2) { setResults(null); setReceipt(""); return; }
    let alive = true;
    void index.search(q, { arm: "bm25f+sig", k: 6 }).then((res) => {
      if (!alive) return;
      const qterms = new Set(analyze(q));
      const out: Result[] = [];
      for (const h of res.hits) {
        const note = memory.notes.find((n) => n.id === h.id);
        if (note) {
          const replacement = note.supersededBy ? memory.notes.find((n) => n.id === note.supersededBy) : undefined;
          if (replacement && !out.some((r) => r.id === replacement.id)) {
            out.push({ id: replacement.id, title: replacement.text, kind: replacement.kind, meta: `Your note, ${ago(replacement.createdAt, now)}`, ...(replacement.status ? { status: replacement.status } : {}), promoted: true, matched: qterms });
          }
          if (out.some((r) => r.id === note.id)) continue;
          out.push({ id: note.id, title: note.text, kind: note.kind, meta: `Your note, ${ago(note.createdAt, now)}`, ...(note.status ? { status: note.status } : {}), ...(replacement ? { replacedBy: replacement.id } : {}), matched: qterms });
        } else {
          const issue = memory.issues.find((i) => i.id === h.id);
          if (!issue) continue;
          out.push({ id: issue.id, title: issue.title, kind: issue.kind, meta: `vercel/next.js #${issue.id.split("#")[1]}, ${issue.state}`, url: issue.url, matched: qterms, ...(h.signatureMatch ? { status: "same error" } : {}) });
        }
      }
      for (const r of out) if (!r.promoted && out.some((o) => o.replacedBy === r.id)) r.promoted = true;
      setResults(out.slice(0, 6));
      setReceipt(`${out.length ? `${Math.min(out.length, 6)} of ${index.size} items` : `0 of ${index.size} items`} in ${res.ms < 1 ? res.ms.toFixed(2) : res.ms.toFixed(1)} ms, on this device, no model`);
    });
    return () => { alive = false; };
  }, [query, index, memory, now]);

  // Typed placeholder: cycles real example queries while the box is idle.
  useEffect(() => {
    if (focused || query) return;
    if (prefersReducedMotion()) return;
    let ex = 0, ch = 0, hold = 0;
    const id = window.setInterval(() => {
      const word = EXAMPLES[ex % EXAMPLES.length]!;
      if (ch <= word.length) { setPlaceholder(word.slice(0, ch) || " "); ch++; return; }
      if (hold++ < 28) return;
      hold = 0; ch = 0; ex++;
    }, 55);
    return () => window.clearInterval(id);
  }, [focused, query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable))) return;
      if (!inputRef.current) return;
      const r = inputRef.current.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return; // the workspace has its own "/"
      e.preventDefault(); inputRef.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pick = useCallback((q: string) => { setQuery(q); inputRef.current?.focus(); }, []);

  return (
    <section className="hx" aria-labelledby="hx-title">
      <div className="hx-copy">
        <h2 id="hx-title" className="hx-title">Ask it like you’d ask a teammate.</h2>
        <p className="hx-sub">
          Search two weeks of one engineer’s notes and 320 real issues and pull requests from Next.js.
          Ask about a decision, an error, or a test that keeps failing. It all runs in your browser.
        </p>

        <form className={`hx-search${results ? " has-results" : ""}`} role="search" onSubmit={(e) => e.preventDefault()}>
          <svg className="hx-search-icon" width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={(e) => { setFocused(true); if (query === FIRST) e.currentTarget.select(); }}
            onBlur={() => setFocused(false)}
            placeholder={focused ? "Search notes and GitHub issues" : placeholder}
            aria-label="Search the demo memory: sample notes and real vercel/next.js issues"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd aria-hidden="true">/</kbd>
        </form>

        <div className="hx-chips" aria-label="Try a search">
          {EXAMPLES.map((ex) => <button key={ex} type="button" onClick={() => pick(ex)}>{ex}</button>)}
        </div>

        <div className="hx-results" aria-live="polite">
          {results && (
            <>
              <ol>
                {results.map((r, i) => (
                  <li key={r.id} className={`hx-result kind-${r.kind}${r.replacedBy ? " is-stale" : ""}`} style={{ animationDelay: `${i * 28}ms` }}>
                    <KindGlyph kind={r.kind} size={11} />
                    <div className="hx-result-body">
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noreferrer noopener" className="hx-result-title"><Mark text={r.title} terms={r.matched} /></a>
                      ) : (
                        <p className="hx-result-title"><Mark text={r.title} terms={r.matched} /></p>
                      )}
                      <p className="hx-result-meta">
                        <span className={r.url ? "hx-from-gh" : undefined}>{r.url && <GitHubMark size={14} />}{r.meta}</span>
                        {"kind" in r && r.kind !== "issue" && r.kind !== "pr" && <span>{KIND_LABEL[r.kind as NoteKind]}</span>}
                        {r.promoted && <span className="hx-flag st-current">Current decision</span>}
                        {r.replacedBy && <span className="hx-flag">Replaced by a newer decision</span>}
                        {r.status && !r.replacedBy && !r.promoted && <span className={`hx-flag st-${r.status === "same error" ? "current" : r.status}`}>{STATUS_LABEL[r.status] ?? r.status}</span>}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
              {results.length === 0 && <p className="hx-empty">Nothing in the demo memory matches that. Try one of the examples, or search your own log.</p>}
              <p className="hx-receipt">{receipt}</p>
            </>
          )}
          {!results && (
            <p className="hx-note">
              Searching a demo memory: 14 sample notes and {memory ? memory.issues.length : 320} real issues from vercel/next.js.{" "}
              <button type="button" className="hx-link" onClick={onOpenWorkspace}>Start your own</button>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
