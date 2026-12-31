import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { verify } from "../benchmarks/work/results.mjs"
import { load } from "../benchmarks/work/protocol.mjs"
import { select, views, checkSummaries } from "../benchmarks/work/views.mjs"

test("the selection cannot trade a new early release or a model regression for more points", () => {
  const base = { content: [27, 24], complete: 0, handoff: 5, initial: 2000, premature: ["2"] }
  const early = { ...base, content: [30, 32], premature: ["0"] }
  const loss = { ...base, content: [44, 23] }
  const same = { ...base, complete: 6 }
  assert.equal(select([base, early, loss, same]), 0)
  const acceptable = { ...base, content: [27, 25], premature: [] }
  assert.equal(select([base, acceptable, early, loss]), 1)
  assert.equal(select([base, acceptable, { ...acceptable, complete: 1 }, { ...acceptable, handoff: 6 }]), 2)
  assert.equal(select([base, acceptable, { ...acceptable, initial: 1500 }, { ...acceptable, handoff: 6 }]), 3)
  assert.equal(select([base, acceptable, { ...acceptable, initial: 1500 }, loss]), 2)
})
test("a study cannot silently import another layout or rerun with a different checkpoint", () => {
  const tasks = load("dev")
  const rows = readFileSync(new URL("../benchmarks/work/results/dev/w1-qwen.jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse)
  checkSummaries(tasks, rows)
  for (const option of views) {
    assert.throws(() => checkSummaries(tasks, rows, option))
    assert.throws(() => verify(tasks, rows, ["briefcase"], option))
    assert.throws(() =>
      verify(
        tasks,
        rows.map((r) => ({ ...r, presentation: option })),
        ["briefcase"],
      ),
    )
  }
  assert.throws(() => checkSummaries(tasks, rows, "unknown"))
  const changed = structuredClone(rows)
  changed[0].checkpoints[0].summaryDigest = "f".repeat(64)
  assert.throws(() => checkSummaries(tasks, changed))
})
