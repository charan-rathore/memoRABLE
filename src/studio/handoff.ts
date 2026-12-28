/** A document passed from the home page to the studio. It lives in memory only, so a reload forgets it. */
let waiting: { text: string; label: string } | null = null;
export const sendToStudio = (text: string, label: string) => { waiting = { text, label }; };
export const takeForStudio = () => { const next = waiting; waiting = null; return next; };
