import assert from "node:assert/strict"
import test from "node:test"
import { profile, usability } from "../benchmarks/work/usability.mjs"

const draft = (flags) => ({ score: { substantive: 5 }, inspection: flags })
test("the screen counts the union of flags and keeps the full denominator", () => {
  const rows = [
    draft({ noWork: true, residue: true }),
    draft({ meta: true }),
    draft({ copied: true }),
    draft({ unmatched: ["330"] }),
  ]
  const p = profile(rows, rows)
  assert.equal(p.total, 32)
  assert.equal(p.original, 20)
  assert.equal(p.strict.credit, 5)
  assert.equal(p.strict.retained, 1)
  assert.equal(p.lenient.credit, 10)
  assert.equal(p.lenient.retained, 2)
  assert.equal(p.strict.pairs.ties, 4)
  assert.equal(rows[1].score.substantive, 5)
})
test("published receipts recover all previous unadjusted content counts", () => {
  const d = usability()
  assert.deepEqual(
    [
      d.pooled.before.original,
      d.pooled.briefcase.original,
      d.pooled.opencode.original,
      d.pooled.prune.original,
    ],
    [151, 177, 111, 211],
  )
  assert.equal(d.nine.briefcase.original, 76)
  assert.equal(d.nine.opencode.original, 88)
  for (const [name, methods] of Object.entries(d))
    for (const record of Object.values(methods)) {
      assert.equal(record.total, name === "pooled" ? 384 : 192)
      assert.ok(record.strict.credit <= record.lenient.credit)
      assert.ok(record.lenient.credit <= record.original)
      assert.equal(Object.values(record.strict.pairs).reduce((a, b) => a + b) * 8, record.total)
    }
})
