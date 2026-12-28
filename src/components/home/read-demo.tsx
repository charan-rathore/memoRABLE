"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { read, type Item, type ItemKind } from "@/reader/read";
import { sendToStudio } from "@/studio/handoff";
import { SAMPLES } from "./read-samples";
import "./read-demo.css";

const GROUPS: Array<{ kind: ItemKind; name: string; hue: string }> = [
  { kind: "number", name: "Numbers", hue: "learned" }, { kind: "decision", name: "Decided", hue: "decided" }, { kind: "task", name: "To do", hue: "task" },
  { kind: "date", name: "Dates", hue: "worked" }, { kind: "risk", name: "Could go wrong", hue: "err" }, { kind: "question", name: "Still open", hue: "ink-3" },
];
const HUE = Object.fromEntries(GROUPS.map((g) => [g.kind, g.hue])) as Partial<Record<ItemKind, string>>;
const calm = () => typeof window === "undefined" || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The part of an item worth setting large, and the rest of the sentence. */
function face(i: Item) {
  if (i.kind === "number") return { big: i.value ?? "", was: i.before, rest: i.label ?? i.text };
  if (i.kind === "date") return { big: i.when ?? "", rest: i.label ?? i.text.replace(new RegExp(`\\s*(?:on )?${(i.when ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`), " ").replace(/\s+([.,])/g, "$1").trim() };
  return { rest: i.kind === "task" && i.owner ? i.text.replace(new RegExp(`^${i.owner}\\s+(?:still\\s+)?(?:will|to|should|must|needs? to)\\s+`, "i"), (m) => (m ? "" : m)).replace(/^./, (c) => c.toUpperCase()) : i.text };
}

/**
 * A document on one side, what matters in it on the other. Every piece comes
 * out of the line it was read from, and pointing at it shows you that line.
 * It is the real reader (src/reader) on real text, so editing it just works.
 */
export function ReadDemo({ onOpen }: { onOpen: (text: string, label: string) => void }) {
  const [sample, setSample] = useState(SAMPLES[0]!), [text, setText] = useState(sample.text), [run, setRun] = useState(0);
  const [reached, setReached] = useState(0), [point, setPoint] = useState<[number, number] | null>(null);
  const root = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null), own = text !== sample.text;
  const lines = useMemo(() => text.split("\n"), [text]), reading = useMemo(() => read(text), [text]);
  const items = reading.items.filter((i) => HUE[i.kind]), done = reached >= lines.length;
  const mark = useMemo(() => { const m = new Map<number, string>(); for (const i of reading.items) if (HUE[i.kind]) for (let n = i.from; n <= i.to; n++) m.set(n, HUE[i.kind]!); return m; }, [reading]);

  // It starts reading when you get there, and again when you pick another document.
  useEffect(() => {
    const el = root.current; if (!el) return;
    if (calm() || typeof IntersectionObserver === "undefined") { setReached(Infinity); return; }
    let raf = 0, from = 0; const total = SAMPLES.find((s) => s.id === sample.id)!.text.split("\n").length, time = 900 + total * 90;
    const tick = (t: number) => { from ||= t; const p = Math.min(1, (t - from) / time); setReached(p === 1 ? Infinity : p * total); if (p < 1) raf = requestAnimationFrame(tick); };
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { io.disconnect(); raf = requestAnimationFrame(tick); } }, { threshold: 0.35 });
    io.observe(el); return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [sample.id, run]);

  const pick = (id: string) => { const next = SAMPLES.find((s) => s.id === id)!; setReached(0); setPoint(null); setSample(next); setText(next.text); setRun((n) => n + 1); };
  const write = (value: string) => { setReached(Infinity); setText(value); };
  const lineBox = useCallback((n: number) => page.current?.querySelector<HTMLElement>(`[data-n="${n}"]`)?.getBoundingClientRect() ?? null, []);
  const over = (e: React.PointerEvent) => { for (const el of page.current?.querySelectorAll<HTMLElement>("[data-n]") ?? []) { const b = el.getBoundingClientRect(); if (e.clientY >= b.top && e.clientY < b.bottom) { const n = Number(el.dataset.n); setPoint(mark.has(n) ? [n, n] : null); return; } } };

  return (
    <div className="rd" ref={root}>
      <div className="rd-bar">
        <div className="rd-tabs" role="group" aria-label="Sample documents">
          {SAMPLES.map((s) => <button key={s.id} type="button" aria-pressed={s.id === sample.id} onClick={() => pick(s.id)}>{s.name}</button>)}
        </div>
        <p>{own ? "Reading your version." : sample.hint}</p>
      </div>

      <div className="rd-panes">
        <div className="rd-doc">
          <div className="rd-page" ref={page} onPointerLeave={() => setPoint(null)}>
            <div className="rd-lines" aria-hidden="true">
              {lines.map((l, i) => { const n = i + 1, hue = mark.get(n), on = point && n >= point[0] && n <= point[1]; return (
                <div key={i} data-n={n} data-read={(hue && n <= reached) || undefined} data-on={on || undefined} style={hue ? ({ "--k": `var(--${hue})` } as React.CSSProperties) : undefined}>{l || "\u200b"}</div>
              ); })}
              {!done && reached > 0 && <i className="rd-eye" style={{ top: `${(reached / lines.length) * 100}%` }} />}
            </div>
            <textarea aria-label="Sample document. Edit it and the reading changes." value={text} onChange={(e) => write(e.target.value)} onPointerMove={over} spellCheck={false} />
          </div>
        </div>

        <div className="rd-out" aria-label="What it found" role="region">
          {GROUPS.map((g) => { const mine = items.filter((i) => i.kind === g.kind); return mine.length > 0 && (
            <section key={g.kind} data-kind={g.kind} style={{ "--k": `var(--${g.hue})` } as React.CSSProperties}>
              <h3><i aria-hidden="true" />{g.name}</h3>
              <ul>{mine.map((i) => <Piece key={sample.id + run + i.kind + i.from + (own ? i.text : i.text)} item={i} on={i.from <= reached} fly={!own} lineBox={lineBox} lit={Boolean(point && i.to >= point[0] && i.from <= point[1])} hover={(at) => setPoint(at)} />)}</ul>
            </section>
          ); })}
          {items.length === 0 && <p className="rd-none">Nothing to act on yet. Write a sentence with a number, a date or a decision in it.</p>}
          {reading.checks.map((c) => <p key={c.text} className="rd-check" data-ok={c.ok} data-shown={done} role="status"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={c.ok ? "M3 8.5l3.2 3.2L13 4.8" : "M8 3v6M8 12.2v.3"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>{c.text}</p>)}
        </div>
      </div>

      <div className="rd-take">
        <button type="button" className="btn pri" onClick={() => onOpen(text, sample.file)}>Open this sample</button>
        <Link href="/studio" className="rd-link" onClick={() => sendToStudio(text, sample.file)}>Make postcards, an email or a spreadsheet</Link>
        <Link href="/story" className="rd-link">See one told as a story</Link>
      </div>
    </div>
  );
}

function Piece({ item, on, fly, lit, hover, lineBox }: { item: Item; on: boolean; fly: boolean; lit: boolean; hover: (at: [number, number] | null) => void; lineBox: (n: number) => DOMRect | null }) {
  const ref = useRef<HTMLLIElement>(null), was = useRef(on), f = face(item);
  useLayoutEffect(() => {
    const el = ref.current; if (!el || !on || was.current) { was.current = on; return; }
    was.current = true; const from = lineBox(item.from), to = el.getBoundingClientRect(); if (!fly || !from || !el.animate) return;
    const dx = from.left - to.left, dy = from.top + from.height / 2 - (to.top + to.height / 2);
    el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(0.94)`, opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: "none", opacity: 1 }], { duration: 760, easing: "cubic-bezier(0.22, 1, 0.3, 1)" });
  }, [on, fly, item.from, lineBox]);
  return (
    <li ref={ref} data-on={on} data-lit={lit || undefined} data-done={item.done || undefined} onPointerEnter={() => hover([item.from, item.to])} onPointerLeave={() => hover(null)}>
      {f.big ? <strong>{f.was && <s>{f.was}</s>}{f.big}</strong> : null}
      <span>{f.rest}</span>
      {(item.owner || item.due) && <small>{item.owner && <b>{item.owner}</b>}{item.due && <em>{item.due}</em>}</small>}
      <a aria-hidden="true">{item.from}</a>
    </li>
  );
}
