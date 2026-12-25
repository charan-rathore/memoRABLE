/**
 * "Renew passport before March" is something to do, with no bullet, checkbox
 * or "should" to say so. What gives it away is an instruction that comes with
 * a day. Both are needed: plenty of sentences open with a verb, and plenty
 * mention a Friday.
 */
const DO =
  "pay|send|renew|buy|submit|cancel|collect|reply|finish|bring|get|arrange|remind|pick up|drop off|sign|apply|register|return|clean|fix|draft|write|prepare|chase|pack|wash|water|top up|hand in|fill in|fill out|confirm|check|ask|tell|visit|move|set up|print|upload|transfer|invite|contact|follow up|deliver|complete|ring|take|give|wrap|feed";
/** Also names of things ("book club", "call volume"), so what follows has to make it an instruction. */
const DO_OR_THING = "book|call|order|email|mail|text|post|file|review|test|update|plan|report|phone|message|schedule|back up";
const AIMED = "(?:the|a|an|my|our|your|his|her|their|this|that|these|those|all|both|some|more|two|three|\\d+|up|in|back|for|to|with|mum|mom|dad|[A-Z][\\w'’]*)";
const LEAD = new RegExp(`^(?:please\\s+)?(?:(${DO})\\s+\\S|(${DO_OR_THING})\\s+(\\S+))`, "i");
const AIMED_AT = new RegExp(`^${AIMED}$`), AIMED_ANYCASE = new RegExp(`^${AIMED.replace("|[A-Z][\\w'’]*", "")}$`, "i");

const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DAY = `(?:next |this )?(?:mon|tues|wednes|thurs|fri|satur|sun)day(?: (?:morning|afternoon|evening|night))?|today|tonight|tomorrow(?: (?:morning|afternoon|evening|night))?|(?:next|this) (?:week|weekend|month)|the weekend|(?:the )?end of (?:the |this |next )?(?:day|week|month|year)|(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:${MONTH})(?:,? \\d{4})?|(?:${MONTH})(?: \\d{1,2}(?:st|nd|rd|th)?)?(?:,? \\d{4})?|the \\d{1,2}(?:st|nd|rd|th)`;
/** The day closes the line: "Send Friday's numbers" isn't due on Friday. */
const WHEN = new RegExp(`\\s+(?:(?:by|before|on|until|no later than|at the latest by)\\s+(${DAY})|(today|tonight|tomorrow(?: \\w+)?|(?:next|this) (?:week|weekend|month|(?:mon|tues|wednes|thurs|fri|satur|sun)day)|(?:mon|tues|wednes|thurs|fri|satur|sun)day))(?:\\s+at\\s+[\\d:.]+\\s*(?:am|pm)?)?$`, "i");
/** A verb about something else means the line reports, and doesn't ask. */
const REPORTS = /\b(?:is|are|was|were|has|had|have been|did|does|will|would|meets?|opens?|closes?|starts?|begins?|ends?|lands?|arrives?|runs?|dropped|failed|passed|went|came|happens?)\b|\bmust be\b/i;

export function errandOf(text: string): { task: string; due: string } | null {
  const line = text.trim().replace(/[.!]+$/, "");
  const lead = LEAD.exec(line), when = WHEN.exec(line);
  if (!lead || !when || line.length > 160 || /[?;]|\bif\b|\bwhen\b/i.test(line)) return null;
  if (lead[2] && !AIMED_AT.test(lead[3]!) && !AIMED_ANYCASE.test(lead[3]!)) return null;
  const task = line.slice(0, when.index).trim();
  if (REPORTS.test(task) || task.split(/\s+/).length < 2) return null;
  return { task: task.replace(/^please\s+/i, "").replace(/^./, (c) => c.toUpperCase()), due: (when[1] ?? when[2])! };
}
