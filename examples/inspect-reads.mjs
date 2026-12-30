// The benchmark sources and receipt digests are public. This does not open an OpenCode session.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { compact, readCoverage } from "opencode-briefcase/core"
import { history } from "../benchmarks/work/replay.mjs"
import { load } from "../benchmarks/work/protocol.mjs"
import { digest } from "../benchmarks/reports/protocol.mjs"

const summaries = readFileSync(new URL("../benchmarks/work/results/test/qwen.jsonl", import.meta.url), "utf8")
  .trimEnd()
  .split("\n")
  .map(JSON.parse)
  .filter((r) => r.arm === "briefcase")
const counts = { cases: 0, checkpoints: 0, reads: 0, withGaps: 0, withDifferences: 0 }
for (const t of load("test")) {
  const receipt = summaries.find((r) => r.id === t.id)
  let previous
  for (const [i, turns] of history(t).entries()) {
    const cut = compact(turns, { previous, contextWindow: 40960 })
    assert.ok(cut.ok)
    assert.equal(digest(cut.summary), receipt.checkpoints[i].summaryDigest)
    previous = cut.state
    counts.checkpoints++
  }
  const result = readCoverage(previous)
  assert.equal(result.status, "ok")
  counts.cases++
  for (const r of result.reads) {
    counts.reads++
    if (r.missing.length) counts.withGaps++
    if (r.differing.length) counts.withDifferences++
    if (t.id === process.argv[2]) console.log(JSON.stringify(r))
  }
}
console.log(JSON.stringify(counts))
