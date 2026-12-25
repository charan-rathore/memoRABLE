# How it works

What happens to a line after you write it, and which research each step comes from.

## From a note to a memory

![How a note becomes memory: 1 write, 2 append to an event log, 3 replay into a projection, 4 search, 5 suggest the next task, 6 resurface decisions before their reasons fade, 7 look back to any date, 8 ask whether a decision still holds; A GitHub issues sync in the browser, B an optional on-device embedding model, C documents become source-linked briefs](images/architecture.png)

Follow the numbers. **1–2**: you write, and it is appended to an event log, never edited in place. **3–7**: every view is a replay of that log. **8**: decisions come back before the reasoning fades. **A–C** are optional: GitHub issues, a local embedding model, and document briefs.


## The problem

Teams remember *what* they decided and forget *why*. When the why is gone, the decision gets reopened, sometimes months later, by someone who reaches the same conclusion the hard way. The usual fix is decision records, and they have their own well-known failure: nobody rereads them. A record of a decision you've since reversed is worse than no record, because it still reads as authoritative.

So memoRABLE treats memory as something that **decays and must be maintained**, not a pile of notes:

- **Every change is an event.** Revisions, status changes, replacements and deletions are appended, so any view can be rebuilt and audited.
- **Replaced decisions are marked as replaced.** Recall demotes them and shows the replacement first.
- **It notices when you contradict yourself.** Type "sessions move to Postgres" and it finds "store sessions in Redis" and asks whether this replaces it. On [144 decisions from public decision logs](../bench/clash/README.md) it asked about the right earlier decision 6 times out of 10, and never wrongly said two decisions can't both be true.

![Typing a decision that contradicts an earlier one: the composer shows the old decision and asks whether this replaces it](images/clash.png)

- **Decisions and lessons come back.** Each one carries a memory model, so it returns when you're likely to have forgotten the reasoning.
- **You can ask what was in force on any date.** The log answers it directly.


## Four loops, one log

| Loop | What happens | How |
|---|---|---|
| **Capture** | Write a note, link earlier entries with `#handle`, or replace a decision outright. A line starting with "Decided", "Learned" or "next:" is filed by kind. An unsaved draft survives reloads and navigation, and a second tab can't overwrite it with stale text | Append-only events in IndexedDB; delete redacts stored text ([`engine.ts`](../src/daily/engine.ts)); the draft is versioned compare-and-set ([`draft.ts`](../src/components/today/draft.ts)) |
| **Recall** | Search notes plus connected GitHub issues and PRs | BM25F over title, body, labels and error signature, plus optional on-device `bge-small` vectors ([`src/search`](../src/search)) |
| **Next** | One suggested task, with a readable reason for every point of its score | A deterministic planner, not a model ([`planner.ts`](../src/daily/planner.ts)) |
| **Still true?** | Decisions and lessons return when predicted recall drops below 90%: *Still holds* · *Not sure* · *Changed* | FSRS-5 memory model; *Changed* reopens the decision ([`fsrs.ts`](../src/daily/fsrs.ts)) |
| **Look back, or ahead** | Pick a date to see the decisions in force then and what replaced them since | Replay of the log up to that date, then the dates each decision gives itself ([`validity.ts`](../src/daily/validity.ts)); deletions still win |

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Recorded: write
  Recorded --> Due: predicted recall < 90%
  Due --> Recorded: Still holds (stability grows; next check moves out)
  Due --> Due_soon: Not sure (smaller growth, harder)
  Due_soon --> Recorded: later check
  Due --> Reopened: Changed (status unresolved)
  Reopened --> Superseded: write what replaces it
  Superseded --> [*]: findable, demoted, never resurfaced
```


## Research behind it

| Paper | What we took | Where |
|---|---|---|
| FSRS / DSR model (Ye, Su & Cao, [KDD 2022](https://dl.acm.org/doi/10.1145/3534678.3539081)) | Power forgetting curve `R = (1 + 19/81·t/S)^-0.5`; stability and difficulty updates per answer | [`fsrs.ts`](../src/daily/fsrs.ts), FSRS-5 default weights |
| [Zep / Graphiti](https://arxiv.org/abs/2501.13956) (2025) | Facts carry validity windows and are invalidated rather than overwritten | Supersession time on entries; `asOf(date)` replay |
| BM25F (Robertson, Zaragoza & Taylor, 2004) and BM25Fext (Sun et al., ASE 2011) | Field weights, saturation of long-query term frequency | [`bm25f.ts`](../src/search/bm25f.ts) |
| Reciprocal Rank Fusion (Cormack et al., SIGIR 2009) | Hybrid fusion baseline | [`fusion.ts`](../src/search/fusion.ts) |

FSRS-5's default weights were fitted on flashcard reviews, not engineering decisions. They give a principled, explainable schedule that expands from days to weeks to months. They are not a validated model of how fast a decision's rationale decays.
