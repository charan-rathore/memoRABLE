/** Breaks a document into the units a person would point at: a heading, a list item, a sentence. Every unit knows its lines. */
export type Unit = {
  kind: "heading" | "item" | "pair" | "row" | "sentence";
  text: string;
  /** 1-based, inclusive. */
  from: number;
  to: number;
  section: string;
  /** A ticked or empty checkbox, when the item has one. */
  box?: "done" | "open";
  /** The heading cells above a table row, or the name in "Name: value". */
  key?: string;
  heads?: string[];
  cells?: string[];
  numbered?: boolean;
};

const ABBREVIATION = /(?:\b(?:mr|mrs|ms|dr|prof|sr|jr|vs|etc|inc|ltd|co|corp|no|fig|approx|dept|est|st|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)|\b(?:e\.g|i\.e|a\.m|p\.m|u\.s|u\.k)|\b[A-Z])\.$/i;

/** Sentence ends, without being fooled by "3.1 seconds", "e.g." or "J. Smith". Returns [start, end) offsets. */
export function sentences(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = []; let start = 0;
  for (const m of text.matchAll(/[.!?]+["')\]]*(?=\s+|$)/g)) {
    const end = m.index + m[0].length, rest = text.slice(end).trimStart();
    if (rest && (ABBREVIATION.test(text.slice(start, end)) || /^[a-z]/.test(rest))) continue;
    if (text.slice(start, end).trim()) out.push([start, end]);
    start = end;
  }
  if (text.slice(start).trim()) out.push([start, text.length]);
  return out.map(([a, b]) => { while (a < b && /\s/.test(text[a]!)) a++; return [a, b]; });
}

const HEADING = /^\s{0,3}#{1,6}\s+(.+?)\s*#*$/, BULLET = /^(\s*)(?:[-*•–‣]|(\d{1,3})[.)])\s+(.+)$/, BOX = /^\[([ xX✓-]?)\]\s+/;
/** "Due date: 14 August". The name is short, has no verb-like tail and no sentence inside it. */
const PAIR = /^([A-Z][\p{L}\p{N} /&'()#.%-]{0,38}?)\s*[:：]\s+(\S.*)$/u;
const plain = (s: string) => s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, "$1$2").replace(/(^|\W)[*_]([^*_]+)[*_](?=\W|$)/g, "$1$2").replace(/`([^`]+)`/g, "$1").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").trim();

export function split(source: string): Unit[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n"), units: Unit[] = [];
  let section = "", soft = false, heads: string[] | null = null, para: Array<[text: string, line: number]> = [], fence = false;

  const flush = () => {
    if (!para.length) return;
    // A title with no markup only covers the list under it. The paragraph after that list is ordinary text again.
    const last = units.at(-1);
    if (soft && last?.kind === "item" && para[0]![1] - last.to > 1) { section = ""; soft = false; }
    let joined = ""; const starts: Array<[at: number, line: number]> = [];
    for (const [t, n] of para) { if (joined) joined += /[\p{L}]-$/u.test(joined) && /^[a-z]/.test(t) ? "" : " "; starts.push([joined.length, n]); joined += t; }
    const lineAt = (i: number) => starts.filter(([at]) => at <= i).at(-1)![1];
    for (const [a, b] of sentences(joined)) units.push({ kind: "sentence", text: plain(joined.slice(a, b)), from: lineAt(a), to: lineAt(b - 1), section });
    para = [];
  };

  lines.forEach((raw, i) => {
    const n = i + 1, line = raw.trimEnd(), text = line.trim();
    if (/^(```|~~~)/.test(text)) { flush(); fence = !fence; return; }
    if (fence) return;
    if (!text) { flush(); heads = null; return; }
    if (/^([-=*_])\1{2,}$/.test(text)) {
      // A line of dashes under a short line makes that line a heading.
      if (para.length === 1 && /^[-=]/.test(text) && para[0]![0].length < 80) { const [t, at] = para[0]!; para = []; section = plain(t); units.push({ kind: "heading", text: section, from: at, to: n, section }); }
      else flush();
      return;
    }
    const h = HEADING.exec(line) ?? /^\*\*([^*]{2,70})\*\*:?$/.exec(text);
    if (h) { flush(); section = plain(h[1]!); soft = false; units.push({ kind: "heading", text: section, from: n, to: n, section }); return; }
    if (/^\|.*\|$/.test(text) || (text.match(/\|/g)?.length ?? 0) > 1) {
      flush(); const cells = text.replace(/^\||\|$/g, "").split("|").map((c) => plain(c));
      if (cells.every((c) => /^:?-{2,}:?$/.test(c) || !c)) return;
      if (!heads) { heads = cells; return; }
      units.push({ kind: "row", text: cells.filter(Boolean).join(" · "), from: n, to: n, section, heads, cells }); return;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      // A short line sitting right on top of a list is that list's title.
      const over = para[0];
      if (para.length === 1 && over![1] === n - 1 && over![0].length < 60 && !/[.!?,;]$/.test(over![0])) { para = []; section = plain(over![0].replace(/:$/, "")); soft = true; units.push({ kind: "heading", text: section, from: n - 1, to: n - 1, section }); }
      flush(); let body = bullet[3]!; const box = BOX.exec(body); if (box) body = body.slice(box[0].length);
      units.push({ kind: "item", text: plain(body), from: n, to: n, section, ...(box ? { box: /[xX✓]/.test(box[1]!) ? "done" as const : "open" as const } : {}), ...(bullet[2] ? { numbered: true } : {}) }); return;
    }
    const last = units.at(-1);
    // An indented line under a list item belongs to it.
    if (!para.length && last?.kind === "item" && last.to === n - 1 && /^\s{2,}/.test(raw)) { last.text += " " + plain(text); last.to = n; return; }
    const pair = PAIR.exec(text);
    if (pair && !/\b(?:that|which|because|will|is|are|was)\b/i.test(pair[1]!) && pair[1]!.split(/\s+/).length <= 5) { flush(); units.push({ kind: "pair", text: plain(pair[2]!), key: plain(pair[1]!), from: n, to: n, section }); return; }
    // A short line ending in a colon introduces what follows.
    if (/^[\p{Lu}][^.!?]{1,48}:$/u.test(text)) { flush(); section = plain(text.slice(0, -1)); soft = true; units.push({ kind: "heading", text: section, from: n, to: n, section }); return; }
    // Lines that each open with a time are a log, not one paragraph.
    if (/^\d{1,2}:\d{2}\b/.test(text)) flush();
    para.push([text, n]);
  });
  flush();
  return units;
}
