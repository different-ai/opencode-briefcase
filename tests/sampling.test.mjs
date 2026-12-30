import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { load } from "../benchmarks/work/protocol.mjs"
import { verify } from "../benchmarks/work/results.mjs"
import { contrast } from "../benchmarks/work/sampling.mjs"

const tasks = load("dev")
const rows = (k) =>
  readFileSync(new URL("../benchmarks/work/results/dev/w" + k + "-qwen.jsonl", import.meta.url), "utf8")
    .trimEnd()
    .split("\n")
    .map(JSON.parse)
const first = verify(tasks, rows(0))
const newer = verify(tasks, rows(1), ["briefcase"])
const items = tasks.map((t, i) => ({
  t,
  model: "qwen",
  full: first.full[i],
  clean: first.clean[i],
  initial: first.briefcase[i],
  briefcase: newer.briefcase[i],
}))
test("a direct comparison keeps losses and checks the original tools and recent history", () => {
  const c = contrast(items)
  assert.equal(c.initial.substantive, 33)
  assert.equal(c.selected.substantive, 35)
  assert.equal(c.initial.trace.finalMatches, 6)
  assert.equal(c.selected.trace.finalMatches, 8)
  assert.equal(c.more, 2)
  assert.equal(c.fewer, 2)
  assert.equal(
    c.changes.reduce((sum, e) => sum + e.saved, 0),
    c.initial.repairs - c.selected.repairs,
  )
  const changed = structuredClone(items)
  changed[1].initial.checkpoints[1].tailDigest = "changed"
  assert.throws(() => contrast(changed), /tailDigest/)
})
