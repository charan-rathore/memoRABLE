<h1 align="center">memo<b>RABLE</b></h1>

<p align="center">
  <b>Turn a document into a postcard, a rich email or an Excel sheet.</b><br>
  Review the source of each highlight, edit the text and reuse your design.<br>
  Your file stays in the browser. Gmail drafts are optional.
</p>

[Document studio and Gmail setup](docs/document-studio.md) · [Run locally](#run-it)

Open `/` with a text PDF, Markdown file or plain text. Try the Alpine example without a file. The studio uses local rules to find decisions, dates and figures. Check the selection before sharing. Only creating a Gmail draft shares the selected email content with Google.

## Engineering journal

The journal and search workbench live at `/workspace`. Write one line when you fix, learn or decide something. Find it next month.

<p align="center">
  <a href="https://memo-rable.vercel.app/#workspace"><b>Open the journal</b></a> ·
  <a href="docs/how-it-works.md">How it works</a> ·
  <a href="docs/search/results.md">Search results</a> ·
  <a href="#run-it">Run it</a>
</p>

![The first screen on a desktop and a phone: "Sessions move to Postgres" is being written, and the log has raised "Store sessions in Redis" from 7 November and asks whether the new line replaces it.](docs/images/landing-and-today.jpg)

Teams remember what they decided and forget why. Then someone reopens it and learns the same thing the hard way. memoRABLE is a daily log for engineers that keeps the why, and tells you when it's out of date. It runs in your browser: no account, and no copy on a server.

## It notices when you change your mind

![Typing a decision that contradicts an earlier one: the composer shows the old decision and asks whether this replaces it](docs/images/clash.png)

Type "sessions move to Postgres" and it finds "store sessions in Redis", then asks if this replaces it. On [144 decisions from public decision logs](bench/clash/README.md) it asked about the right earlier one 6 times out of 10, and never wrongly said two decisions can't both be true.

## It finds the thing you half remember

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/search-gains-dark.svg">
  <img alt="nDCG@10 gained over plain BM25 with 95% intervals on 179 duplicate issues. Whole issue text: fielded BM25F +0.090 [0.051, 0.133], checked in CI; bge-small on device +0.260 [0.204, 0.318], run in the search lab. Title only: fielded BM25F +0.023 [0.008, 0.040], checked in CI; hybrid bge-small + keyword +0.080 [0.053, 0.108], run in the search lab." src="docs/images/search-gains-light.svg">
</picture>

Tested on 179 real duplicate issues from VS Code and Next.js. The earlier issue is in the top ten **83%** of the time with the default search and **97%** with the optional on-device model. Plain keyword search gets 73%. The build fails if the default drops. [Every result, including what didn't help](docs/search/results.md).

## It remembers in order

![How a note becomes memory: 1 write, 2 append to an event log, 3 replay into a projection, 4 search, 5 suggest the next task, 6 resurface decisions before their reasons fade, 7 look back to any date, 8 ask whether a decision still holds; A GitHub issues sync in the browser, B an optional on-device embedding model, C documents become source-linked briefs](docs/images/architecture.png)

Nothing is edited in place. Every change is added to a log, so you can ask what was in force on any date. [How it works, and the research behind it](docs/how-it-works.md).

The same memory can become [a story you scroll through, a brief, or a letter every Sunday](docs/stories-and-letters.md).

## Run it

Needs Node 20.9 to 24.

~~~sh
git clone https://github.com/charan-rathore/memoRABLE.git
cd memoRABLE && npm ci
npm run dev          # http://localhost:3000
npm run verify       # lint, types, tests, build
npm run test:e2e     # desktop and mobile in a real browser
~~~

New to the code? Start with the [map of the codebase](docs/codegraph/README.md) and [why the memory is a log](docs/adr/002-daily-memory-engine.md). `node scripts/codegraph.mjs . docs/codegraph` redraws the map.

## Good to know

- The search benchmark covers two repositories and 179 queries. It isn't proof of quality on every personal notebook.
- Everything is browser-local: no multi-device sync and no cloud backup. Clearing browser data removes it.
- A GitHub token is held in browser storage unencrypted, so use a narrowly scoped one.
- The clash check compares words, so a decision that comes back in completely different words is missed.
- The planner and the re-confirmation schedule are explicit rules and a published memory model, not neural reasoning.
- Dates written into a decision ("until March", "from Q3") decide when it applies. Conditions without a date ("once the audit is done") don't. [How well it reads dates](bench/validity/README.md).
- Deletion removes local text and derived state. It doesn't erase GitHub content, backups or other devices.

## More

- [docs/architecture/DAILY_SYSTEM.md](docs/architecture/DAILY_SYSTEM.md): how the daily system works, loop by loop.
- [docs/adr/002-daily-memory-engine.md](docs/adr/002-daily-memory-engine.md): why the memory is an append-only event log.
- [docs/search/ARCHITECTURE.md](docs/search/ARCHITECTURE.md): the search arms, the benchmark method and every result, including the ones that lost.
- [docs/why-memory.md](docs/why-memory.md): why a document is the start of memory, not the end.
- [docs/design-principles.md](docs/design-principles.md): the interface's design rules and where they are encoded.
- [docs/semantic-json-v2.md](docs/semantic-json-v2.md): the import format and how versions 1 and 2 differ.

## License

MIT — © 2026 Charan Rathore. See [LICENSE](LICENSE).
