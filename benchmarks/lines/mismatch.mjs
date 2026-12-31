// Separate paired sensitivity check. The original seven conditions are unchanged.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { verify, matchModels } from "../work/results.mjs"
import { sameInputs } from "../work/development.mjs"
import { summarize } from "../work/metrics.mjs"
import { shifts } from "./assignments.mjs"
const dir = process.argv[2]
const tasks = shifts()
const columns = ["hint", "guard"]
const data = {}
const outcomes = []
const deltas = { wins: 0, losses: 0, both: 0, neither: 0 }
for (const key of columns) {
  const methods = ["briefcase"]
  const byWriter = ["qwen", "granite"].map((writer) => {
    const rows = readFileSync(join(dir, writer + "-" + key + ".jsonl"), "utf8")
      .trimEnd()
      .split("\n")
      .map(JSON.parse)
    const checked = verify(tasks, rows, methods)
    assert.equal(rows[0].calls[0].model, writer + "-local")
    assert.equal(rows[0].version, "opencode v2.7.0")
    assert.ok(rows.every((r) => r.lineHints))
    for (const [i, r] of checked.briefcase.entries()) {
      if (r.evidence.warned) {
        assert.ok(key === "guard" && tasks[i].changed)
        assert.equal(r.evidence.ranges[0].offset, r.evidence.hint)
        assert.equal(r.evidence.ranges[0].limit, 1)
        assert.ok(!r.evidence.row.includes(0))
      }
    }
    return checked
  })
  matchModels(...byWriter, methods)
  data[key] = byWriter.flatMap((g) => g.briefcase)
}
for (const [i, earlier] of data.hint.entries()) {
  const later = data.guard[i]
  sameInputs(earlier, later)
  assert.deepEqual(earlier.checkpoints, later.checkpoints)
  assert.equal(earlier.evidence.hint, later.evidence.hint)
  const row = {
    id: later.id,
    model: later.calls[0].model,
    changed: tasks[i % tasks.length].changed,
    firstReadSame: JSON.stringify(earlier.evidence.ranges[0]) === JSON.stringify(later.evidence.ranges[0]),
    warned: !!later.evidence.warned,
    answerChanged: earlier.bodyDigest !== later.bodyDigest,
    accurate: [earlier.score.accurate, later.score.accurate],
    reached: [!!earlier.evidence.row.length, !!later.evidence.row.length],
  }
  const [a, b] = row.accurate
  deltas[b ? (a ? "both" : "wins") : a ? "losses" : "neither"]++
  outcomes.push(row)
}
console.log(
  JSON.stringify(
    { total: Object.fromEntries(columns.map((k) => [k, summarize(data[k])])), deltas, outcomes },
    null,
    2,
  ),
)
