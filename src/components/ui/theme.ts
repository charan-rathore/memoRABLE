/** Dark is the default. A choice is kept in this browser and applied before the first paint, so the page never flashes. */
export type Light = "dark" | "light";
export const THEME_KEY = "memorable.theme.v1";
export const THEME_BEFORE_PAINT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
export const themeNow = (): Light => (typeof document !== "undefined" && document.documentElement.dataset.theme === "light" ? "light" : "dark");
export function onTheme(run: () => void) { window.addEventListener("memorable:theme", run); return () => window.removeEventListener("memorable:theme", run); }
export function setTheme(next: Light) {
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch { /* lasts as long as the page */ }
  window.dispatchEvent(new Event("memorable:theme"));
}
