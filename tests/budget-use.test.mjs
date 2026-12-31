import { test } from "node:test"
import assert from "node:assert/strict"
import { report, simulate } from "../benchmarks/tokens/field.mjs"
import { load } from "../benchmarks/work/protocol.mjs"

test("a final summary within budget cannot erase an earlier overrun", () => {
  const row = { markers: 2, retained: 2, targetTokens: 100, charges: [100, 94], vocabulary: [115, 90] }
  const rows = [
    row,
    { ...row, vocabulary: [95, 89] },
    { ...row, charges: [], vocabulary: [], fallback: "overflow", retained: 0 },
    { ...row, vocabulary: [92, 87], retained: 1 },
    { ...row, markers: 0, retained: 0, vocabulary: [81, 77] },
  ]
  assert.deepEqual(report(rows, "vocabulary"), {
    attempts: 5,
    ready: 4,
    fallback: 1,
    marked: 4,
    markers: 8,
    retained: 5,
    preserved: 2,
    within: 3,
    usable: 1,
    cuts: 8,
    input: 726,
    over: 1,
    worst: 15,
  })
})
test("a fallback cannot pass marker or coverage checks by skipping a cut", () => {
  const t = load("test")[0]
  const r = simulate(t, "weighted", 10)
  assert.ok(r.fallback)
  assert.equal(r.retained, 0)
  assert.equal(r.charges.length, 0)
  const ok = simulate(t, "ordinary", 2400)
  assert.ok(!ok.fallback)
  assert.equal(ok.hash.length, 3)
  assert.ok(ok.charges.every((c) => c > 0 && c <= 2400))
})
