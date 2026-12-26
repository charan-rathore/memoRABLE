import { stem } from "./lexical";
import type { Entry, WorkspaceState } from "./types";
import { apart, standing, windowOf, windowOfEntry } from "./validity";

/**
 * Two decisions that can't both hold.
 *
 * "Store sessions in Redis" in October, "sessions move to Postgres" in
 * December. Nobody types the link, so memory kept both as true, and search
 * answered with whichever matched better. This spots the pair while the second
 * one is being written and asks. It never replaces anything by itself.
 *
 * No model. Two decisions clash when they are about the same thing and differ
 * in the part that decides it, which is one of:
 *   - a rival: Redis and Postgres are both places to put sessions
 *   - a value: 5 seconds and 30 seconds
 *   - a side: on and off, "use X" and "no more X"
 * Being about the same thing is the strict half: if each side has a subject
 * word the other lacks ("request timeout", "upload timeout"), they are two
 * decisions, not one that changed. Measured in bench/clash.
 */
export type Clash = { entryId: string; was: string; now: string; kind: "rival" | "value" | "side" | "subject"; about: string[] };

/**
 * Names that are also everyday words. "Logs go to S3", "the rest of the API",
 * "render charts on the server" and "error pages" name no rival of anything.
 */
const NOT_THE_NAME: Record<string, RegExp> = {
  go: / go (?:to|into|in|on|through|live|out|via|with|ahead|back|first|last|over|up|down|away|green|wrong)\b| (?:we|i|they|it|let's|should|will|can|must|may|never|always|not) go /,
  rest: / (?:the|at) rest /, render: /^ render (?!(?:for|is|as|over|instead)\b)| (?:to|we|should|must|will|always|never|server) render /, swift: / swift(?:er)? (?:reply|response|answer|fix)/, solid: / (?:a|more|rock) solid /,
};
const LEVELS = new Set(["debug", "info", "warn", "error", "trace"]);
/** Things you pick one of. A phrase may sit in more than one family. */
const RIVALS: string[][] = [
  ["postgres", "postgresql", "mysql", "mariadb", "sqlite", "mongodb", "mongo", "dynamodb", "redis", "memcached", "cassandra", "supabase", "firestore", "neon"],
  ["elasticsearch", "opensearch", "algolia", "typesense", "meilisearch", "postgres full text", "sqlite fts"],
  ["npm", "pnpm", "yarn", "bun"],
  ["jwt", "server sessions", "session cookies", "oauth", "api keys"],
  ["rest", "graphql", "grpc", "trpc", "soap"],
  ["vercel", "netlify", "fly.io", "railway", "render", "heroku", "aws", "gcp", "azure", "cloudflare workers"],
  ["s3", "r2", "gcs", "azure blob", "backblaze"],
  ["jest", "vitest", "mocha", "ava"], ["playwright", "cypress", "selenium", "puppeteer"],
  ["react", "vue", "svelte", "angular", "solid"], ["react native", "flutter", "swift", "kotlin", "expo"],
  ["next.js", "remix", "astro", "nuxt", "sveltekit"],
  ["go", "golang", "rust", "python", "typescript", "java", "ruby", "elixir", "node", "c#"],
  ["celery", "temporal", "sidekiq", "bullmq", "airflow", "inngest", "cron"], ["kafka", "rabbitmq", "sqs", "nats", "pulsar"],
  ["openai", "claude", "anthropic", "gemini", "llama", "mistral", "ollama"],
  ["tailwind", "css modules", "styled components", "sass", "vanilla extract"],
  ["docker compose", "kubernetes", "nomad", "ecs"], ["github actions", "circleci", "jenkins", "gitlab ci"],
  ["monorepo", "polyrepo"], ["monolith", "microservices"], ["squash", "rebase", "merge commit"], ["mit", "apache", "gpl", "agpl", "bsl"],
  ["debug", "info", "warn", "error", "trace"], ["hourly", "daily", "nightly", "weekly", "fortnightly", "monthly", "quarterly", "yearly"],
  ["soft", "hard"], ["sync", "async"], ["public", "private"], ["optional", "required", "mandatory"], ["light", "dark"], ["always", "never"],
];
/** Longest name first, so "react native" isn't read as "react". The words are ready to compare. */
const NAMES = RIVALS.map((family) => [...family].sort((a, b) => b.length - a.length).map((name) => ({ name, padded: ` ${name} `, words: name.split(" "), stems: name.split(" ").map(stem) })));
const SAME: Record<string, string> = { postgresql: "postgres", golang: "go", mongo: "mongodb", anthropic: "claude", nightly: "daily", mandatory: "required" };
const ON = new Set(["on", "enabled", "enable", "allow", "allowed"]), OFF = new Set(["off", "disabled", "disable", "forbid", "blocked", "banned"]);
const DROP = /\b(?:drop|dropping|remove|stop(?: using)?|no more|no longer (?:use|using|allow|support)?|without|retire|ditch|get rid of|instead of|not)\s+(?:the\s+|using\s+)?([a-z][\w.#-]*(?:\s[a-z][\w.#-]*)?)/g;
/** "Don't use Redis", "never commit to main". Weaker than dropping it: this holds for its own subject only. */
const DENY = /\b(?:do not|don't|does not|doesn't|never|avoid|won't|will not|must not|mustn't|should not|shouldn't|cannot|can't)\s+(?:directly\s+)?([a-z][\w.#-]*(?:\s[a-z][\w.#-]*)?)/g;
const NUMBER: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", twelve: "12" };
const UNIT: Record<string, [string, number]> = {
  ms: ["time", 0.001], millisecond: ["time", 0.001], s: ["time", 1], sec: ["time", 1], second: ["time", 1], m: ["time", 60], min: ["time", 60], minute: ["time", 60],
  h: ["time", 3600], hour: ["time", 3600], d: ["time", 86400], day: ["time", 86400], week: ["time", 604800], month: ["time", 2592000], year: ["time", 31536000],
  kb: ["size", 1e3], mb: ["size", 1e6], gb: ["size", 1e9], tb: ["size", 1e12], px: ["px", 1], "%": ["share", 1], percent: ["share", 1],
};
const PLACE: Record<string, string> = { production: "production", prod: "production", staging: "staging", development: "development", dev: "development", preview: "preview", test: "test", local: "development" };
/** Words that say how a decision is put, not what it's about. */
const FRAME = new Set(
  ("decided decide decision agreed approved going go goes gone went we'll well going chose choose choosing pick picked let now one less minimum maximum min max up least most at us use uses using used keep keeps kept keeping stay stays move moves moved moving switch switches switching store stores stored put puts " +
   "run runs running live lives host hosted hosting deploy deploys deployed write writes writing wrote ship ships shipping get gets getting got raise raised raising lower lowered reduce set sets setting make makes made rewrite rewritten rewrite support supports need needs require requires must should enough finish " +
   "start new old until from time times per every each first out back too also well legal asked later over under around only still drop dropped dropping remove stop more longer without retire ditch instead monday tuesday wednesday thursday friday saturday sunday").split(" ").map(stem),
);

type Read = { about: Set<string>; picks: Map<number, string>; values: Array<{ unit: string; n: number; raw: string; text: string }>; side: 1 | -1 | 0; dropped: Set<string>; denied: Set<string>; /** Each stem and the word it came from, for the screen. */ words: Map<string, string>; places: Set<string>; also: boolean };

function read(text: string): Read {
  const plain = text.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\bv(?=\d)/g, "").replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve)\b(?! (?:of|less|more)\b)/g, (w) => NUMBER[w]!);
  let t = ` ${plain.replace(/#[a-z0-9]{6}\b/g, " ").replace(/[’]/g, "'").replace(/[^a-z0-9.#%'\s-]/g, " ").replace(/\.(?=\s|$)/g, " ").replace(/\s+/g, " ")} `;
  const also = /\b(?:too|also|as well|alongside|in addition)\b/.test(t);
  const dropped = new Set<string>();
  for (const m of t.matchAll(DROP)) for (const w of m[1]!.split(" ")) { const s = stem(w); if (!FRAME.has(s) && !STOP.has(w) && w.length > 2) dropped.add(s); }
  const denied = new Set<string>();
  for (const m of t.matchAll(DENY)) for (const w of m[1]!.split(" ")) { const s = stem(w); if (!FRAME.has(s) && !STOP.has(w) && w.length > 2) denied.add(s); }
  const values: Read["values"] = [];
  t = t.replace(/\s(\d+(?:\.\d+)*)\s?(%|[a-z]+)?/g, (whole, n: string, u?: string) => {
    const unit = u ? UNIT[u] ?? UNIT[u.replace(/s$/, "")] : undefined;
    values.push({ unit: unit?.[0] ?? "count", n: parseFloat(n) * (unit?.[1] ?? 1), raw: n, text: (u && !unit && STOP.has(u) ? n : whole).trim() });
    return unit ? " " : ` ${u ?? ""}`;
  });
  const picks = new Map<number, string>(), taken = new Set<string>();
  NAMES.forEach((family, i) => {
    for (const { name, padded, words, stems } of family) {
      if (!t.includes(padded) || NOT_THE_NAME[name]?.test(t)) continue;
      // "Error logs" and "debug logs" are two kinds of log. "Log level debug" picks one.
      if (LEVELS.has(name) && !new RegExp(` (?:level|levels|verbosity) | (?:at|to|is) ${name} `).test(t)) continue;
      for (const w of words) taken.add(w);
      const gone = stems.every((w) => dropped.has(w));
      if (!gone && !picks.has(i)) picks.set(i, SAME[name] ?? name);
    }
  });
  const words = t.trim().split(/[\s-]+/), about = new Set<string>(), places = new Set<string>();
  let side: Read["side"] = 0;
  for (const w of words) {
    if (PLACE[w]) { places.add(PLACE[w]); continue; }
    if (ON.has(w)) { side ||= 1; continue; }
    if (OFF.has(w)) { side ||= -1; continue; }
    if (w.length < 2 || taken.has(w) || /^\d/.test(w)) continue;
    const s = stem(w);
    if (!FRAME.has(s) && !STOP.has(w)) about.add(s);
  }
  return { about, picks, values, side, dropped, denied, words: new Map(words.map((w) => [stem(w), w])), places, also };
}
const STOP = new Set("a an the and or of to in on for with by is are be was it its this that these those our your my we i them they he she you us user users as at if then than so but not no do does did will would can could may has have had into via".split(" "));

const VERB = "use|move|switch|raise|lower|increase|reduce|cut|set|keep|run|deploy|host|store|put|serve|write|build|drop|stop|retire|allow|disable|enable|require|support|pin";
/** "Use pnpm", "we keep logs for 90 days", "sessions move to Postgres", "the job is now hourly". The past tense is a report. */
const SETTLES = new RegExp(`^(?:(?:ok|okay|so|from now on|for now),? )?(?:(?:we(?:'re| are)?|let's|let us) (?:now )?(?:go(?:ing)? with|${VERB})|${VERB}|no more|no longer|go with)\\b|\\b(?:moves?|switch(?:es)?|goes?) to\\b|\\b(?:is|are) now\\b|\\b(?:lives?|runs?) (?:in|on)\\b`);

/** Whether a line settles something, going by how it is put. */
export function settles(text: string): boolean {
  return SETTLES.test(text.trim().toLowerCase().replace(/’/g, "'"));
}

/** What in `b` can't hold together with `a`, or null. `b` is the later one. */
export function clashBetween(earlier: string, later: string): Omit<Clash, "entryId"> | null {
  return between(read(earlier), read(later));
}

/**
 * What an entry says is worked out once and kept with it. The check runs on
 * every key pressed, against every decision in force, and almost none of them
 * changed since the last key. A revised entry has new text, so it is read again.
 */
const READ = new WeakMap<Entry, { text: string; read: Read }>();
function readEntry(e: Entry): Read {
  const kept = READ.get(e);
  if (kept?.text === e.text) return kept.read;
  const made = read(e.text);
  READ.set(e, { text: e.text, read: made });
  return made;
}

function between(a: Read, b: Read): Omit<Clash, "entryId"> | null {
  if (a.places.size && b.places.size && ![...a.places].some((p) => b.places.has(p))) return null;
  // Picking the same thing is also a shared subject: "support Node 18", "minimum Node is 22".
  const same = [...b.picks].filter(([f, x]) => a.picks.get(f) === x).map(([, x]) => x);
  const shared = [...[...a.about].filter((w) => b.about.has(w)), ...new Set(same)];

  // "no more Google login", "drop Tailwind": the later one gives up what the earlier one took.
  const given = [...b.dropped].filter((w) => a.words.has(w) && !a.dropped.has(w));
  const put = (gone: string[]) => gone.map((w) => a.words.get(w) ?? b.words.get(w) ?? w).join(" ");
  if (given.length) return { kind: "side", was: put(given), now: `no ${put(given)}`, about: shared.length ? shared : given };

  if (!shared.length) return null;
  // Each side names something the other doesn't: two decisions, not one that changed.
  const own = (x: Read, y: Read) => [...x.about].some((w) => !y.about.has(w));
  if (own(a, b) && own(b, a)) return sameSubject(a, b, shared);

  // "Never commit to main", then "commit to main for hotfixes", and the other way round.
  const refuses = (x: Read, y: Read) => [...x.denied].filter((w) => y.words.has(w) && !y.denied.has(w) && !y.dropped.has(w));
  const now = refuses(b, a), was = refuses(a, b);
  if (now.length) return { kind: "side", was: put(now), now: `no ${put(now)}`, about: shared };
  if (was.length) return { kind: "side", was: `no ${put(was)}`, now: put(was), about: shared };

  if (!b.also) for (const [family, now] of b.picks) {
    const was = a.picks.get(family);
    if (was && was !== now) return { kind: "rival", was, now, about: shared };
  }
  if (a.side && b.side && a.side !== b.side) return { kind: "side", was: a.side > 0 ? "on" : "off", now: b.side > 0 ? "on" : "off", about: shared };
  if (a.values.length === 1 && b.values.length === 1) {
    const [x] = a.values, [y] = b.values;
    if (x!.unit === y!.unit && differ(x!, y!)) return { kind: "value", was: x!.text, now: y!.text, about: shared };
  }
  return sameSubject(a, b, shared);
}

/** 3.1 and 3.10 are the same number but not the same version, and 18.2.0 is only a version. */
const differ = (x: Read["values"][number], y: Read["values"][number]) => x.n !== y.n || (x.unit === "count" && x.raw.includes(".") && y.raw.includes(".") && x.raw !== y.raw);

/**
 * No visible contradiction, but the same subject stated again: "Library crate
 * layering", then "Library crate layering, revised". That's how teams really
 * replace decisions, so it's worth a softer question. Half the words of the
 * shorter one, and at least two, have to match.
 */
function sameSubject(a: Read, b: Read, shared: string[]): Omit<Clash, "entryId"> | null {
  if (b.also || shared.length < 2 || shared.length < 0.5 * Math.min(a.about.size, b.about.size)) return null;
  return { kind: "subject", was: "", now: "", about: shared };
}

/** Decisions still in force that `text` can't hold together with, closest subject first. */
export function clashesWith(state: WorkspaceState, text: string, opts: { except?: string; limit?: number; now?: Date } = {}): Clash[] {
  const now = opts.now ?? new Date(), mine = windowOf(text, now), draft = read(text);
  const out: Array<Clash & { at: string }> = [];
  for (const e of state.entries.values()) {
    if (!inForce(e) || e.id === opts.except) continue;
    const c = between(readEntry(e), draft);
    // Few pairs get this far, so dates are read last. "Redis until March" and "Postgres from April" are both true.
    if (c && standing(state, e, now).now !== "ended" && !apart(windowOfEntry(e), mine)) out.push({ entryId: e.id, at: e.createdAt, ...c });
  }
  // A contradiction before a restatement, then the closest subject, then the newest.
  const soft = (c: Clash) => Number(c.kind === "subject");
  return out.sort((x, y) => soft(x) - soft(y) || y.about.length - x.about.length || (x.at < y.at ? 1 : -1)).slice(0, opts.limit ?? 1).map(({ at: _at, ...c }) => c);
}

const inForce = (e: Entry) => e.kind === "decided" && !e.supersededBy && e.status !== "proposed" && e.status !== "unresolved";
