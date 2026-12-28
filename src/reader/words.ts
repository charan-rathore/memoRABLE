/** Dates, amounts and people: the small readable things inside a sentence. */
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY = "(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?";
const ON = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?:,?\\s+\\d{4})?|${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?!:)(?:,?\\s+\\d{4})?|${MONTH}\\s+\\d{4}|\\d{1,2}/\\d{1,2}/\\d{2,4}|q[1-4](?:\\s+(?:fy)?\\d{2,4})?\\b)`;
const LOOSE = `(?:(?:next |this )?${DAY}\\b(?:,?\\s+${ON})?|${ON}|the \\d{1,2}(?:st|nd|rd|th)|(?:the )?end of (?:the |this |next )?(?:day|week|month|quarter|year|sprint|${MONTH})|(?:next|this) (?:week|month|quarter|sprint|year)|today|tomorrow|tonight|eod|eow|${MONTH})`;
export const DATE = new RegExp(`\\b${ON}`, "i"), CLOCK = /^\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?\b/i;
const DUE = new RegExp(`\\b(?:by|before|due(?: on| by)?|no later than|until|on)\\s+((?:the )?${LOOSE})`, "i");
const DATES = new RegExp(`\\b${ON}|\\b\\d{1,2}:\\d{2}\\b(?:\\s?(?:[ap]m|utc|gmt|[a-z]{2,3}t)\\b)?|\\b(?:19|20)\\d{2}\\b(?!\\s*(?:%|users|people|ms))|\\bthe \\d{1,2}(?:st|nd|rd|th)\\b`, "gi");

export const dueIn = (text: string) => DUE.exec(text)?.[1];

const UNIT = "(?:%|percent(?:age points)?|points?|bps|x\\b|×|ms|milliseconds?|s\\b|secs?|seconds?|mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?|[kmgt]b\\b|km|kg|mg|ml|mm|cm|m\\b|°c|°f|users?|customers?|people|requests?|tickets?|errors?|orders?|uploads?|downloads?|sign-?ups?|seats?|calls?|visits?|issues?|bugs?|pages?|files?|items?|units?|million|billion|thousand|bn|mn|k\\b)";
const AMOUNT = new RegExp(`(?:[$€£₹¥]\\s?\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|m|bn|b|million|billion|lakh|crore)?\\b|\\b(?:usd|eur|gbp|inr)\\s?\\d[\\d,]*(?:\\.\\d+)?|[+\\-−]?\\d[\\d,]*(?:\\.\\d+)?\\s?${UNIT}(?![\\p{L}])|\\b\\d{1,3}(?:,\\d{2,3})+\\b(?:\\s\\p{Ll}+s\\b)?|\\b\\d[\\d,]*(?:\\.\\d+)?\\s(?!(?:is|was|has|as|this|its|days?)\\b)\\p{Ll}{2,}s\\b)`, "giu");

/** Every measured amount in the sentence, with dates, times and "step 3" left out. */
export function amounts(text: string): string[] {
  const bare = text.replace(DATES, (d) => "·".repeat(d.length));
  return [...bare.matchAll(AMOUNT)].map((m) => m[0].trim());
}
/** "31%, up from 24%", "$84,000 instead of $96,000": what it is now, and what it was. */
export function change(text: string): { value: string; before?: string } | null {
  const all = amounts(text); if (!all.length) return null;
  const [value, other] = all, between = other ? text.slice(text.indexOf(value!) + value!.length, text.indexOf(other, text.indexOf(value!) + value!.length)) : "";
  if (other && /\b(?:from|instead of|rather than|was|compared (?:to|with)|versus|vs\.?|previously|against)\s*$/i.test(between.trim()) && !/^\s*$/.test(between)) return { value: value!, before: other };
  if (other && /^\s*(?:to|→|->)\s*$/i.test(between) && /\bfrom\s*$/i.test(text.slice(0, text.indexOf(value!)))) return { value: other, before: value! };
  return { value: value! };
}

const NOT_A_NAME = new Set(("the a an this that these those it its we i you he she they there here who what when where why how which if but and or so as at in on by to for from with without of our my your his her their all some any no not none every each both either most more many much few one two three four five six seven eight nine ten first second third next last then now today tomorrow yesterday also once after before during since until while because although however please thanks hi hello dear team everyone someone somebody anyone nobody people customers users support engineering finance sales marketing legal product design security data ops platform " +
  "login checkout search deploy release rollout migration service server client database cache queue api app site page button user customer order payment invoice total amount subtotal tax date status author owner subject note notes agenda summary problem proposal risk risks decision decisions action actions question questions monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december step phase week month quarter " +
  // Words that open a labelled line or an instruction.
  "decided dated due agreed approved resolved bill ship subject re from sent attendees present participants reviewer reviewers version page ref reference project department location duration context background motivation cause causes why rollout results result overview tldr " +
  "write read add remove move turn check ask send make fix update create delete run test build set get give keep find review call email tell show start stop open close switch change replace point return go use let pay hold bring sign talk speak listen reply respond apply connect link agree need want try").split(" "));
/** People the document names: lists of attendees, "Sam:", "Priya will", "told Dana". */
export function people(source: string): Set<string> {
  const lower = new Set(source.match(/(?<![.!?:]\s|\n|^)\b[a-z]+\b/gm) ?? []), names = new Set<string>();
  const add = (n?: string) => { if (n && !NOT_A_NAME.has(n.toLowerCase()) && !lower.has(n.toLowerCase()) && !/(?:ing|tion|ment|ness|ity)$/i.test(n) && !/^[A-Z]+$/.test(n)) names.add(n); };
  const N = "\\p{Lu}[\\p{Ll}'’-]+";
  for (const m of source.matchAll(new RegExp(`(?:^|[\\n,;(]\\s*|[-*•]\\s+(?:\\[.?\\]\\s+)?|\\band\\s+|[.!?]\\s+)(${N})(?: \\p{Lu}[\\p{Ll}'’-]+)?(?=\\s+(?:will|to|should|must|can|has|is|was|needs|still|said|says|asked|owns|showed|wants|thinks|agreed|offered|promised|and|reported|found|wrote|moves|turns|leads|runs|approved|chose|signed)\\b|\\s*,|\\s*\\()`, "gu"))) add(m[1]);
  // "Sam:" names a person in a list. At the start of an ordinary line it is more often a label.
  for (const m of source.matchAll(new RegExp(`^\\s*(?:[-*•]|\\d+[.)])\\s+(?:\\[.?\\]\\s+)?(${N})\\s*:\\s+\\p{Ll}`, "gmu"))) add(m[1]);
  for (const m of source.matchAll(new RegExp(`\\b(?:told|asked|ask|with|from|cc|assign(?:ed)? to|owner:|author:|thanks,?|regards,?|by|met|@)\\s*(${N})`, "gui"))) if (/^\p{Lu}/u.test(m[1]!)) add(m[1]);
  return names;
}
