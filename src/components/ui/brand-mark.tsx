"use client";

import { useEffect, useRef } from "react";

const LEGS = [3, 13.5, 24], REST = ["var(--ink)", "#a2a2aa", "#5e5e66"], HUES = ["var(--worked, #8ab4ff)", "var(--learned, #f5c451)", "var(--decided, #ff8f6b)"];
/** A leg of the m, with its arch. `up` is how far it has been pulled above its resting height. */
const leg = (i: number, up: number) => { const top = 5.5 - up * 3; return i === 0 ? `M3 21.5V${top.toFixed(2)}` : `M${LEGS[i - 1]} ${(top + 5.25).toFixed(2)}a5.25 5.25 0 0 1 10.5 0V21.5`; };

/**
 * The memoRABLE mark: an m whose three legs are today, a while ago and long
 * ago, so each is fainter than the last. Touch a leg and it comes back: it
 * stands up, takes the colour of a kind of memory, and settles on a spring.
 */
export function BrandMark({ size = 22, title = "memoRABLE mark" }: { size?: number | string; title?: string }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    if (!svg || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches !== false || typeof IntersectionObserver === "undefined") return;
    const area = svg.closest("a, button") ?? svg, paths = [0, 1, 2].map((i) => svg.querySelector<SVGPathElement>(`[data-leg="${i}"]`)!);
    const at = [0, 0, 0], speed = [0, 0, 0], want = [0, 0, 0];
    let raf = 0, last = 0; const timers: number[] = [];
    const frame = (t: number) => {
      raf = 0; const dt = Math.min(0.032, last ? (t - last) / 1000 : 0.016); last = t; let busy = false;
      for (let i = 0; i < 3; i++) {
        for (let n = 0; n < 4; n++) { speed[i]! += ((want[i]! - at[i]!) * 420 - speed[i]! * 15) * (dt / 4); at[i]! += speed[i]! * (dt / 4); }
        paths[i]!.setAttribute("d", leg(i, at[i]!));
        if (Math.abs(speed[i]!) > 0.01 || Math.abs(want[i]! - at[i]!) > 0.002) busy = true;
      }
      if (busy) raf = requestAnimationFrame(frame); else last = 0;
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    const set = (i: number, on: number) => { want[i] = on; paths[i]!.style.stroke = on > 0.45 ? HUES[i]! : ""; go(); };
    const wave = () => { timers.splice(0).forEach(clearTimeout); [2, 1, 0].forEach((i, n) => { timers.push(window.setTimeout(() => set(i, 1), n * 110), window.setTimeout(() => set(i, 0), n * 110 + 340)); }); };
    const move = (e: Event) => { const p = e as PointerEvent; if (p.pointerType === "touch") return; const b = svg.getBoundingClientRect(), x = ((p.clientX - b.left) / b.width) * 27; LEGS.forEach((l, i) => set(i, Math.exp(-(((Math.min(27, Math.max(0, x)) - l) / 5) ** 2)))); };
    const leave = () => [0, 1, 2].forEach((i) => set(i, 0));
    area.addEventListener("pointermove", move); area.addEventListener("pointerleave", leave); area.addEventListener("pointerdown", wave);
    const seen = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { seen.disconnect(); timers.push(window.setTimeout(wave, 500)); } }, { threshold: 0.6 });
    seen.observe(svg);
    return () => { cancelAnimationFrame(raf); timers.forEach(clearTimeout); seen.disconnect(); area.removeEventListener("pointermove", move); area.removeEventListener("pointerleave", leave); area.removeEventListener("pointerdown", wave); };
  }, []);

  return (
    <svg ref={ref} viewBox="0 0 27 24" {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })} fill="none" strokeWidth="5" strokeLinecap="round" style={{ display: "block", flex: "none", width: size, height: "auto", overflow: "visible" }}>
      {[2, 1, 0].map((i) => <path key={i} data-leg={i} d={leg(i, 0)} stroke={REST[i]} style={{ transition: "stroke 220ms" }} />)}
    </svg>
  );
}
