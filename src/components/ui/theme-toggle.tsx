"use client";

import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { onTheme, setTheme, themeNow, type Light } from "./theme";
import "./theme-toggle.css";

export const useTheme = (): Light => useSyncExternalStore(onTheme, themeNow, () => "dark");

/** A sun that is covered by a disc to become a moon. The new light spreads over the page from the button itself. */
export function ThemeToggle() {
  const theme = useTheme(), next = theme === "dark" ? "light" : "dark";
  function flip(e: React.MouseEvent<HTMLButtonElement>) {
    const b = e.currentTarget.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, change = () => flushSync(() => setTheme(next));
    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { change(); return; }
    const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    void document.startViewTransition(change).ready.then(() => {
      document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 620, easing: "cubic-bezier(0.4, 0, 0.1, 1)", pseudoElement: "::view-transition-new(root)" });
    }).catch(() => undefined);
  }
  return (
    <button type="button" className="tt" onClick={flip} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`} suppressHydrationWarning>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <mask id="tt-bite"><rect width="24" height="24" fill="#fff" /><circle className="tt-shade" cx="24" cy="2" r="7" fill="#000" /></mask>
        <circle className="tt-disc" cx="12" cy="12" r="5" fill="currentColor" mask="url(#tt-bite)" />
        <g className="tt-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M12 1.8v2.4" transform={`rotate(${a} 12 12)`} />)}</g>
      </svg>
    </button>
  );
}
