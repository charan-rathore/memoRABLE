# Is it still true right now?

"Sessions stay in Redis until March." "From Q3 we only support Node 24." Decisions say when they apply. memoRABLE used to ignore it: an expired decision read as current, and a replacement planned for April retired the old decision the day it was typed.

[`src/daily/validity.ts`](../../src/daily/validity.ts) reads the dates from the words and answers one question, *does this stand at this moment?*, every time a decision is read. No model, nothing extra stored.

**Why at read time.** Five agent-memory systems were given a rule and the rule that replaced it. None kept the old rule out in every setting, and where it came back it usually ranked above the new one ([Shen, Toyoda and Leung, 2026](https://arxiv.org/abs/2609.08258)). The missing check was validity at the moment of reading. A mark made when something is written goes out of date by itself.

## Reading dates, on titles other people wrote

[`real.json`](real.json): 124 titles of public GitHub issues found by searching for date phrases, labelled by hand before the code was run on them.

| | Titles | Have a date | Read right | Read wrong | Invented a date |
|---|---:|---:|---:|---:|---:|
| Used to build it | 58 | 35 | 35 | 0 | 3 of 23 |
| Held out, first run | 66 | 45 | 45 | 0 | **13 of 21** |
| Held out, after one change | 66 | 45 | 44 | 0 | 4 of 21 |

The first run on the held-out titles found the weak spot: "images **from** July 17" says where they came from, not when a decision starts. The change was to ignore a plain "from" with a date that has passed, since a start in the past can't change whether something holds now. That is also the one it no longer reads ("from July 1, 2018"). The held-out set has been used now, so treat the last row as development data too.

On the [144 titles from real decision logs](../clash/README.md), which set no dates, it finds none.

**What it misses:** "once the audit is done" (a condition, not a date), "for now", and "from Tuesday" when it means where something came from. The dates it read show in the composer while you type, so a wrong one is visible before you save.

```sh
VERBOSE=1 npx vitest run tests/unit/validity.test.ts   # every title it got wrong
```
