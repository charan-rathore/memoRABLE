// Moved from scripts/docgraph-cache.test.mjs, which no test command ran:
// vitest only includes tests/**, and there was no node --test script for it.
import assert from "node:assert/strict";
import { test } from "vitest";
import { ResultCache } from "@/import/docgraph/result-cache";

type Value = string | null;
const options = { ttlMs: 100, maxEntries: 2, maxBytes: 32, maxPending: 2,
  weight: (value: Value) => value?.length ?? 0, cacheable: (value: Value) => value !== null };

test("coalesces concurrent extraction and expires from completion", async () => {
  let time = 0, calls = 0;
  let release: (value: Value) => void = () => {};
  const cache = new ResultCache<Value>({ ...options, now: () => time });
  const load = () => { calls++; return new Promise<Value>(resolve => { release = resolve; }); };
  const first = cache.get("a", load), second = cache.get("a", load);
  await Promise.resolve(); time = 90; release("graph");
  assert.deepEqual(await Promise.all([first, second]), ["graph", "graph"]);
  time = 150; assert.equal(await cache.get("a", async () => "wrong"), "graph");
  time = 191; assert.equal(await cache.get("a", async () => "fresh"), "fresh");
  assert.equal(calls, 1);
});
test("evicts least recently used entries and bypasses oversized values", async () => {
  const cache = new ResultCache<Value>(options);
  await cache.get("a", async () => "A"); await cache.get("b", async () => "B");
  await cache.get("a", async () => "wrong"); await cache.get("c", async () => "C");
  assert.equal(await cache.get("b", async () => "new B"), "new B");
  await cache.get("large", async () => "x".repeat(33));
  assert.equal(await cache.get("large", async () => "small"), "small");
});
test("failed and empty extractions can be retried", async () => {
  const cache = new ResultCache<Value>(options);
  await assert.rejects(cache.get("a", async () => { throw new Error("offline"); }));
  assert.equal(await cache.get("a", async () => null), null);
  assert.equal(await cache.get("a", async () => "recovered"), "recovered");
});
