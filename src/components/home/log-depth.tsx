"use client";

import { useEffect, useRef } from "react";
import { initialState, retrievability, review } from "@/daily/fsrs";
import { LexicalIndex, stem, tokenize } from "@/daily/lexical";
import { clamp01, rng } from "@/motion/curves";
import type { EntryKind } from "@/daily/types";
import { PAST } from "./log-depth-data";

/**
 * What is behind the line you are writing: everything you wrote before it.
 *
 * The lines lie on a plane that runs away from today, edge to edge. How bright one is comes
 * from the app's own memory model (daily/fsrs.ts), so a line you never came
 * back to is dimmer than one you confirmed. What lights up while you type is
 * the app's own search (daily/lexical.ts), word by word. And now and then a
 * faded line is checked again, comes back, and starts to fade once more.
 */
const HUE: Record<EntryKind, [number, number, number]> = { worked: [138, 180, 255], learned: [245, 196, 81], decided: [255, 143, 107], task: [94, 224, 181] };
const START = Date.UTC(2026, 11, 28), DAY = 864e5, SHARP = 34, K = 0.92, TALL = SHARP * 1.5 + 52;
type Sprite = { img: HTMLCanvasElement; soft: HTMLCanvasElement; w: number };
type Row = {
  id: string; ago: number; kind: EntryKind; text: string; stability: number; x: number; z: number;
  words: Array<{ t: string; root: string; x: number; w: number }>; w: number; plain: Sprite | null; hot: Sprite | null;
  box: number[]; lit: number; rise: number; back: number;
};

/** What the model says about a line after its confirmations, the last of them a third of the way back. */
function stabilityOf(ago: number, confirmed = 0) {
  let state = initialState(new Date(START - ago * DAY).toISOString());
  for (let i = 1; i <= confirmed; i++) state = review(state, 3, new Date(START - (ago - (ago * i) / (confirmed + 1.5)) * DAY).toISOString());
  return { stability: state.stability, since: confirmed ? ago / (confirmed + 1.5) : ago };
}

export function LogDepth({ text, found, gone }: { text: string; found: number | null; gone: number[] }) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef({ text, found, gone }), wake = useRef(() => {});
  useEffect(() => { now.current = { text, found, gone }; wake.current(); }, [text, found, gone]);

  useEffect(() => {
    const el = ref.current, g = el?.getContext("2d");
    if (!el || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches, sans = getComputedStyle(el).fontFamily, font = `500 ${SHARP}px ${sans}`;
    const index = new LexicalIndex(), rand = rng(9), rows: Row[] = [];
    let w = 0, h = 0, base = 1, raf = 0, last = 0, clock = 0, seen = true, asked = "", hits = new Map<string, Set<string>>(), next = 2.4;
    // A soft-edged patch that dims what is behind the raised line. Drawn once: blurring every frame is slow.
    const clearing = document.createElement("canvas"); clearing.width = 480; clearing.height = 120;
    const soft = clearing.getContext("2d"); if (soft) { soft.filter = "blur(12px)"; soft.fillRect(30, 30, 420, 60); }
    const eye = { x: 0, y: 0, tx: 0, ty: 0 };

    PAST.forEach(([ago, kind, line, confirmed], i) => {
      const id = String(i), { stability, since } = stabilityOf(ago, confirmed);
      index.upsert(id, line, []);
      rows.push({ id, ago, kind, text: line, stability, x: 0, z: 0, words: [], w: 0, plain: null, hot: null, box: [0, 0, 0, 0], lit: 0, rise: 0, back: since });
    });

    function lay() {
      g!.font = font; const small = w < 760;
      for (const r of rows) {
        let x = 0; r.words = r.text.split(" ").map((t) => { const width = g!.measureText(t).width, at = { t, root: tokenize(t).map(stem).join(" "), x, w: width }; x += width + g!.measureText(" ").width; return at; });
        r.w = x; r.plain = r.hot = null;
      }
      // Newest first, filling each row from edge to edge. Rows further back are smaller, so they hold more.
      let z = 0; const queue = [...rows].sort((a, b) => a.ago - b.ago); base = small ? 0.62 : 0.88 * Math.min(1.5, Math.max(0.82, w / 1440));
      while (queue.length) {
        const room = w / (base * K ** z), gap = 62; let x = -room / 2 - rand() * 220;
        while (x < room / 2 && queue.length) { const r = queue.shift()!; r.x = x; r.z = z; x += r.w + gap; }
        if (x < room / 2) for (const r of rows) if (r.z === z) r.z = -1;
        z++;
      }
    }
    /** Text is drawn once, in focus and out of it, then only moved. */
    function mint(r: Row, hue: [number, number, number] | null): Sprite {
      const pad = 26, q = Math.min(2.6, Math.max(0.6, base * (r.kind === "decided" ? 1.1 : K ** r.z)) * Math.min(2, window.devicePixelRatio || 1));
      const make = (blur: number) => { const c = document.createElement("canvas"); c.width = Math.ceil((r.w + pad * 2) * q); c.height = Math.ceil((SHARP * 1.5 + pad * 2) * q); const k = c.getContext("2d")!; k.scale(q, q); k.font = font; k.textBaseline = "middle"; if (blur) k.filter = `blur(${blur * q}px)`; k.fillStyle = hue ? `rgb(${hue})` : "#e8e8ec"; k.fillText(r.text, pad, SHARP * 0.75 + pad); return c; };
      return { img: make(0), soft: make(3.4), w: r.w };
    }

    const size = () => { const b = el.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); w = b.width; h = b.height; el.width = Math.round(w * d); el.height = Math.round(h * d); g.setTransform(d, 0, 0, d, 0, 0); lay(); go(); };

    function step(dt: number) {
      clock += dt;
      const ease = (a: number, b: number, half: number) => b + (a - b) * Math.exp((-0.6931 * dt) / half);
      if (now.current.text !== asked) { asked = now.current.text; hits = new Map(index.search(asked).hits.map((x) => [x.id, new Set(x.matched)])); }
      eye.x = ease(eye.x, eye.tx, 0.35); eye.y = ease(eye.y, eye.ty, 0.35);
      for (const r of rows) {
        const isIt = r.kind === "decided" && r.ago === now.current.found;
        r.lit = ease(r.lit, hits.has(r.id) || isIt ? 1 : 0, hits.has(r.id) ? 0.09 : 0.3); r.rise = ease(r.rise, isIt ? 1 : 0, isIt ? 0.2 : 0.3);
        if (!still) r.back += dt * (r.back < r.ago ? 5 : 0);
      }
      // Something half forgotten is checked again. One second here is five days, by the same curve.
      if (!still && clock > next && !now.current.found) { next = clock + 1.5; const faded = rows.filter((r) => r.back >= r.ago && r.z > 0); const r = faded[Math.floor(rand() * faded.length)]; if (r) r.back = 0; }
    }

    function draw() {
      g!.clearRect(0, 0, w, h);
      const small = w < 760, floor = h - (small ? 26 : 34), top = small ? 26 : 34, busy = now.current.found !== null, cx = w / 2;
      const order = [...rows].sort((a, b) => a.rise - b.rise || b.z - a.z);
      for (const r of order) {
        if (r.z < 0 && r.rise < 0.01) continue;
        // Every row back is smaller by the same factor, and so is the gap behind it, so rows never collide.
        const step = K + eye.y * 0.01, s0 = step ** Math.max(0, r.z), back = base * s0, pitch = SHARP * 1.17 * base;
        const y0 = floor - (pitch * (1 - s0)) / (1 - step), x0 = cx + (r.x + eye.x * 90) * back;
        // The line you are contradicting leaves its place in the past and comes up to the box.
        const near = Math.min(small ? 0.66 : 1.1 * Math.max(1, base), (w - 48) / r.w), s = back + (near - back) * r.rise, y = y0 + (floor - (small ? 14 : 22) - y0) * r.rise, x = x0 + ((w - r.w * near) / 2 - x0) * r.rise;
        r.box = [x, y - 17 * s, x + r.w * s, y + 17 * s];
        if (y < top - 8 || x > w + 40 || x + r.w * s < -40) continue;
        const known = retrievability(r.back, r.stability), fresh = r.back < r.ago ? clamp01(1 - r.back / 9) : 0;
        const edge = clamp01((y - top) / 60), dim = busy ? 0.55 : 1, a = edge * clamp01(0.05 + 0.5 * known ** 2.1 + fresh * 0.42) * dim;
        const sharp = clamp01(known * 1.25 - 0.18 + r.lit + fresh);
        if (r.rise > 0.02) { g!.globalCompositeOperation = "destination-out"; g!.globalAlpha = r.rise; g!.drawImage(clearing, x - 56, y - 30 * s - 30, r.w * s + 112, 60 * s + 60); g!.globalCompositeOperation = "source-over"; }
        r.plain ??= mint(r, null);
        const put = (sp: Sprite, alpha: number) => { const ph = TALL * s * 0.86, px = x - 26 * s, pw = (r.w + 52) * s; if (sharp > 0.12) { g!.globalAlpha = alpha * (sharp > 0.85 ? 1 : sharp); g!.drawImage(sp.img, px, y - ph / 2, pw, ph); } if (sharp <= 0.85) { g!.globalAlpha = alpha * (1 - sharp); g!.drawImage(sp.soft, px, y - ph / 2, pw, ph); } };
        put(r.plain, Math.min(1, a + r.lit * 0.2 * edge + r.rise * 0.8));
        const color = r.lit > 0.01 || fresh > 0.01;
        if (color) {
          r.hot ??= mint(r, HUE[r.kind]);
          const roots = hits.get(r.id), all = fresh > 0.01 || r.rise > 0.01;
          for (const word of r.words) {
            const on = roots && word.root.split(" ").some((q) => roots.has(q)), v = Math.max(on ? r.lit : 0, all ? Math.max(fresh * 0.85, r.rise * 0.55) : 0) * edge; if (v < 0.01) continue;
            g!.save(); g!.beginPath(); g!.rect(x + (word.x - 5) * s, y - 40 * s, (word.w + 10) * s, 80 * s); g!.clip(); g!.globalAlpha = Math.min(1, v); g!.drawImage(r.hot.img, x - 26 * s, y - (TALL * s * 0.86) / 2, (r.w + 52) * s, TALL * s * 0.86); g!.restore();
          }
        }
        if (r.kind === "decided" && now.current.gone.includes(r.ago)) { g!.globalAlpha = 0.9 * edge; g!.strokeStyle = `rgb(${HUE.decided})`; g!.lineWidth = Math.max(1.2, 2.6 * s); g!.beginPath(); g!.moveTo(x, y); g!.lineTo(x + r.w * s, y); g!.stroke(); }
      }
      g!.globalAlpha = 1;
    }

    // Fading is slow, so every other frame is enough until someone does something.
    let odd = false, moved = 0;
    const lively = () => clock - moved < 0.8 || rows.some((r) => (r.rise > 0.01 && r.rise < 0.99) || (r.lit > 0.02 && r.lit < 0.98));
    const frame = (t: number) => {
      raf = 0; const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
      if (still) for (let i = 0; i < 40; i++) step(0.05); else step(dt);
      if (still || lively() || (odd = !odd)) draw(); if (!still && seen && !document.hidden) go();
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    wake.current = go;
    const look = (e: PointerEvent) => {
      if (still) return;
      moved = clock;
      // Going back to a line is how you remember it, so touching one does what a review does: it is fresh again.
      const b = el.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
      if (py > 0 && py < b.height) for (const r of rows) if (r.z >= 0 && px > r.box[0]! && px < r.box[2]! && py > r.box[1]! && py < r.box[3]!) r.back = 0;
      if (e.pointerType === "touch") return;
      eye.tx = -(e.clientX / window.innerWidth - 0.5); eye.ty = e.clientY / window.innerHeight - 0.4;
    };
    const shown = () => { last = 0; go(); };
    const ro = new ResizeObserver(size), io = new IntersectionObserver(([e]) => { seen = Boolean(e?.isIntersecting); if (seen) shown(); });
    ro.observe(el); io.observe(el); window.addEventListener("pointermove", look, { passive: true }); window.addEventListener("pointerdown", look, { passive: true }); document.addEventListener("visibilitychange", shown);
    void document.fonts?.ready.then(() => { lay(); go(); });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); window.removeEventListener("pointermove", look); window.removeEventListener("pointerdown", look); document.removeEventListener("visibilitychange", shown); };
  }, []);

  return <canvas ref={ref} className="lg-depth" aria-hidden="true" />;
}
