"use client";

import { useEffect, useRef } from "react";
import { clamp01, rng } from "@/motion/curves";
import type { EntryKind } from "@/daily/types";

/**
 * The sample log as a khipu, the knotted cords the Inca kept records on. A
 * cord is a day and a knot is a line. Today's cord hangs into the box you
 * write in.
 *
 * Nothing here follows a drawn curve. The main cord is a catenary carrying a
 * wave (u_tt = c²·u_xx − k·u − d·u_t); the days are chains of points held at
 * fixed distances under gravity; the thread between two decisions is a rope
 * thrown from one to the other, and it hangs where its own length lets it.
 */
const LAST = Date.UTC(2026, 11, 28), DAYS = 78, SEG = 9;
const DYE: Record<EntryKind, [number, number, number]> = { worked: [138, 180, 255], learned: [245, 196, 81], decided: [201, 162, 255], task: [94, 224, 181] };
const WOOL: [number, number, number] = [206, 196, 178];
type P = { x: number; y: number; px: number; py: number };
type Knot = { kind: EntryKind; at: number; lit: number };
type Cord = { ago: number; pts: P[]; seg: number; knots: Knot[]; tone: number; lit: number; curl: number };
type Rope = { ago: number; pts: P[]; born: number; state: "thrown" | "tied" | "let go" };

const dayName = (ago: number) => new Date(LAST - ago * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const ink = (c: [number, number, number], a: number, tone = 1) => `rgba(${c.map((v) => Math.round(Math.min(255, v * tone))).join(",")},${a})`;
const free = (x: number, y: number): P => ({ x, y, px: x, py: y });

/** Verlet: the next place is this one, plus how far it just moved, plus gravity. */
function fall(p: P, dt: number, g: number, keep: number) {
  const vx = (p.x - p.px) * keep, vy = (p.y - p.py) * keep;
  p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + g * dt * dt;
}
/** Two neighbours are always `len` apart (or, for a slack rope, never further). `hold` is how much the first one gives way. */
function tie(a: P, b: P, len: number, hold: number, slack = false) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6;
  if (slack && d < len) return;
  const k = (d - len) / d;
  a.x += dx * k * hold; a.y += dy * k * hold; b.x -= dx * k * (1 - hold); b.y -= dy * k * (1 - hold);
}

export function LogCords({ known, found, gone, typed }: { known: Array<[number, EntryKind]>; found: number | null; gone: number[]; typed: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ found, gone, typed });
  const wake = useRef<(what?: "typed") => void>(() => {});
  useEffect(() => { const key = now.current.typed !== typed; now.current = { found, gone, typed }; wake.current(key ? "typed" : undefined); }, [found, gone, typed]);

  useEffect(() => {
    const el = canvas.current, g = el?.getContext("2d");
    if (!el || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches, font = getComputedStyle(el).fontFamily, own = new Map(known);
    let w = 0, h = 0, small = false, step = 14, home = 104, cords: Cord[] = [], ropes: Rope[] = [], raf = 0, last = 0, left = 0, clock = 0, seen = true, calm = 0;
    let target: number | null = null, front = -1, fresh = 0;
    let u = new Float32Array(0), v = new Float32Array(0);
    const hand = { x: -1, y: -1, vx: 0, vy: 0, held: null as null | { c: Cord; i: number } };

    const xOf = (ago: number) => home + ago * step;
    // y = a·cosh(x/a): what a cord does when it is held at its two ends.
    const sag = (x: number) => { const mid = w / 2, a = w * 1.9; return (small ? 25 : 27) + a * (Math.cosh(mid / a) - Math.cosh((x - mid) / a)); };
    const wave = (ago: number) => u[Math.min(u.length - 1, Math.max(0, Math.round(ago)))] ?? 0;
    const lean = (ago: number) => (wave(ago - 1) - wave(ago + 1)) * 0.9;

    function build() {
      const r = rng(23); cords = [];
      u = new Float32Array(DAYS + 4); v = new Float32Array(DAYS + 4);
      const row = small ? 17 : 27;
      for (let ago = 0; ago < DAYS && xOf(ago) < w - 8; ago++) {
        const day = new Date(LAST - ago * 864e5).getUTCDay(), roll = r(), pick = [r(), r(), r(), r(), r()], long = r(), tone = 0.72 + r() * 0.3, mine = own.get(ago);
        const n = ago === 0 ? 0 : Math.max(mine ? 1 : 0, day === 0 || day === 6 ? (roll > 0.88 ? 1 : 0) : Math.floor(roll * 4.7));
        if (!n && ago) continue;
        // A phone has room for fewer cords. The days in the list below always stay.
        if (small && ago && !mine && (step * (ago - (cords.at(-1)?.ago ?? 0)) < 9 || [...own.keys()].some((k) => k > ago && step * (k - ago) < 9))) continue;
        const len = ago === 0 ? h - sag(xOf(0)) : Math.min(h - sag(xOf(ago)) - (small ? 12 : 16) - long * 30, 34 + n * row + long * (small ? 20 : 46)), knots: Knot[] = [];
        for (let i = 0; i < n; i++) {
          const k = pick[i]!, kind: EntryKind = mine && i === 0 ? mine : k < 0.5 ? "worked" : k < 0.68 ? "learned" : k < 0.8 ? "decided" : "task";
          knots.push({ kind, at: Math.min(0.94, (18 + i * row + pick[4 - i]! * 9) / len), lit: 0 });
        }
        const seg = len / SEG, x = xOf(ago), y = sag(x), pts: P[] = [];
        // They start gathered at the cord and drop.
        for (let i = 0; i <= SEG; i++) pts.push(free(x + (i ? (r() - 0.5) * 16 : 0), y + (still ? i * seg : i * 3)));
        cords.push({ ago, pts, seg, knots, tone, lit: 0, curl: pick[2]! * 6.3 });
      }
      ropes = []; if (still) { for (let i = 0; i < 500; i++) move(1 / 120); }
    }
    const size = () => {
      const box = el.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), was = w;
      w = box.width; h = box.height; small = w < 700; home = small ? 20 : 104; step = (w - home - (small ? 12 : 22)) / ((small ? 56 : DAYS) - 1);
      el.width = Math.round(w * d); el.height = Math.round(h * d); g.setTransform(d, 0, 0, d, 0, 0);
      if (was !== w) build(); go();
    };

    /** Cord remembers how it was twisted, so it never hangs quite straight. */
    const bend = (c: Cord, i: number) => (i ? Math.sin(c.curl + i * 1.25) * (small ? 0.8 : 1.7) * (0.4 + i / SEG) : 0);
    const shape = (c: Cord) => c.pts.map((p, i) => free(p.x + bend(c, i), p.y));
    /** A point on a cord, `t` of the way down, with the way it runs there. */
    function on(c: Cord, t: number) {
      const f = clamp01(t) * SEG, i = Math.min(SEG - 1, Math.floor(f)), a = c.pts[i]!, b = c.pts[i + 1]!, m = f - i;
      const ax = a.x + bend(c, i), bx = b.x + bend(c, i + 1);
      return { x: ax + (bx - ax) * m, y: a.y + (b.y - a.y) * m, turn: Math.atan2(b.y - a.y, bx - ax) - Math.PI / 2, i, m };
    }
    const cordOf = (ago: number) => cords.find((c) => c.ago === ago);
    const decided = (ago: number) => { const c = cordOf(ago), k = c?.knots.find((x) => x.kind === "decided"); return c && k ? { c, k, ...on(c, k.at) } : null; };
    const todayAt = () => (small ? 0.6 : 0.56);

    function move(dt: number) {
      clock += dt; calm += dt;
      // The wave on the main cord. One day is one unit of length.
      for (let i = 1; i < u.length - 1; i++) v[i]! += (4200 * (u[i - 1]! - 2 * u[i]! + u[i + 1]!) - 26 * u[i]! - 2.6 * v[i]!) * dt;
      for (let i = 1; i < u.length - 1; i++) u[i]! += v[i]! * dt;

      const want = now.current.found;
      if (want !== target) {
        for (const r of ropes) if (r.ago === target && r.state !== "let go") r.state = now.current.gone.includes(r.ago) ? "tied" : "let go";
        target = want; calm = 0; front = want === null ? -1 : 0;
        if (want !== null) { v[1]! += 900; v[2]! += 700; }
      }
      // The news travels back along the cord. It takes longer to reach something decided long ago.
      if (front >= 0 && target !== null) {
        const before = front; front += dt * (30 + target * 0.75);
        for (const c of cords) if (c.ago > before && c.ago <= front) {
          c.lit = c.knots.some((k) => k.kind === "decided") ? 1 : 0.45;
          for (let i = 2; i <= SEG; i++) c.pts[i]!.px -= (small ? 0.35 : 0.6) * (i / SEG);
        }
        if (front >= target) {
          front = -1; const from = decided(target);
          if (from) {
            for (let i = 1; i <= SEG; i++) from.c.pts[i]!.px += 2.2 * (i / SEG);
            ropes = ropes.filter((r) => r.ago !== target);
            ropes.push({ ago: target, pts: Array.from({ length: 30 }, () => free(from.x, from.y)), born: clock, state: "thrown" });
          }
        }
      }

      const gravity = 1500, keep = Math.exp(-1.5 * dt);
      for (const c of cords) {
        const root = c.pts[0]!; root.x = xOf(c.ago) + lean(c.ago); root.y = sag(root.x) + wave(c.ago);
        c.lit += ((hand.held?.c === c ? 1.2 : hand.x >= 0 && Math.abs(root.x - hand.x) < step * 0.75 && !hand.held ? 0.85 : target === c.ago ? 1 : 0) - c.lit) * (1 - Math.exp(-3.2 * dt));
        for (let i = 1; i <= SEG; i++) {
          const p = c.pts[i]!; fall(p, dt, gravity, keep);
          // A hand moving through them drags them along.
          if (hand.x >= 0 && !hand.held) {
            const near = Math.exp(-((p.x - hand.x) ** 2 + (p.y - hand.y) ** 2) / 900), out = (p.x - root.x) / (i * c.seg);
            // The further it already leans that way, the less a brush can do, so it never goes over the top.
            p.x += hand.vx * near * dt * 0.22 * Math.max(0, 1 - Math.max(0, out * Math.sign(hand.vx)) / 0.6);
          }
        }
        for (let pass = 0; pass < 7; pass++) {
          if (hand.held?.c === c) { const p = c.pts[hand.held.i]!; p.x += (hand.x - p.x) * 0.6; p.y += (hand.y - p.y) * 0.6; }
          if (c.ago === 0) { const end = c.pts[SEG]!; end.x = home; end.y = h; }
          for (let i = 0; i < SEG; i++) tie(c.pts[i]!, c.pts[i + 1]!, c.seg, i ? 0.5 : 0);
        }
        // Pull one and the main cord feels it.
        if (hand.held?.c === c) { const pull = Math.hypot(c.pts[1]!.x - root.x, c.pts[1]!.y - root.y) - c.seg; v[c.ago]! += Math.max(-1, Math.min(1, pull)) * 220 * dt + (hand.y > c.pts[hand.held.i]!.y ? 90 * dt : 0); }
      }

      const today = cordOf(0), end = today && on(today, todayAt());
      for (const r of ropes) {
        const from = decided(r.ago); if (!from || !end) continue;
        const gap = Math.hypot(end.x - from.x, end.y - from.y), s = still ? 1 : clamp01((clock - r.born) / (0.42 + gap / 2100)), n = r.pts.length - 1;
        // A rope this much longer than the gap hangs `drop` below it (the shallow catenary: extra = 8·drop²/3·gap).
        const drop = (r.state === "tied" ? 0.2 : 0.13) * h, len = (gap + (8 * drop * drop) / (3 * gap)) * Math.max(0.02, s) / n;
        for (const p of r.pts) fall(p, dt, gravity * (s < 1 ? 0.35 : 1), keep);
        const a = r.pts[0]!, b = r.pts[n]!, up = Math.min(from.y, end.y) * 0.62;
        for (let pass = 0; pass < 70; pass++) {
          if (r.state !== "let go") { a.x = from.x; a.y = from.y; }
          // Thrown: the loose end flies a parabola until it reaches today.
          b.x = from.x + (end.x - from.x) * s; b.y = from.y + (end.y - from.y) * s - 4 * up * s * (1 - s);
          for (let i = 0; i < n; i++) tie(r.pts[i]!, r.pts[i + 1]!, len, i ? 0.5 : r.state === "let go" ? 0.5 : 0, true);
        }
        if (s >= 1 && r.born > 0) { r.born = still ? r.born : -9; if (!still) { for (let i = 1; i < SEG; i++) today.pts[i]!.px += 1.6; v[1]! += 260; } fresh = 1; }
      }
      ropes = ropes.filter((r) => r.state !== "let go" || r.pts[0]!.y < h + 60);
      fresh *= Math.exp(-2.2 * dt);
      hand.vx *= Math.exp(-14 * dt); hand.vy *= Math.exp(-14 * dt);
    }

    function run(pts: P[]) {
      g!.beginPath(); g!.moveTo(pts[0]!.x, pts[0]!.y);
      for (let i = 1; i < pts.length - 1; i++) g!.quadraticCurveTo(pts[i]!.x, pts[i]!.y, (pts[i]!.x + pts[i + 1]!.x) / 2, (pts[i]!.y + pts[i + 1]!.y) / 2);
      g!.lineTo(pts.at(-1)!.x, pts.at(-1)!.y);
    }
    /** Two plies twisted together: a round body, then the dark line where one ply crosses the other. */
    function yarn(pts: P[], dye: [number, number, number], a: number, thick: number, tone = 1) {
      run(pts); g!.lineCap = "round"; g!.lineJoin = "round";
      g!.strokeStyle = ink(dye, a, tone); g!.lineWidth = thick; g!.stroke();
      g!.save(); g!.lineCap = "butt"; g!.setLineDash([thick * 0.55, thick * 1.15]); g!.strokeStyle = `rgba(0,0,0,${0.42 * a})`; g!.lineWidth = thick; g!.stroke(); g!.restore();
    }
    function wrap(x: number, y: number, rx: number, ry: number, tilt: number, dye: [number, number, number], a: number) {
      g!.beginPath(); g!.ellipse(x, y, rx, ry, tilt, 0, 7); g!.fillStyle = ink(dye, a, 0.52); g!.fill();
      g!.beginPath(); g!.ellipse(x - rx * 0.08, y - ry * 0.22, rx * 0.88, ry * 0.7, tilt, 0, 7); g!.fillStyle = ink(dye, a); g!.fill();
    }
    /** The knots are the ones khipu really use: a single, a figure-of-eight and a long knot of several turns. A task is a loop not pulled tight yet. */
    function knot(kind: EntryKind, x: number, y: number, turn: number, s: number, a: number, loose = false) {
      const dye = DYE[kind]; g!.save(); g!.translate(x, y); g!.rotate(turn);
      if (loose || kind === "task") {
        const k = loose ? 1.25 : 1; g!.lineCap = "round"; g!.lineWidth = s * 0.62; g!.strokeStyle = ink(dye, a);
        g!.beginPath(); g!.moveTo(0, -s * 2.1 * k); g!.bezierCurveTo(s * 2.5 * k, -s * 0.7, s * 1.7 * k, s * 1.9, -s * 0.1, s * 1.05); g!.bezierCurveTo(-s * 1.7 * k, s * 0.3, -s * 1.1 * k, -s * 1.2, s * 0.5, s * 0.1); g!.bezierCurveTo(s * 1.1, s * 0.8, s * 0.5, s * 1.5, 0, s * 2.1 * k); g!.stroke();
      } else if (kind === "decided") for (let i = 0; i < 4; i++) wrap(0, (i - 1.5) * s * 0.92, s * 1.25, s * 0.62, -0.24, dye, a);
      else if (kind === "learned") { wrap(-s * 0.42, -s * 0.62, s * 0.98, s * 0.72, 0.62, dye, a); wrap(s * 0.42, s * 0.62, s * 0.98, s * 0.72, 0.62, dye, a); }
      else { wrap(0, 0, s * 1.12, s * 0.92, -0.4, dye, a); g!.beginPath(); g!.moveTo(-s * 0.75, s * 0.42); g!.quadraticCurveTo(0, -s * 0.1, s * 0.72, -s * 0.5); g!.lineWidth = s * 0.26; g!.strokeStyle = ink(dye, a * 0.9, 0.4); g!.stroke(); }
      g!.restore();
    }

    function draw() {
      g!.clearRect(0, 0, w, h);
      const s = small ? 3.1 : 4.6, quiet = target !== null || hand.held ? 0.42 : 1, old = now.current.gone;
      g!.font = `400 12.5px ${font}`; g!.fillStyle = "rgba(161,161,170,0.9)"; g!.textAlign = "center";
      let label: Cord | null = null;
      for (const c of cords) if (hand.x >= 0 && Math.abs(xOf(c.ago) - hand.x) < step * 0.75 && (!label || Math.abs(xOf(c.ago) - hand.x) < Math.abs(xOf(label.ago) - hand.x))) label = c;
      if (hand.held) label = hand.held.c;
      for (let ago = 1; ago < DAYS; ago++) { const d = new Date(LAST - ago * 864e5), x = xOf(ago); if (d.getUTCDate() === 1 && x < w - 24 && !(label && Math.abs(xOf(label.ago) - x) < 90)) g!.fillText(d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), x, 13); }

      for (const c of cords) {
        const a = Math.min(1, (c.ago === 0 ? 0.95 : 0.62 * quiet) + c.lit * 0.5);
        yarn(shape(c), WOOL, a, small ? 1.5 : 2.3, c.ago ? c.tone : 1);
        for (const k of c.knots) {
          const p = on(c, k.at), isIt = k.kind === "decided" && c.ago === target, gone = k.kind === "decided" && old.includes(c.ago);
          k.lit += ((isIt ? 1 : 0) - k.lit) * 0.12;
          knot(k.kind, p.x, p.y, p.turn, s * (1 + k.lit * 0.55), gone ? 0.6 : Math.min(1, 0.86 * quiet + c.lit * 0.6 + k.lit), gone);
        }
      }
      // The main cord is thicker, plied, and drawn last so the days are tied over it.
      const cord: P[] = []; for (let x = -6; x <= w + 6; x += 9) { const ago = (x - home) / step; cord.push(free(x + (ago > 0 ? lean(ago) : 0), sag(x) + (ago > 0 ? wave(ago) : 0))); }
      yarn(cord, WOOL, 1, small ? 3.4 : 5, 0.95);
      for (const c of cords) { const p = c.pts[0]!; wrap(p.x, p.y, small ? 1.9 : 2.7, small ? 2.6 : 3.9, 0.16, WOOL, 1); }

      for (const r of ropes) yarn(r.pts, DYE.decided, r.state === "thrown" ? 0.96 : 0.5, small ? 1.6 : 2.4);
      const today = cordOf(0);
      if (today) {
        const p = on(today, todayAt()), settled = ropes.some((r) => r.born < 0 || still) || old.length > 0;
        if (settled) knot("decided", p.x, p.y, p.turn, s * (1.35 + fresh * 0.5), 1);
        else if (now.current.typed) knot("task", p.x, p.y, p.turn, s * (0.8 + Math.min(1, now.current.typed / 24) * 0.6), 0.9);
      }
      if (label && label.ago) { const n = label.knots.length, x = Math.max(60, Math.min(w - 60, xOf(label.ago))); g!.fillStyle = "#f4f4f5"; g!.fillText(`${dayName(label.ago)}, ${n} ${n === 1 ? "line" : "lines"}`, x, 13); }
    }

    /** Asleep when nothing moves: no frames are drawn for a page that is only being read. */
    function resting() {
      if (front >= 0 || hand.held || fresh > 0.02 || calm < 1.2) return false;
      for (const c of cords) for (const p of c.pts) if (Math.abs(p.x - p.px) + Math.abs(p.y - p.py) > 0.012) return false;
      for (const r of ropes) for (const p of r.pts) if (Math.abs(p.x - p.px) + Math.abs(p.y - p.py) > 0.02) return false;
      return true;
    }
    function frame(t: number) {
      raf = 0; left = Math.min(0.05, left + (t - (last || t)) / 1000); last = t;
      if (still) { for (let i = 0; i < 260; i++) move(1 / 120); left = 0; draw(); return; }
      while (left >= 1 / 120) { move(1 / 120); left -= 1 / 120; }
      draw(); if (seen && !document.hidden && !resting()) go();
    }
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    wake.current = (what) => { calm = 0; last = 0; if (what === "typed" && !still && v.length) { v[1]! += 46; const c = cordOf(0); if (c) for (let i = 2; i < SEG; i++) c.pts[i]!.px += (now.current.typed % 2 ? 1 : -1) * 0.35; } go(); };

    const place = (e: PointerEvent) => { const b = el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; if (hand.x >= 0) { hand.vx = Math.max(-900, Math.min(900, (x - hand.x) * 60)); hand.vy = Math.max(-900, Math.min(900, (y - hand.y) * 60)); } hand.x = x; hand.y = y; calm = 0; if (!raf) last = 0; go(); };
    const leave = () => { if (hand.held) return; hand.x = hand.y = -1; calm = 0; go(); };
    const grab = (e: PointerEvent) => {
      place(e); if (still) return;
      let best = 26, held: typeof hand.held = null;
      for (const c of cords) if (c.ago) for (let i = 2; i <= SEG; i++) { const d = Math.hypot(c.pts[i]!.x - hand.x, c.pts[i]!.y - hand.y); if (d < best) { best = d; held = { c, i }; } }
      if (held) { hand.held = held; el.setPointerCapture(e.pointerId); el.style.cursor = "grabbing"; }
    };
    const drop = (e: PointerEvent) => { hand.held = null; el.style.cursor = ""; if (e.pointerType !== "mouse") leave(); calm = 0; go(); };
    const ro = new ResizeObserver(size), io = new IntersectionObserver(([e]) => { seen = Boolean(e?.isIntersecting); if (seen) wake.current(); });
    ro.observe(el); io.observe(el);
    el.addEventListener("pointermove", place); el.addEventListener("pointerleave", leave); el.addEventListener("pointerdown", grab); el.addEventListener("pointerup", drop); el.addEventListener("pointercancel", drop);
    void document.fonts?.ready.then(() => wake.current());
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); el.removeEventListener("pointermove", place); el.removeEventListener("pointerleave", leave); el.removeEventListener("pointerdown", grab); el.removeEventListener("pointerup", drop); el.removeEventListener("pointercancel", drop); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the sample never changes; `found`, `gone` and `typed` arrive through the ref.
  }, []);

  return <canvas ref={canvas} className="lg-cords" aria-hidden="true" />;
}
