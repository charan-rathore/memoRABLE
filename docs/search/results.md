# Search, measured

The benchmark, every arm that ran, and what didn't help. The method is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Search, measured on real duplicate issues

A frozen [benchmark](../../bench/search) of **179 duplicate-issue queries** from VS Code and Next.js, built from GitHub's own duplicate links. Each query may only retrieve issues created before it, and the right answer is the earlier issue the maintainers linked. Every arm runs on the same 179 queries, so gains are paired: the interval is a bootstrap over queries, and an arm ships only if its interval against the current default clears zero.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../images/search-gains-dark.svg">
  <img alt="nDCG@10 gained over plain BM25 with 95% intervals on 179 duplicate issues. Whole issue text: fielded BM25F +0.090 [0.051, 0.133], checked in CI; bge-small on device +0.260 [0.204, 0.318], run in the search lab. Title only: fielded BM25F +0.023 [0.008, 0.040], checked in CI; hybrid bge-small + keyword +0.080 [0.053, 0.108], run in the search lab." src="../images/search-gains-light.svg">
</picture>

| Retrieval arm (n = 179) | Whole issue: Recall@10 | nDCG@10 vs BM25, 95% interval | Title only: Recall@10 | nDCG@10 vs BM25, 95% interval |
| --- | ---: | --- | ---: | --- |
| Plain BM25 | 72.6% | baseline (0.617) | 88.3% | baseline (0.761) |
| Fielded BM25F | 83.2% | +0.090 [0.051, 0.133] | 88.3% | +0.023 [0.008, 0.040] |
| bge-small-en-v1.5, quantized, on device | **96.6%** | **+0.260 [0.204, 0.318]** | 93.3% | +0.065 |
| Hybrid weighted fusion (bge-small + keyword) | 95.0% | +0.222 | **91.6%** | **+0.080 [0.053, 0.108]** |

**What CI enforces.** The keyword arms run on every change, and [`search-bench.test.ts`](../../tests/unit/search-bench.test.ts) fails the build if whole-issue Recall@10 drops under **0.80**, title-only under **0.86**, or p95 latency reaches **50 ms**. The semantic arms need a model download, so they run in the `search-lab` workflow; the full tables and per-repo breakdowns are in [docs/search/ARCHITECTURE.md](ARCHITECTURE.md).

**What didn't help, kept and reported:** error fingerprints and the developer synonym lexicon (+0.002 on short queries, an interval that includes zero). int8 vectors lost nothing measurable against float32 (nDCG@10 0.876 vs 0.877), and an exact scan of 2,540 vectors (p95 under 0.6 ms) was fast enough that no ANN index is used.

These are retrieval scores on one dataset of two repositories, not answer correctness.

![The live Today workspace on a desktop: the composer with Worked on, Learned, Decided and Task, recall answering "default retrieval" in 0.04 ms, and the Next, Still true? and Recall panels.](../images/workspace-desktop.jpg)
