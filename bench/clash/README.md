# Clashing decisions

Write "sessions go in Redis" in October and "sessions move to Postgres" in December, forget to link them, and memoRABLE used to remember both as true. This checks whether it notices.

`clashesWith` ([`src/daily/clash.ts`](../../src/daily/clash.ts)) runs while a decision is being typed. It has no model and it never replaces anything: it asks, and the person answers.

## Real decision logs

[`real-logs.json`](real-logs.json): 144 decisions from public architecture-decision indexes, titles and statuses as their authors published them. Each log is replayed in order. Every new decision may ask about one earlier one.

| | |
|---|---:|
| Decisions that replaced an earlier one | 10 |
| … where it asked about the right one | **6** |
| Questions asked in total | 19 of 144 |
| "These can't both be true", when they could | **0** |

The other 13 questions were all the softer kind, "You already decided something about this", about a decision that still held. One question in ten decisions is the price for now.

**What it misses:** the same idea in other words. *Shared base index with per-worktree overlays* became *One content-keyed index per repository group*, and only "index" carries over. Word matching won't get there. The next step is to let the on-device embedding model suggest the earlier decision, and keep these rules as the check before anyone is asked.

## Written pairs

[`pairs.json`](pairs.json): 48 pairs, half of which can't both hold. It gets all 48 right, including the 24 held out. Don't read much into that: the pairs and the rules have the same author. The real logs were added because that score looked too good, and the first run on them found a bug and a blind spot. They were then used to fix both, so they are development data too.

```sh
VERBOSE=1 npx vitest run tests/unit/clash.test.ts   # every question, right and wrong
```

## Speed

The check runs on every key pressed. It used to read every decision in force again each time; now each one is read once and kept with its entry until its wording changes. Median of nine drafts, on generated logs mixed with real decision titles:

| Entries | Before | After |
| ---: | ---: | ---: |
| 500 | 22.6 ms | 0.6 ms |
| 2,000 | 110 ms | 1.8 ms |
| 5,000 | 211 ms | 5.6 ms |

A screen redraws every 16 ms, so at 2,000 entries typing dropped about six frames a key. The questions asked came out identical for all three logs.
