"use client";

import { useEffect, useRef } from "react";
import { initialState, retrievability, review } from "@/daily/fsrs";
import { LexicalIndex, stem, tokenize } from "@/daily/lexical";
import { clamp01, rng } from "@/motion/curves";
import type { EntryKind } from "@/daily/types";
import { onTheme } from "../ui/theme";
import { PAST } from "./log-depth-data";

/**
 * What is behind the line you are writing: everything you wrote before it.
 *
 * The lines lie on a plane that runs away from today, and the plane moves,
 * because days pass. A line dims as it goes by the app's own memory model
 * (daily/fsrs.ts), so one you confirmed lasts longer. What lights up while you
 * type is the app's own search (daily/lexical.ts). Touching a line does what a
 * review does. And a line you add drops into the front row and pushes every
 * other day one step back.
 */
const START = Date.UTC(2026, 11, 28), DAY = 864e5, SIZE = 34, PAD = 26, TALL = SIZE * 1.5 + PAD * 2, GAP = 62, K = 0.92, SPEED = 0.16;
/** How many days ago a row is, by how far back it has gone. */
const daysAt = (depth: number) => Math.max(0, 1.4 * depth + 0.29 * depth * depth);
type Word = { root: string; x: number; w: number };
type Sprite = { sharp: HTMLCanvasElement; soft: HTMLCanvasElement };
type Line = {
  id: string; ago: number; kind: EntryKind; text: string; stability: number; pace: number; words: Word[]; w: number; x: number;
  plain?: Sprite; hot?: Sprite; lit: number; rise: number; since: number; from: number;
};
type Row = { lines: Line[]; span: number };
export type Added = { n: number; text: string; kind: EntryKind };

function memoryOf(ago: number, confirmed = 0) {
  let state = initialState(new Date(START - ago * DAY).toISOString());
  for (let i = 1; i <= confirmed; i++) state = review(state, 3, new Date(START - (ago - (ago * i) / (confirmed + 1.5)) * DAY).toISOString());
  return { stability: state.stability, pace: 1 / (confirmed ? confirmed + 1.5 : 1) };
}

export function LogDepth({ text, found, gone, added }: { text: string; found: number | null; gone: number[]; added: Added | null }) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef({ text, found, gone, added }), wake = useRef(() => {});
  useEffect(() => { now.current = { text, found, gone, added }; wake.current(); }, [text, found, gone, added]);

  useEffect(() => {
    const el = ref.current, g = el?.getContext("2d");
    if (!el || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches, family = getComputedStyle(el).fontFamily, font = `500 ${SIZE}px ${family}`;
    const index = new LexicalIndex(), rand = rng(9), all: Line[] = []; let rows: Row[] = [];
    let w = 0, h = 0, base = 1, raf = 0, last = 0, seen = true, flow = 0, speed = 0, push = 0, over = false, asked = "", hits = new Map<string, Set<string>>(), lastAdded = now.current.added?.n ?? 0, quiet = 0;
    let ink = "#e8e8ec", hue: Record<EntryKind, string> = { worked: "", learned: "", decided: "", task: "" };
    const eye = { x: 0, y: 0, tx: 0, ty: 0 }, dpr = Math.min(2, window.devicePixelRatio || 1);
    const ease = (a: number, b: number, half: number, dt: number) => b + (a - b) * Math.exp((-0.6931 * dt) / half);

    function measure(l: Line) {
      g!.font = font; let x = 0; const space = g!.measureText(" ").width;
      l.words = l.text.split(" ").map((t) => { const width = g!.measureText(t).width, at = { root: tokenize(t).map(stem).join(" "), x, w: width }; x += width + space; return at; });
      l.w = x - space;
    }
    function make(id: string, ago: number, kind: EntryKind, line: string, confirmed = 0): Line {
      index.upsert(id, line, []); return { id, ago, kind, text: line, ...memoryOf(ago, confirmed), words: [], w: 0, x: 0, lit: 0, rise: 0, since: Infinity, from: 0 };
    }
    PAST.forEach(([ago, kind, line, confirmed], i) => all.push(make(String(i), ago, kind, line, confirmed)));

    function place(row: Row, shift = 0) { let x = 0; for (const l of row.lines) { l.x = x; x += l.w + GAP; } row.span = x; for (const l of row.lines) l.x -= x / 2 - shift; }
    /** Newest first, a handful to a row. Each row repeats sideways, so it fills the screen at any distance. */
    function lay() {
      for (const l of all) measure(l);
      const small = w < 760, count = small ? 11 : 14; base = small ? 0.62 : 0.88 * Math.min(1.5, Math.max(0.82, w / 1440));
      const queue = [...all].sort((a, b) => a.ago - b.ago); rows = [];
      const total = queue.length; for (let i = 0; i < count; i++) { const row = { lines: queue.slice(Math.round((i * total) / count), Math.round(((i + 1) * total) / count)), span: 0 }; place(row, (rand() - 0.5) * 500); rows.push(row); }
    }
    function colours() {
      const s = getComputedStyle(document.documentElement), v = (n: string) => s.getPropertyValue(n).trim();
      ink = v("--ink") || ink; hue = { worked: v("--worked"), learned: v("--learned"), decided: v("--decided"), task: v("--task") };
      for (const l of all) l.plain = l.hot = undefined;
    }
    /** Text is drawn once, in focus and out of it, and then only moved. */
    function mint(l: Line, colour: string): Sprite {
      const q = Math.min(2.4, base * 1.15 * dpr), draw = (blur: number) => {
        const c = document.createElement("canvas"); c.width = Math.ceil((l.w + PAD * 2) * q); c.height = Math.ceil(TALL * q);
        const k = c.getContext("2d")!; k.scale(q, q); k.font = font; k.textBaseline = "middle"; if (blur) k.filter = `blur(${blur * q}px)`; k.fillStyle = colour; k.fillText(l.text, PAD, TALL / 2); return c;
      };
      return { sharp: draw(0), soft: draw(3) };
    }
    const patch = document.createElement("canvas"); patch.width = 480; patch.height = 120;
    const pg = patch.getContext("2d"); if (pg) { pg.filter = "blur(12px)"; pg.fillRect(30, 30, 420, 60); }

    const depthOf = (i: number) => { const n = rows.length, d = (i + flow) % n; return d < 0 ? d + n : d; };

    function step(dt: number) {
      const { text: typing, found: it, added: add } = now.current;
      if (typing !== asked) { asked = typing; hits = new Map(index.search(asked).hits.map((x) => [x.id, new Set(x.matched)])); }
      if (add && add.n !== lastAdded) {
        lastAdded = add.n;
        // The next row to arrive carries the new line in its middle. The plane is pushed just far enough to bring it in.
        const line = make(`added-${add.n}`, 0, add.kind, add.text); measure(line); all.push(line); line.rise = 1; line.since = 0;
        const next = rows.map((_, i) => i).sort((a, b) => depthOf(b) - depthOf(a))[0]!, row = rows[next]!, half = Math.floor(row.lines.length / 2);
        row.lines = [...row.lines.slice(0, half), line, ...row.lines.slice(half)]; place(row); const off = line.x + line.w / 2; for (const l of row.lines) l.x -= off;
        push += rows.length - depthOf(next) + 0.95;
      }
      const moved = push * (1 - Math.exp(-dt * 3.2)); push -= moved;
      // Time stands still while you read an old line or decide about one.
      speed = ease(speed, still || over || it !== null ? 0 : SPEED, 0.5, dt); flow += speed * dt + moved;
      eye.x = ease(eye.x, eye.tx, 0.32, dt); eye.y = ease(eye.y, eye.ty, 0.32, dt);
      for (const l of all) {
        const up = l.kind === "decided" && it !== null && l.ago === it, hit = hits.has(l.id);
        l.lit = ease(l.lit, hit || up ? 1 : 0, hit ? 0.08 : 0.28, dt);
        const fresh = l.since < 1.1 && l.id.startsWith("added") && l.rise > 0; l.rise = ease(l.rise, up ? 1 : 0, up ? 0.16 : fresh ? 0.42 : 0.26, dt); if (l.rise < 0.002) l.rise = 0;
        if (l.since !== Infinity) l.since += dt;
      }
      if (!still && !over && it === null && (quiet += dt) > 2.2) { quiet = 0; const l = all[Math.floor(rand() * all.length)]!; if (l.since === Infinity) l.since = 0; }
    }

    const boxes: Array<[Line, number, number, number, number]> = [];
    function draw() {
      g!.clearRect(0, 0, w, h); boxes.length = 0;
      const small = w < 760, floor = h - (small ? 24 : 32), top = small ? 16 : 20, cx = w / 2, busy = now.current.found !== null, n = rows.length, k = K + eye.y * 0.01, pitch = SIZE * 1.17 * base;
      const raised: Array<[Line, number, number, number, number]> = [];
      const order = rows.map((row, i) => ({ row, d: depthOf(i) })).sort((a, b) => b.d - a.d);
      for (const { row, d: raw } of order) {
        const d = raw - 0.7, s = base * k ** d, y = floor - (pitch * (1 - k ** d)) / (1 - k);
        const edge = clamp01(raw / 0.7) * clamp01((n - raw) / 2.4) * clamp01((y - top) / 34); if (edge < 0.01) continue;
        const span = row.span * s, mid = cx + eye.x * 90 * s, copies = Math.ceil((w / 2 + Math.abs(mid - cx)) / span + 0.5);
        for (let c = -copies; c <= copies; c++) for (const l of row.lines) {
          const x = mid + (l.x + c * row.span) * s, wide = l.w * s; if (x > w + 30 || x + wide < -30) continue;
          if (l.rise > 0.01 && c === 0) { raised.push([l, x, y, s, edge]); continue; }
          paint(l, x, y, s, edge, busy ? 0.5 : 1, d); boxes.push([l, x, y - 17 * s, x + wide, y + 17 * s]);
        }
      }
      for (const [l, x0, y0, s0, edge] of raised) {
        // The line in question leaves its place in the past and comes up to the box. A new one makes the same trip the other way.
        const near = Math.min(small ? 0.66 : 1.1 * Math.max(1, base), (w - 48) / l.w), r = l.rise, s = s0 + (near - s0) * r, y = y0 + (floor - (small ? 12 : 18) - y0) * r, x = x0 + ((w - l.w * near) / 2 - x0) * r;
        g!.globalCompositeOperation = "destination-out"; g!.globalAlpha = r; g!.drawImage(patch, x - 56, y - 30 * s - 30, l.w * s + 112, 60 * s + 60); g!.globalCompositeOperation = "source-over";
        paint(l, x, y, s, Math.max(edge, r), 1, 0);
      }
      g!.globalAlpha = 1;
    }
    function paint(l: Line, x: number, y: number, s: number, edge: number, dim: number, depth: number) {
      const fresh = l.since < 9 ? clamp01(1 - l.since / 2.6) : 0, days = Math.min(l.since * 5, daysAt(depth)) * l.pace, known = retrievability(days, l.stability);
      const strength = Math.max(clamp01(0.07 + 0.52 * known ** 2.1) * dim, l.lit * 0.7, l.rise), sharp = clamp01(known * 1.3 - 0.2 + l.lit + fresh + l.rise), high = TALL * s * 0.88, wide = (l.w + PAD * 2) * s, left = x - PAD * s;
      const put = (sp: Sprite, a: number) => { if (sharp > 0.1) { g!.globalAlpha = a * (sharp > 0.86 ? 1 : sharp); g!.drawImage(sp.sharp, left, y - high / 2, wide, high); } if (sharp <= 0.86) { g!.globalAlpha = a * (1 - sharp); g!.drawImage(sp.soft, left, y - high / 2, wide, high); } };
      l.plain ??= mint(l, ink); put(l.plain, strength * edge);
      const whole = Math.max(fresh * 0.95, l.rise * 0.6), roots = hits.get(l.id);
      if (whole > 0.02 || l.lit > 0.02) {
        l.hot ??= mint(l, hue[l.kind]);
        if (whole > 0.02) { g!.globalAlpha = whole * edge; g!.drawImage(l.hot.sharp, left, y - high / 2, wide, high); }
        if (roots && l.lit > 0.02) for (const word of l.words) {
          if (!word.root.split(" ").some((q) => roots.has(q))) continue;
          const px = l.hot.sharp.width / (l.w + PAD * 2), sx = (word.x + PAD - 4) * px, sw = (word.w + 8) * px;
          g!.globalAlpha = l.lit * edge; g!.drawImage(l.hot.sharp, sx, 0, sw, l.hot.sharp.height, x + (word.x - 4) * s, y - high / 2, (word.w + 8) * s, high);
        }
      }
      if (l.kind === "decided" && l.ago && now.current.gone.includes(l.ago)) { g!.globalAlpha = 0.9 * edge; g!.strokeStyle = hue.decided; g!.lineWidth = Math.max(1.2, 2.6 * s); g!.beginPath(); g!.moveTo(x, y); g!.lineTo(x + l.w * s, y); g!.stroke(); }
    }

    const frame = (t: number) => {
      raf = 0; const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
      if (still) for (let i = 0; i < 60; i++) step(0.05); else step(dt);
      draw(); if (!still && seen && !document.hidden) go();
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    wake.current = go;
    const size = () => { const b = el.getBoundingClientRect(); if (Math.abs(b.width - w) < 1 && b.height === h) return; w = b.width; h = b.height; el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = "high"; lay(); colours(); go(); };
    const look = (e: PointerEvent) => {
      if (still) return;
      const b = el.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top; over = py > 0 && py < b.height && px > 0 && px < b.width;
      // Going back to a line is how you remember it, so touching one does what a review does: it is fresh again.
      if (over) for (const [l, x0, y0, x1, y1] of boxes) if (px > x0 && px < x1 && py > y0 && py < y1) l.since = 0;
      if (e.pointerType === "touch") { over = false; return; }
      eye.tx = -(e.clientX / window.innerWidth - 0.5); eye.ty = e.clientY / window.innerHeight - 0.4;
    };
    const shown = () => { last = 0; go(); }, left = () => { over = false; }, relight = () => { colours(); go(); };
    const ro = new ResizeObserver(size), io = new IntersectionObserver(([e]) => { seen = Boolean(e?.isIntersecting); if (seen) shown(); });
    ro.observe(el); io.observe(el); const offTheme = onTheme(relight);
    window.addEventListener("pointermove", look, { passive: true }); window.addEventListener("pointerdown", look, { passive: true }); document.documentElement.addEventListener("pointerleave", left); document.addEventListener("visibilitychange", shown);
    void document.fonts?.ready.then(() => { if (w) { lay(); colours(); go(); } });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); offTheme(); window.removeEventListener("pointermove", look); window.removeEventListener("pointerdown", look); document.documentElement.removeEventListener("pointerleave", left); document.removeEventListener("visibilitychange", shown); };
  }, []);

  return <canvas ref={ref} className="lg-depth" aria-hidden="true" />;
}
