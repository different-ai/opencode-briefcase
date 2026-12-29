import assert from "node:assert/strict"
import { test } from "node:test"
import { compact } from "opencode-briefcase/core"
import { digest } from "../benchmarks/reports/protocol.mjs"
import { replay } from "../benchmarks/work/replay.mjs"
import { load } from "../benchmarks/work/protocol.mjs"

// Computed with the selected plugin (7d4ec64) before observing its test scores.
// These fingerprints cover rendered text in order, not hidden state or model output.
for (const [split, expected] of [
  ["dev", "a3f252c3552460793105b9187b74e63a99cb347f85a652f9df4f8da637c63117"],
  ["test", "38f2b5a8ebd449e2db94640b911ec782b1446021275a14cb101754bac5e7e152"],
]) {
  test("selected renderings remain reproducible on " + split + " histories", () => {
    const summaries = load(split).flatMap((t) => replay(t, compact))
    assert.equal(digest(JSON.stringify(summaries)), expected)
  })
}
