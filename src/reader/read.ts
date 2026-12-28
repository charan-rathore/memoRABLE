import { split, type Unit } from "./split";
import { amounts, change, CLOCK, DATE, dueIn, people } from "./words";

export type ItemKind = "decision" | "task" | "risk" | "number" | "date" | "question" | "reason" | "detail";
export type Item = {
  kind: ItemKind;
  /** The author's own words. Nothing is rephrased. */
  text: string;
  from: number;
  to: number;
  section: string;
  owner?: string;
  due?: string;
  done?: boolean;
  /** A decision that was turned down, or not yet made. */
  status?: "rejected" | "proposed";
  why?: string;
  value?: string;
  before?: string;
  label?: string;
  when?: string;
};
export type DocKind = "invoice" | "meeting notes" | "incident report" | "email" | "proposal" | "report" | "notes";
export type Check = { ok: boolean; text: string; lines: number[] };
export type Reading = { title: string; kind: DocKind; summary: { text: string; from: number; to: number } | null; items: Item[]; checks: Check[] };

type Topic = "decision" | "task" | "risk" | "question" | "option" | "reason" | "number" | "date" | "";
const TOPICS: Array<[Topic, RegExp]> = [
  ["option", /\b(?:alternatives?|options?|other approaches|rejected)\b/i],
  ["question", /\b(?:open|unresolved|outstanding)?\s*questions?\b|\bunknowns?\b/i],
  ["risk", /\b(?:risks?|concerns?|blockers?|threats?|what could go wrong|dependencies|(?:to|things to) watch|watch out|known (?:problems|issues|bugs|limitations))\b/i],
  ["decision", /\b(?:decisions?|decided|agreed|agreements|resolutions?|what we decided)\b/i],
  ["task", /\b(?:actions?|action items?|to-?dos?|to do\b.*|tasks?|next steps?|coming next|what'?s next|up next|follow-?ups?|rollout|roll-out|what we(?: are|'re)? (?:changing|doing)|assignments?|commitments?)\b/i],
  ["reason", /^(?:why|root cause|causes?|problem|background|motivation|context|reason)\b/i],
  ["date", /\b(?:timeline|what happened|schedule|milestones?|history|log|key dates|calendar)\b/i],
  ["number", /\b(?:metrics?|signals?|numbers?|results?|kpis?|performance|line items?|charges|costs?|budget|figures)\b/i],
];
export const topicOf = (section: string): Topic => TOPICS.find(([, re]) => re.test(section))?.[0] ?? "";

const DECIDED = /^(?:decided|decision|agreed|approved|resolved)\s*[:\-–]\s*/i;
const DECISION = /\b(?:we|they|the (?:team|board|group|committee)|everyone|both sides|leadership|you|i)(?:'ve|’ve| have| all)?\s+(?:(?:finally|also|then|both|already)\s+)?(?:agreed|decided|chose|picked|settled on|voted|signed off|approved|committed to)\b|\b(?:was|were|is|has been)\s+(?:agreed|decided|approved|chosen)\b|\bwe(?:'ll| will| are(?: now)?|'re)\s+(?:not\s+)?(?:going (?:to|with)|keep(?:ing)?|stay(?:ing)?|us(?:e|ing)|stick(?:ing)?|adopt(?:ing)?|drop(?:ping)?|stop(?:ping)?)\b|\bwe (?:won't|won’t|will not|are not going to|will no longer)\b|\blet'?s (?:go with|keep|use|drop|stick)\b/i;
const REJECTED = /\b(?:rejected|ruled out|decided against|turned down|declined|not chosen|dismissed)\b/i;
const FUTURE = /\b(?:if|might|may|could|would|unless|likely|risk|threat(?:en)?s?|in danger|at risk|worr(?:y|ied)|concern(?:ed)?|afraid|fear)\b/i;
const HARM = /\b(?:los[et]|losing|loss|lock|fail\w*|slip\w*|miss\w*|delay\w*|break\w*|broken?|leav(?:e|ing)|churn\w*|crash\w*|slow\w*|late|block\w*|leak\w*|breach\w*|overrun|exceed\w*|damage\w*|drop\w*|worse|down|shortage|run out|penalt\w+|fines?|not (?:be )?(?:ready|enough|work)|cancel\w*|outage|corrupt\w*|expos\w+|unhappy|stuck|double|wrong)\b/i;
const RISK = /\b(?:(?:big|main|biggest|key|real|other|only|a|the) risk|at risk|blocked (?:by|on)|(?:is|are) (?:a )?blocker|worried (?:about|that)|concerned (?:about|that)|danger(?:ous)? (?:is|that))\b/i;
const DUTY = /\b(?:will|to|should|must|shall|needs? to|has to|have to|is going to|is to|agreed to|promised to|offered to|is responsible for|owns)\b/i;
const ASK = /^(?:please\s+\S|(?:can|could|would) (?:you|someone|somebody|anyone)\b)/i;
const NOISE = /^(?:hi|hello|hey|dear|thanks|thank you|many thanks|regards|best(?: regards| wishes)?|cheers|kind regards|sincerely|sent from my|quick update on|hope (?:you|this)|let me know if)\b/i;
const META = /^(?:author|authors|from|to|cc|bcc|sent|attendees|present|participants|owner|prepared by|reviewers?|version|page|ref(?:erence)?|bill to|ship to|payment terms|terms|invoice(?: no| number)?|po(?: number)?|project|department|location|duration|status|date)$/i;
const TOTAL = /^(?:grand |invoice )?(?:total|amount due|balance due|total due|amount payable)\b/i, SUBTOTAL = /^sub-?total\b/i;

const tidy = (s: string) => { const t = s.trim().replace(/^[-–—:,]\s*/, ""); return t.charAt(0).toUpperCase() + t.slice(1); };
const number = (s: string) => { const m = /(\d[\d,]*(?:\.\d+)?)\s?(k|m|bn|b|million|billion)?/i.exec(s); if (!m) return NaN; const scale: Record<string, number> = { k: 1e3, m: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 }; return Number(m[1]!.replace(/,/g, "")) * (scale[(m[2] ?? "").toLowerCase()] ?? 1); };
const reasonIn = (t: string) => /(?:[,;]?\s+because\s+|\s+since\s+(?=(?:we|it|they|the)\b)|\s+so that\s+)(.+?)[.!]?$/i.exec(t)?.[1];

export function read(source: string): Reading {
  const units = split(source), names = people(source), items: Item[] = [];
  const subject = units.find((u) => u.kind === "pair" && /^(?:subject|title|re)$/i.test(u.key!)), top = units[0];
  // The title is the subject line, or the opening line when it is short and stands alone.
  const first = subject ?? (top && (top.kind === "heading" || (top.kind === "sentence" && units[1] && top.text.length < 90 && !NOISE.test(top.text) && units[1]?.from !== top.from && (units[1]?.from ?? 9) - top.to > 1) || (top.kind === "pair" && units[1] && units[1].from - top.to > 1)) ? top : units.find((u) => u.kind === "heading"));
  const title = !first ? units.find((u) => u.text.length < 90)?.text.replace(/[.:]$/, "") ?? "Untitled" : first.kind === "pair" && first !== subject ? `${first.key}: ${first.text}` : first.text.replace(/[.:]$/, "");
  let lastPerson = "", summary: Reading["summary"] = null;

  for (const u of units) {
    if (u === first || u.kind === "heading") continue;
    const base = { from: u.from, to: u.to, section: u.section }, topic = topicOf(u.section);
    const put = (kind: ItemKind, more: Partial<Item> = {}) => { items.push({ kind, text: tidy(u.text), ...base, ...more }); };
    const speaker = lastPerson;
    for (const w of u.text.match(/\p{Lu}[\p{Ll}'’-]+/gu) ?? []) if (names.has(w)) lastPerson = w;

    if (u.kind === "row") { readRow(u, put); continue; }
    if (u.kind === "pair" && names.has(u.key!.split(" ")[0]!)) { task(u, u.key!, u.text); continue; }
    if (u.kind === "pair") { readPair(u, put); continue; }
    if (NOISE.test(u.text) && u.text.length < 60) continue;
    if (u.text.split(/\s+/).length < 2) continue;
    const count = u.kind === "item" ? /^([^:]{2,60}):\s+([+\-−]?\d[\d,.]*)$/.exec(u.text) : null;
    if (count) { put("number", { label: count[1]!, value: count[2]! }); continue; }

    const text = u.text, rejected = /^(.*?)[.;,:–-]*\s*\b(?:rejected|declined|ruled out)\b\s*[:,–-]?\s*(?:because\s+)?(.*?)[.]?$/i.exec(text);
    if (u.box) { const m = /^(\p{Lu}[\p{Ll}'’-]+)\s*(?:[:–—-]|\bto\b|\bwill\b)\s+(.+)$/u.exec(text); if (m && names.has(m[1]!)) task(u, m[1]!, /\s(?:to|will)\s/.test(text.slice(0, m[1]!.length + 6)) ? text : m[2]!); else task(u, "", text); continue; }
    if (/^(?:can|could|would|will) you\b/i.test(text)) { task(u, "", text); continue; }
    if (/\?["')]*$/.test(text)) { put("question"); continue; }
    if (topic === "option" || (REJECTED.test(text) && !/\bnot rejected\b/i.test(text) && u.kind === "item")) {
      if (rejected && rejected[1]) put("decision", { status: "rejected", text: tidy(rejected[1]), ...(rejected[2] ? { why: tidy(rejected[2]) } : {}) });
      else put("decision", { status: REJECTED.test(text) ? "rejected" : "proposed" });
      continue;
    }
    if (DECIDED.test(text)) { put("decision", { text: tidy(text.replace(DECIDED, "")), ...why(text) }); continue; }

    // Someone, and what they will do.
    const who = /^(?:(?:and|then|also)\s+)?(\p{L}[\p{L}'’-]*)(?:\s+\p{Lu}[\p{Ll}'’-]+)?(?:\s+(?:said|says|promised|agreed|offered)\s+(?:that\s+)?(?:she|he|they)?)?\s+((?:also |still |now )?(?:will|to|should|must|shall|needs? to|has to|is going to|agreed to|promised to|offered to)\b.*)$/iu.exec(text);
    const named = /^(\p{Lu}[\p{Ll}'’-]+)(?:\s+(?:and|&)\s+(\p{Lu}[\p{Ll}'’-]+))?\s*[:–—-]\s+(.+)$/u.exec(text);
    if (named && names.has(named[1]!)) { task(u, named[2] ? `${named[1]} and ${named[2]}` : named[1]!, named[3]!); continue; }
    if (who && DUTY.test(who[2]!)) {
      const w = who[1]!, owner = names.has(w) ? w : /^(?:she|he)$/i.test(w) ? speaker : /^i(?:'ll)?$/i.test(w) ? "Me" : "";
      if (owner && !/^(?:will|should) (?:be|have|not)\b/i.test(who[2]!)) { task(u, owner, text); continue; }
    }
    const approver = /^(\p{Lu}[\p{Ll}'’-]+) (?:approved|signed off|decided|chose|agreed to|vetoed)\b/u.exec(text);
    if (topic === "decision" || (approver && names.has(approver[1]!)) || (DECISION.test(text) && !/\b(?:if|might|could|may)\b/i.test(text.split(/\bbecause\b/)[0]!))) { put("decision", { ...why(text), ...(/\b(?:propos|suggest)/i.test(text) ? { status: "proposed" as const } : {}) }); continue; }
    if (ASK.test(text) || (/^we (?:still )?(?:need|have) to\b|^(?:need|remember) to\b/i.test(text) && !/^we (?:had|have) to (?:wait|stop)/i.test(text))) { task(u, "", text); continue; }
    if (CLOCK.test(text)) { put("date", { when: CLOCK.exec(text)![0], text: tidy(text.replace(CLOCK, "")) }); continue; }
    if (topic === "risk" || RISK.test(text) || (FUTURE.test(text) && HARM.test(text) && !/^(?:no|nobody|nothing|none)\b/i.test(text))) { put("risk"); continue; }
    if (topic === "task" && u.kind === "item") { task(u, "", text); continue; }
    if (topic === "question") { put("question"); continue; }
    if (/^(?:proposal|proposed|recommendation|suggestion)/i.test(u.section) || /\b(?:we|i) (?:propose|recommend|suggest)\b/i.test(text)) { put("decision", { status: "proposed", ...why(text) }); continue; }
    const measured = change(text);
    const dated = DATE.exec(text);
    if (dated && (topic === "date" || /\b(?:ends?|starts?|begins?|launch\w*|expires?|due|opens?|closes?|goes live|ships?|deadline|renews?|arrives?|happened|went|meets?|scheduled|changed|updated|published|signed|issued|moved|joined|left)\b/i.test(text) || !measured)) { put("date", { when: dated[0] }); continue; }
    if (measured && text.replace(/[\d\W]/g, "").length > 6 && text.split(/\s+/).length > 2) { put("number", measured); continue; }
    if (topic === "reason" || /\b(?:because|root cause|the reason|caused by|due to)\b/i.test(text)) { put("reason", why(text)); continue; }
    put("detail");
  }

  function why(text: string) { const w = reasonIn(text); return w ? { why: tidy(w) } : {}; }
  function task(u: Unit, owner: string, body: string) {
    const due = dueIn(body);
    items.push({ kind: "task", text: tidy(body), from: u.from, to: u.to, section: u.section, ...(owner ? { owner } : {}), ...(due ? { due } : {}), done: u.box === "done" });
  }
  function readPair(u: Unit, put: (kind: ItemKind, more?: Partial<Item>) => void) {
    const key = u.key!, asKey = topicOf(key), measured = change(u.text), dated = DATE.exec(u.text);
    if (/^(?:tl;?dr|summary|overview)$/i.test(key)) { summary ??= { text: tidy(u.text), from: u.from, to: u.to }; return; }
    if (/^(?:decision|decided|agreed|approved)$/i.test(key)) return put("decision", why(u.text));
    if (/^(?:action|todo|to-do|next step|ai)$/i.test(key)) return task(u, "", u.text);
    if (asKey === "risk") return put("risk");
    if (asKey === "question") return put("question");
    if (dated && /\b(?:date|dated|due|deadline|starts?|ends?|on|by|issued|delivery|launch|expiry|valid)\b/i.test(key)) return put("date", { label: key, when: dated[0], text: `${key}: ${u.text}` });
    if (META.test(key)) return put("detail", { label: key, text: `${key}: ${u.text}` });
    const bare = /^[+\-−]?[\d,.]+$/.test(u.text) ? { value: u.text } : null;
    if (measured ?? bare) return put("number", { label: key, ...(measured ?? bare!), text: `${key}: ${u.text}` });
    put("detail", { label: key, text: `${key}: ${u.text}` });
  }
  function readRow(u: Unit, put: (kind: ItemKind, more?: Partial<Item>) => void) {
    const [name = "", ...rest] = u.cells!, heads = u.heads!, figure = (c: string) => amounts(c).length > 0 || /^[+\-−]?[$€£₹]?[\d,.]+%?$/.test(c);
    // Money wins over a quantity, and the last column is the latest.
    const last = (test: (c: string) => boolean) => rest.length - 1 - [...rest].reverse().findIndex(test), at = rest.some((c) => /[$€£₹¥]\s?\d/.test(c)) ? last((c) => /[$€£₹¥]\s?\d/.test(c)) : rest.some(figure) ? last(figure) : -1;
    const col = (re: RegExp) => { const i = heads.findIndex((h) => re.test(h)); return i >= 0 ? u.cells![i] || undefined : undefined; };
    const owner = col(/owner|assignee|who|responsible/i), due = col(/due|deadline|by when|when/i);
    if (owner || /^(?:task|action)/i.test(heads[0] ?? "")) { items.push({ kind: "task", text: tidy(name || rest[0] || ""), from: u.from, to: u.to, section: u.section, ...(owner ? { owner } : {}), ...(due ? { due } : {}), done: /\b(?:done|complete|shipped|yes)\b/i.test(col(/status|done/i) ?? "") }); return; }
    if (/risk/i.test(heads[0] ?? "") || topicOf(u.section) === "risk") return put("risk", { text: tidy(name), ...(col(/mitigation|plan|response/i) ? { why: col(/mitigation|plan|response/i)! } : {}) });
    if (at >= 0) return put("number", { label: name, value: rest[at]!, text: [name, ...rest.map((c, i) => (c ? `${heads[i + 1] ?? ""} ${c}`.trim() : ""))].filter(Boolean).join(", ") });
    put("detail");
  }

  // List items that end in an amount are named amounts: "Onboarding workshop — $3,500".
  for (const it of items) if (it.kind === "number" && !it.label) { const m = /^(.+?)\s*(?:[:=–—-]|·)\s*([^\p{L}]*[\d][^–—]*)$/u.exec(it.text); if (m && amounts(m[2]!).length && !/[.!?]\s/.test(m[1]!)) { it.label = m[1]!; it.value = change(m[2]!)?.value ?? it.value!; } }

  // The summary is the document's own opening, not something we wrote.
  const opening = units.filter((u) => u.kind === "sentence" && u !== first && !CLOCK.test(u.text) && !NOISE.test(u.text) && u.text.split(/\s+/).length > 5).slice(0, 2);
  if (!summary && opening[0]) { const two = opening[1] && opening[1].from - opening[0].to <= 1 && opening[0].text.length + opening[1].text.length < 240; summary = { text: opening.slice(0, two ? 2 : 1).map((u) => u.text).join(" "), from: opening[0].from, to: opening[two ? 1 : 0]!.to }; }
  return { title, kind: kindOf(source, units, items), summary, items: dedupe(items), checks: addUp(items) };
}

const dedupe = (items: Item[]) => { const seen = new Set<string>(); return items.filter((i) => { const k = i.kind + i.text.toLowerCase().replace(/\W+/g, " "); return !seen.has(k) && Boolean(seen.add(k)); }); };

/** The arithmetic a careful reader does: do the lines add up to the total that is printed? */
function addUp(items: Item[]): Check[] {
  const money = items.filter((i) => i.kind === "number" && i.label && /[$€£₹¥]|usd|eur|gbp|inr/i.test(i.value ?? "")), out: Check[] = [];
  const sub = money.find((i) => SUBTOTAL.test(i.label!)), total = money.find((i) => TOTAL.test(i.label!)), target = sub ?? total;
  if (!target) return out;
  const extra = /\b(?:tax|vat|gst|discount|shipping|fee|credit|paid)\b/i, before = money.slice(0, money.indexOf(target)), lines = before.filter((i) => !SUBTOTAL.test(i.label!) && !TOTAL.test(i.label!) && (!sub || !extra.test(i.label!)));
  const say = (n: number) => `${/[$€£₹¥]/.exec(target.value!)?.[0] ?? ""}${n.toLocaleString("en-US", { minimumFractionDigits: /\.\d\d/.test(target.value!) ? 2 : 0, maximumFractionDigits: 2 })}`;
  if (lines.length > 1) { const sum = lines.reduce((n, i) => n + number(i.value!), 0), want = number(target.value!), ok = Math.abs(sum - want) < 0.005 * Math.max(1, Math.abs(want) / 100) + 0.01; out.push({ ok, text: ok ? `The ${lines.length} lines add up to ${target.value}.` : `The ${lines.length} lines add up to ${say(sum)}, but it says ${target.value}.`, lines: [...lines, target].map((i) => i.from) }); }
  if (sub && total) {
    const plus = money.filter((i) => extra.test(i.label!)), sum = number(sub.value!) + plus.reduce((n, i) => n + number(i.value!) * (/discount|credit|paid/i.test(i.label!) ? -1 : 1), 0), want = number(total.value!), ok = Math.abs(sum - want) < 0.02;
    if (plus.length || !ok) out.push({ ok, text: ok ? `Subtotal and extras add up to ${total.value}.` : `Subtotal and extras come to ${say(sum)}, but the total says ${total.value}.`, lines: [sub, ...plus, total].map((i) => i.from) });
  }
  return out;
}

function kindOf(source: string, units: Unit[], items: Item[]): DocKind {
  const has = (re: RegExp) => re.test(source), n = (k: ItemKind) => items.filter((i) => i.kind === k).length;
  if (has(/\binvoice\b/i) && has(/\b(?:amount due|subtotal|bill to|total due|payment terms)\b/i)) return "invoice";
  if (units.some((u) => u.kind === "pair" && /^subject$/i.test(u.key!)) || (has(/^(?:hi|hello|hey|dear)\b/im) && has(/^(?:thanks|regards|best|cheers|sincerely)\b/im))) return "email";
  if (has(/\b(?:incident|outage|post-?mortem|rolled? back|root cause|were down|went down)\b/i) && (items.some((i) => i.when && /:/.test(i.when)) || has(/\broot cause\b/i))) return "incident report";
  if (has(/\b(?:rfc|proposal|proposed)\b/i) && has(/\b(?:alternatives?|status|open questions|motivation)\b/i)) return "proposal";
  if (has(/\b(?:attendees|minutes|agenda|standup|sync|meeting|retro|planning)\b/i) || (n("task") > 1 && n("decision") > 0)) return "meeting notes";
  return n("number") > 2 ? "report" : "notes";
}
