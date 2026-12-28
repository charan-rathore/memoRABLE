# Design system and motion

This is the handoff for the look and feel of the live site (`/`: the story on top, the workspace below). The code is the source of truth. This page explains why it is the way it is.

## Tokens (`src/app/globals.css`, `:root`)

- **Surfaces.** `--paper` is `#000`. On top of it sit `--surface` (`#0c0c0e`), `--surface-2` and `--surface-3`. Hierarchy comes from these layers, not from shadows.
- **Text.** `--ink` is `#f4f4f5`. `--ink-2` (10.6:1) and `--ink-3` (6.4:1) are the secondary tones. In the workspace, `--faint` is `#84848c` (4.7:1 on the raised panels).
  - Every small-text tone passes WCAG AA, and the homepage axe audit enforces it.
- **Hue carries information, never decoration.** Each kind of memory has one hue: worked `#8ab4ff`, learned `#f5c451`, decided `#c9a2ff`, task `#5ee0b5`.
  - A shape always repeats the hue, so colour is never the only signal: a dot for worked, a diamond for learned, a square for decided, a ring for a task.
- **Links and focus.** Lifted cobalt `--accent` is `#93a9ff` (8.9:1).
- **Primary actions.** White fill with black text (`--on-ink`).
- **Type.** Geist and Geist Mono are self-hosted (`src/app/fonts`, SIL OFL), so the site makes no third-party font requests.
  - Display: 560 weight, −0.042 to −0.048em tracking.
  - Body: 15–17px.
  - Mono only for typed things: handles, receipts, code.

## Motion (`src/motion/curves.ts`, tested in `tests/unit/motion-curves.test.ts`)

It follows Freya Holmér's *The Beauty of Bézier Curves*, *The Continuity of Splines* and *Lerp smoothing is broken*.

1. **Never `a = lerp(a, b, k)` per frame.** That moves differently at different frame rates. Use `damp(a, b, λ, dt) = b + (a − b)·e^(−λ·dt)`, with `λ = ln2 / halfLife`.
   - The tests prove 24 fps and 120 fps agree to 1e-12.
   - Half-lives: 0.11 s for reactions, 0.35 s for the orbit's speed changes.
2. **Paths that never jerk.** A closed uniform cubic B-spline is C² (position, velocity and acceleration are continuous). That is why the hero orbit never "ticks" at the joins.
   - Use Catmull-Rom instead when a path must pass through its points.
   - Use cubic Bézier for UI curves and easing.
3. **Constant speed.** An arc-length lookup table maps distance to the spline parameter `t`, so equal time means equal on-screen distance.
4. **Easing matches CSS exactly.** `cssCubicBezier(x1, y1, x2, y2)` solves `x(t)` with Newton's method. The signature curve is expo-out `(0.16, 1, 0.3, 1)`, the same as `--ease-enter`.
5. **Rows placed by number.** In the first screen's log each row sits at `translateY(--at × --row)`, so the line being questioned rises to the top without moving anything else on the page.
6. **Budget.**
   - Animate transform and opacity only.
   - Pause off screen (IntersectionObserver) and in hidden tabs.
   - Under `prefers-reduced-motion`, hold a still final frame.
   - Decorative motion is `aria-hidden`, and its text is CSS pseudo-content. The accessible answer is always a real list.

## What counts as AI-generated design here (and what we do instead)

| Tell | Here |
|---|---|
| Cream background with a serif display and a terracotta accent | Black and Geist, with hues that mean something. Instrument Serif belongs to `/story` only (tested) |
| Near-black with one acid accent | Four semantic hues and a white primary action |
| ALL-CAPS eyebrows over every heading | Sentence-case headings, no eyebrows |
| "01 / 02 / 03" markers on content that isn't a sequence | Numbers only for real sequences; the daily loop uses verbs instead |
| Fake metrics and decorative graphs | Every number is measured in CI (`bench/`), with a link to the method |
| Fade-up entrances on every section | One hero entrance. Everything else moves only to show what changed, plus three short loops that demonstrate the product |
| A coloured bar down the left of a card | A background, or the shape of the kind (tested) |
| Two clipped sentences for a headline | One plain sentence that says what it does |
| A splash screen | Nothing before the first screen |
| Cards with identical radius and shadow | Radius follows hierarchy (18–20 for panels, 12–14 for inputs, 8–10 for chips); no drop shadows on black |

## The page, in order (`/`)

1. **A page of someone's log**, with an empty line at the top. It writes "Sessions move to Postgres" and the old Redis line rises to meet it. Anything you type runs through the same check the real log uses (`src/daily/clash.ts`). Above it hangs the log as a khipu, the knotted cords the Inca kept records on (`log-cords.tsx`): a cord is a day, a knot is a line, and today's cord runs into the box you write in. The knots are the real khipu ones, a single, a figure-of-eight and a long knot, plus a loose loop for a task. Everything on it is simulated, never drawn along a made-up curve: the main cord is a catenary carrying a wave, the days are chains under gravity, and the thread between two decisions is a rope that is thrown and then hangs by its own length. It can be brushed and pulled. A contradicting line sends a wave back along the cord; the old decision throws a thread to today. Replace it and the old knot comes loose but stays.
2. **Your own log.** It comes second because it is the product. An empty log shows the composer and search; Next and Review appear with the first entry.
3. **Search**, on a sample memory, then how it reads engineering text and what that scores.
4. **Documents.**

The two rules marked "tested" live in `tests/unit/design-rules.test.ts`.

## Verifying a visual change

Run `npm run build && npx next start`, then screenshot the page at 1440 and 390 px and look at it. Check the Vercel preview before merging.
