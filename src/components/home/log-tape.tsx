"use client";

import { useEffect, useRef } from "react";
import { bezier, damp, decayFromHalfLife, EASE_IO, rng, span } from "@/motion/curves";
import type { EntryKind } from "@/daily/types";

/**
 * Three months of the sample log on one strip. Every mark is a line someone
 * wrote, in its kind's shape and hue. Write a decision and light runs back
 * through them, wakes the decisions on its way, and stops at the one that no
 * longer agrees. Point at a day to see what it held.
 */
const DAYS = 90, LAST = Date.UTC(2026, 11, 28);
const HUE: Record<EntryKind, string> = { worked: "138,180,255", learned: "245,196,81", decided: "201,162,255", task: "94,224,181" };
type Mark = { ago: number; row: number; kind: EntryKind; lit: number; up: number };

/** The same strip every time. Weekends are quiet, and the lines in the list below are really on it. */
function strip(known: Map<number, EntryKind>): Mark[] {
  const r = rng(7), out: Mark[] = [];
  for (let ago = 1; ago < DAYS; ago++) {
    const day = new Date(LAST - ago * 864e5).getUTCDay(), roll = r();
    const n = day === 0 || day === 6 ? (roll > 0.86 ? 1 : 0) : Math.floor(roll * 4.9);
    const own = known.get(ago);
    for (let row = 0; row < Math.max(n, own ? 1 : 0); row++) {
      const k = r();
      out.push({ ago, row, kind: own && row === 0 ? own : k < 0.52 ? "worked" : k < 0.68 ? "learned" : k < 0.8 ? "decided" : "task", lit: 0, up: 0 });
    }
  }
  return out;
}
const dayName = (ago: number) => new Date(LAST - ago * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function LogTape({ known, found, gone }: { known: Array<[number, EntryKind]>; found: number | null; gone: number[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ found, gone });
  const wake = useRef<() => void>(() => {});
  useEffect(() => { now.current = { found, gone }; wake.current(); }, [found, gone]);

  useEffect(() => {
    const el = canvas.current, g = el?.getContext("2d");
    if (!el || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const marks = strip(new Map(known)), font = getComputedStyle(el).fontFamily;
    let w = 0, h = 0, raf = 0, last = 0, seen = true, began = 0, target: number | null = null, shown: number | null = null, line = 0, pointer = -1;

    const size = () => {
      const box = el.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      w = box.width; h = box.height; el.width = Math.round(w * d); el.height = Math.round(h * d); g.setTransform(d, 0, 0, d, 0, 0); go();
    };
    const span0 = () => (w < 700 ? 62 : DAYS);
    const xOf = (ago: number) => w - 12 - ago * ((w - 24) / span0());

    function shape(kind: EntryKind, x: number, y: number, s: number, hollow = false) {
      g!.beginPath();
      if (kind === "learned") { g!.moveTo(x, y - s * 1.15); g!.lineTo(x + s * 1.15, y); g!.lineTo(x, y + s * 1.15); g!.lineTo(x - s * 1.15, y); g!.closePath(); }
      else if (kind === "decided") g!.roundRect(x - s * 0.92, y - s * 0.92, s * 1.84, s * 1.84, s * 0.4);
      else g!.arc(x, y, kind === "task" ? s * 0.8 : s, 0, 7);
      if (kind === "task" || hollow) { g!.lineWidth = Math.max(1.1, s * 0.38); g!.stroke(); } else g!.fill();
    }

    function thread(from: number, to: number, floor: number, much: number, alpha: number) {
      const y0 = floor - 20, y1 = floor - 10, top = -12, steps = 60, lean = (to - from) * 0.12;
      g!.beginPath(); g!.lineWidth = 2; g!.lineCap = "round"; g!.strokeStyle = `rgba(${HUE.decided},${alpha})`;
      for (let i = 0; i <= steps * much; i++) {
        const p = i / steps, at = bezier({ x: from, y: y0 }, { x: from + lean, y: top }, { x: to - lean, y: top }, { x: to, y: y1 }, p);
        if (i) g!.lineTo(at.x, at.y); else g!.moveTo(at.x, at.y);
      }
      g!.stroke();
    }

    function frame(t: number) {
      raf = 0;
      const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
      const want = now.current.found, slow = decayFromHalfLife(0.11);
      if (want !== target) { target = want; began = t; if (want !== null) { shown = want; line = 0; } }
      const run = target === null ? 0 : still ? 9 : (t - began) / 1000, far = shown === null ? 0 : xOf(shown), home = xOf(0);
      // It walks back at an even pace, so a decision from long ago takes longer to reach.
      const walk = 0.35 + (Math.abs(home - far) / Math.max(1, w)) * 1.3, at = target === null ? null : home + (far - home) * EASE_IO(span(run, 0, walk));
      const pull = target === null ? 0 : EASE_IO(span(run, walk, walk + 0.55));
      line = target === null ? damp(line, 0, slow, dt) : pull;
      let moving = target !== null && run < walk + 0.8;

      g!.clearRect(0, 0, w, h);
      const floor = h - 32, tall = w < 700 ? 9 : 13.5, s = w < 700 ? 3 : 4.4;
      g!.font = `400 12.5px ${font}`; g!.fillStyle = "rgba(161,161,170,0.9)"; g!.textAlign = "left";
      for (let ago = 1; ago < span0(); ago++) { const d = new Date(LAST - ago * 864e5); if (d.getUTCDate() === 1 && xOf(ago) > 8 && xOf(ago) < w - 70) g!.fillText(d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), xOf(ago) - 3, h - 6); }
      g!.textAlign = "right"; g!.fillStyle = "#f4f4f5"; g!.fillText("Today", w - 6, h - 6);

      let held = 0, heldAgo = 0;
      for (const m of marks) {
        if (m.ago >= span0()) continue;
        const x = xOf(m.ago), isIt = shown === m.ago && m.row === 0 && m.kind === "decided", passed = at !== null && x >= at;
        const near = at === null ? 0 : Math.exp(-(((x - at) / 34) ** 2)) * (1 - pull), reach = pointer < 0 ? 0 : Math.exp(-(((x - pointer) / 40) ** 2));
        const lit = isIt ? Math.max(line, near) : Math.max(near, reach * 0.75, passed && m.kind === "decided" ? 0.42 * (1 - pull * 0.6) : 0);
        const up = isIt ? line * 1 : reach * 0.5 + near * 0.6;
        m.lit = still ? lit : damp(m.lit, lit, slow, dt); m.up = still ? up : damp(m.up, up, slow, dt);
        if (Math.abs(m.lit - lit) + Math.abs(m.up - up) > 0.004) moving = true;
        if (pointer >= 0 && Math.abs(x - pointer) < (w - 24) / span0() / 2) { held++; heldAgo = m.ago; }
        const dim = target !== null ? 0.24 : 0.58, old = now.current.gone.includes(m.ago) && m.row === 0 && m.kind === "decided";
        const a = old && !isIt ? 0.8 : dim + (1 - dim) * m.lit; g!.fillStyle = g!.strokeStyle = `rgba(${HUE[m.kind]},${a})`;
        shape(m.kind, x, floor - m.row * tall - m.up * 14, s * (1 + (isIt ? 0.8 : 0.3) * m.lit), old);
      }

      // Drawn from the old line to the new one: it is the past that speaks up. A replaced line keeps a faint thread.
      for (const ago of now.current.gone) if (ago < span0()) thread(xOf(ago), home, floor, 1, 0.28);
      if (shown !== null && shown < span0() && line > 0.004) thread(far, home, floor, line, 0.25 + 0.7 * line);
      g!.fillStyle = g!.strokeStyle = target !== null || now.current.gone.length ? `rgb(${HUE.decided})` : "rgba(244,244,245,0.75)";
      shape("decided", home, floor, s * (1.35 + 0.45 * line));

      if (held) { const text = `${dayName(heldAgo)}, ${held} ${held === 1 ? "line" : "lines"}`; g!.textAlign = pointer < 90 ? "left" : pointer > w - 90 ? "right" : "center"; g!.fillStyle = "#f4f4f5"; g!.fillText(text, pointer, 16); }
      if (line > 0.004 && target === null) moving = true;
      if (moving && seen && !document.hidden) go();
    }
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    wake.current = () => { last = 0; go(); };

    const point = (e: PointerEvent) => { pointer = e.clientX - el.getBoundingClientRect().left; wake.current(); };
    const leave = () => { pointer = -1; wake.current(); };
    const ro = new ResizeObserver(size), io = new IntersectionObserver(([e]) => { seen = Boolean(e?.isIntersecting); if (seen) wake.current(); });
    ro.observe(el); io.observe(el); el.addEventListener("pointermove", point); el.addEventListener("pointerleave", leave);
    void document.fonts?.ready.then(() => wake.current());
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); el.removeEventListener("pointermove", point); el.removeEventListener("pointerleave", leave); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the sample never changes; `found` and `gone` arrive through the ref.
  }, []);

  return <canvas ref={canvas} className="lg-tape" aria-hidden="true" />;
}
