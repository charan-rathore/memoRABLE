"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { clashBetween, settles } from "@/daily/clash";
import { stem } from "@/daily/lexical";
import { highlight } from "../today/compose";
import { Glyph } from "../today/glyph";
import type { EntryKind } from "@/daily/types";
import { LogDepth, type Added } from "./log-depth";
import { RepoCard } from "./repo-card";

type Line = { id: number; ago: number; day: string; kind: EntryKind; text: string; why: string; replacedBy?: string };

const SAMPLE: Line[] = [
  { id: 6, ago: 18, day: "10 Dec", kind: "worked", text: "Fixed the wrong dates on the pricing page", why: "the server runs on UTC" },
  { id: 5, ago: 24, day: "4 Dec", kind: "decided", text: "Request timeout is 5 seconds", why: "the slowest good one took 3.1" },
  { id: 4, ago: 30, day: "28 Nov", kind: "learned", text: "Clearing the cache does not refresh old pages", why: "they need a new build" },
  { id: 3, ago: 39, day: "19 Nov", kind: "decided", text: "Use npm in the monorepo", why: "one less tool to install" },
  { id: 2, ago: 51, day: "7 Nov", kind: "decided", text: "Store sessions in Redis", why: "we already run it for the queue" },
];
const TRY = ["Sessions move to Postgres", "Raise the request timeout to 30 seconds", "Use pnpm in the monorepo"];

function clashIn(lines: Line[], text: string) {
  if (!settles(text) && !/^decided\b/i.test(text)) return null;
  for (const line of lines) {
    if (line.kind !== "decided" || line.replacedBy) continue;
    const found = clashBetween(line.text, text);
    if (found && found.kind !== "subject") return { line, was: found.was };
  }
  return null;
}

/**
 * The first screen is a page of someone's log with an empty line at the top.
 * What it does with that line is what the product does (daily/clash.ts).
 */
export function LogHero({ onStart, onConnect }: { onStart: () => void; onConnect: () => void }) {
  const [lines, setLines] = useState(SAMPLE);
  const [text, setText] = useState("");
  const [bothHold, setBothHold] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [added, setAdded] = useState<Added | null>(null);
  const touched = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const own = useRef(false);

  // The example is there to be typed over, so while it is in the box and the box has focus, all of it stays selected.
  useLayoutEffect(() => {
    if (!own.current && text && document.activeElement === input.current) input.current?.select();
  }, [text]);

  // It writes one line for you, once, and never over your own.
  useEffect(() => {
    // Someone can type before the page has woken up. Their words are in the box but not in our state yet.
    const early = input.current?.value;
    if (early) { touched.current = own.current = true; setText(early); return; }
    if (document.activeElement === input.current) return;
    const example = TRY[0]!;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setText(example); return; }
    let n = 0, timer = window.setTimeout(function next() {
      if (touched.current || document.activeElement === input.current) return;
      setText(example.slice(0, ++n));
      if (n < example.length) timer = window.setTimeout(next, example[n] === " " ? 110 : 52);
    }, 900);
    return () => window.clearTimeout(timer);
  }, []);

  const typed = text.trim();
  const found = useMemo(() => (bothHold === typed ? null : clashIn(lines, typed)), [lines, typed, bothHold]);
  const gone = useMemo(() => lines.filter((l) => l.replacedBy && l.ago).map((l) => l.ago), [lines]);
  const order = found ? [found.line, ...lines.filter((l) => l !== found.line)] : lines;

  function write(value: string) { touched.current = own.current = true; setSaid(null); setText(value); }
  function save(replaces?: Line) {
    if (!typed) return;
    touched.current = true;
    const id = Math.max(...lines.map((l) => l.id)) + 1;
    const line: Line = { id, ago: 0, day: "Today", kind: replaces || settles(typed) ? "decided" : "worked", text: typed, why: replaces ? `replaces “${replaces.text}”` : "" };
    setLines([
      line,
      ...lines.map((l) => (l === replaces ? { ...l, replacedBy: typed } : l)),
    ].slice(0, 6));
    setAdded({ n: id, text: typed, kind: line.kind });
    setSaid(replaces?.day ?? null);
    setText("");
    setBothHold(null);
  }

  return (
    <section className="lg" aria-labelledby="lg-h">
      <div className="lg-top">
        <h1 id="lg-h">Your log knows when you change your mind</h1>
        <div className="lg-say">
          <p>Write down what you decide, learn or fix at work. If a new line goes against an old one, memoRABLE shows you both and asks which is right.</p>
          <button type="button" className="lg-start" onClick={onStart}>Start your log</button>
        </div>
      </div>

      <LogDepth text={typed} found={found && found.line.ago ? found.line.ago : null} gone={gone} added={added} />

      <div className="lg-page">
        <div className="lg-log">
        <form className="lg-new" onSubmit={(e) => { e.preventDefault(); if (!found) save(); }}>
          <span className="lg-day">Today</span>
          <Glyph kind={found || settles(typed) ? "decided" : "worked"} />
          <input
            ref={input}
            value={text}
            onChange={(e) => write(e.target.value)}
            onFocus={(e) => { touched.current = true; if (!own.current) e.currentTarget.select(); }}
            aria-label="Write a line in the sample log"
            placeholder="Write a line"
            maxLength={90}
            autoComplete="off"
            spellCheck={false}
          />
          {typed && !found && <button type="submit">Add</button>}
        </form>

        <div className="lg-ask" role="status">
          {found ? (
            <>
              <p>On {found.line.day} you decided something else. Does this replace it?</p>
              <button type="button" onClick={() => save(found.line)}>Yes, replace it</button>
              <button type="button" onClick={() => { touched.current = true; setBothHold(typed); }}>No, keep both</button>
            </>
          ) : said ? (
            <p>Done. The old line stays, so you can still see what was true on {said}.</p>
          ) : (
            <>
              <p>Try</p>
              {TRY.map((t) => <button key={t} type="button" onClick={() => { write(t); input.current?.focus(); }}>{t}</button>)}
            </>
          )}
        </div>

        <ol className="lg-lines" style={{ "--rows": lines.length } as React.CSSProperties}>
          {lines.map((line) => (
            <li
              key={line.id}
              className={line.replacedBy ? "is-old" : undefined}
              data-found={found?.line === line || undefined}
              style={{ "--at": order.indexOf(line) } as React.CSSProperties}
            >
              <span className="lg-day">{line.day}</span>
              <Glyph kind={line.kind} />
              <span className="lg-text">
                {found?.line === line
                  ? highlight(line.text, found.was.toLowerCase().split(/\s+/).map(stem)).map((r, i) => (r.hit ? <mark key={i}>{r.t}</mark> : r.t))
                  : line.text}
              </span>
              <span className="lg-why">{line.replacedBy ? `now “${line.replacedBy}”` : line.why}</span>
            </li>
          ))}
        </ol>
        </div>
        <RepoCard text={typed} onConnect={onConnect} />
        <p className="lg-foot">This log is a sample. The older a line is, the more it fades, unless you came back to it. Move your mouse over one to remember it.</p>
      </div>
    </section>
  );
}
