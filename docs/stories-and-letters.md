# Stories, briefs and the Sunday letter

What else the same memory can become.

## A second workflow: document → brief

Import a PDF, Markdown, plain-text or memoRABLE JSON source. A conservative local parser produces six inspectable, source-linked memory blocks, rendered as editable email, web and document outputs with Unlayer Elements.

- JSON import is strict and all-or-nothing.
- PDFs are read with pdf.js, with selective OCR and visible warnings, up to 2 MB and the first 40 pages.
- AI is optional and is never used for capture or recall.

[Try a brief](https://memo-rable.vercel.app/#briefs).


## A document, as a story

Import any brief, report or set of notes, then choose **Play as a story**. The six memories the importer found become a page you scroll through, one idea per screen. Each beat gets the chart its data supports: what moved, how it got here, what was decided and what it set moving, what could stop it, and what happens next. **Save as PDF** gives one finished page per beat ([example](media/atlas-story.pdf)).

![Scrolling through the Atlas brief as a story](images/story.gif)

![Five beats of the story: the opening, four numbers each on its own scale, the path with what each step needed, decisions linked to their work, and the one risk that could stop it](images/story-beats.png)

The taste is written down as rules and tested, so every document gets the same care:

- **One idea per screen.**
- **Only the document's own words and numbers.** A value it can't read as a number is shown as words.
- **Never two units on one axis.** Each measure is drawn on its own scale from zero.
- **A chart only when it says more than a sentence.**

**Try it on the site.** [Play the sample brief](https://memo-rable.vercel.app/story) or [a real research paper](https://memo-rable.vercel.app/story?sample=paper). You can also press **Play your file** (or drop a PDF, Markdown, text or JSON file on the page) and it plays right there. The file is read in your browser and nothing is uploaded.

**The paper on one page.** For a research paper, the story adds a figure the paper doesn't have. The paper's question sits on the left, wired to each finding on the right. Each measured number is attached to the finding whose sentence states it, and the wires draw as you scroll. Everything in it is the paper's own sentences, read with no model.

**Research papers read as papers.** I tested four real Google Research papers (PDFs from [google-research/google-research](https://github.com/google-research/google-research)): Streaming Parrotron, Jpegli, Near-Quadratic Sample Compression, and Gradient Based Pruning.

Before this change:
- Two of them opened with their file name.
- One opened with its author list as the summary.
- Streaming Parrotron wasn't recognised as a paper at all, because its References sit past the first 80 lines.
- "int4" and "the 1980s" were shown as measured results, and a paper's findings never reached the story.

Now:
- A paper is told as *what it found*, then *what it measured*, then *where it stops*.
- The title is read from the page.
- The opening line is the authors' own headline result. For Streaming Parrotron that's "≈2x faster than real time on the Pixel4 CPU".
- Subsections inherit their section, so "Cifar10" under Results counts as results.
- Extracted math notation is never quoted as a finding.

The rules live in [`src/story/plan.ts`](../src/story/plan.ts), the motion in [`src/story/motion.ts`](../src/story/motion.ts), and the reasoning in [`src/story/DESIGN.md`](../src/story/DESIGN.md). [Open it](https://memo-rable.vercel.app/story), or watch [the recording](media/story.mp4).


## The Sunday letter

Once a week, the log reads itself back to you: what you decided, what didn't last the week, and the one decision whose reasons you are most likely to have forgotten (FSRS-5 predicted recall below 90%). It is one design written with [Hyper Elements](https://hyperelements.dev) templates and rendered four ways from the same values:

![The Sunday letter as an email on desktop and phone, a share card, and a decision record PDF](images/sunday-letter.png)

| Template | Root | Output |
|---|---|---|
| `memorable.WeekLetter` | `Email` | table-based HTML for Gmail and Outlook, plus plain text |
| `memorable.WeekPage` | `Page` | a responsive web page with SVG charts |
| `memorable.DecisionRecord` | `Document` | an A4 PDF, one page per decision |
| `memorable.WeekCard` | `Canvas` | a PNG to share (1200×630 and 1080×1080) |

How Hyper Elements is used:

- **One theme, four roots.** `defineTheme()` in [`src/letter/theme.ts`](../src/letter/theme.ts) sets the colours, fonts and named styles once, and all four templates take it.
- **Templates with guardrails.** Each template declares typed fields (`prop.text`, `prop.list`, `prop.choice`…) and rules. The email must pass lint's `unsubscribe`, `link-text`, `lang` and `contrast` checks and `layout/overflow`, and may only link to this app. `check()` holds every example to its rules in CI.
- **Real data in, not a mock.** [`weekLetter()`](../src/letter/week.ts) builds the values from the event-sourced log on your device: deleted entries are left out, replaced decisions are struck through, and the recheck comes from the FSRS schedule.
- **Links that can't act on their own.** Link scanners open every link in an email, so "Still holds" only carries the question. The app asks before it records anything.

In the app, open **Review → Write this week's letter**. To write every output from the example week to `out/letter/`, run `npm run letter`. The design rules are in [`src/letter/DESIGN.md`](../src/letter/DESIGN.md).
