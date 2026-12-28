"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clashBetween, settles } from "@/daily/clash";
import { stem } from "@/daily/lexical";
import { highlight } from "../today/compose";
import { Glyph } from "../today/glyph";
import type { EntryKind } from "@/daily/types";

type Line = { id: number; day: string; kind: EntryKind; text: string; why: string; replacedBy?: string };

const SAMPLE: Line[] = [
  { id: 6, day: "10 Dec", kind: "worked", text: "Fixed the hydration mismatch on the pricing page", why: "server dates were UTC" },
  { id: 5, day: "4 Dec", kind: "decided", text: "Request timeout is 5 seconds", why: "slowest good request took 3.1" },
  { id: 4, day: "28 Nov", kind: "learned", text: "revalidateTag only purges the Data Cache", why: "static pages need revalidatePath" },
  { id: 3, day: "19 Nov", kind: "decided", text: "Use npm in the monorepo", why: "one less tool to install" },
  { id: 2, day: "7 Nov", kind: "decided", text: "Store sessions in Redis", why: "we already run it for the queue" },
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
export function LogHero({ onStart }: { onStart: () => void }) {
  const [lines, setLines] = useState(SAMPLE);
  const [text, setText] = useState("");
  const [bothHold, setBothHold] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const touched = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  // It writes one line for you, once, and never over your own.
  useEffect(() => {
    const example = TRY[0]!;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setText(example); return; }
    let n = 0, timer = window.setTimeout(function next() {
      if (touched.current) return;
      setText(example.slice(0, ++n));
      if (n < example.length) timer = window.setTimeout(next, example[n] === " " ? 110 : 52);
    }, 900);
    return () => window.clearTimeout(timer);
  }, []);

  const typed = text.trim();
  const found = useMemo(() => (bothHold === typed ? null : clashIn(lines, typed)), [lines, typed, bothHold]);
  const order = found ? [found.line, ...lines.filter((l) => l !== found.line)] : lines;

  function write(value: string) { touched.current = true; setSaid(null); setText(value); }
  function save(replaces?: Line) {
    if (!typed) return;
    touched.current = true;
    const id = Math.max(...lines.map((l) => l.id)) + 1;
    const added: Line = { id, day: "Today", kind: replaces || settles(typed) ? "decided" : "worked", text: typed, why: replaces ? `replaces “${replaces.text}”` : "" };
    setLines([
      added,
      ...lines.map((l) => (l === replaces ? { ...l, replacedBy: typed } : l)),
    ].slice(0, 6));
    setSaid(replaces?.day ?? null);
    setText("");
    setBothHold(null);
  }

  return (
    <section className="lg" aria-labelledby="lg-h">
      <div className="lg-top">
        <h1 id="lg-h">Your log knows when you change your mind</h1>
        <div className="lg-say">
          <p>Write a line when you decide, learn or fix something at work. If it contradicts an older line, memoRABLE shows you both and asks which one holds.</p>
          <button type="button" className="lg-start" onClick={onStart}>Start your log</button>
        </div>
      </div>

      <div className="lg-page">
        <form className="lg-new" onSubmit={(e) => { e.preventDefault(); if (!found) save(); }}>
          <span className="lg-day">Today</span>
          <Glyph kind={found || settles(typed) ? "decided" : "worked"} />
          <input
            ref={input}
            value={text}
            onChange={(e) => write(e.target.value)}
            onFocus={() => { touched.current = true; }}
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
              <p>You decided something else on {found.line.day}. Does this replace it?</p>
              <button type="button" onClick={() => save(found.line)}>Yes, replace it</button>
              <button type="button" onClick={() => { touched.current = true; setBothHold(typed); }}>No, both hold</button>
            </>
          ) : said ? (
            <p>Replaced. The old line is kept, so you can still look up what was true on {said}.</p>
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
        <p className="lg-foot">A sample log. Yours starts empty and stays in this browser.</p>
      </div>
    </section>
  );
}
