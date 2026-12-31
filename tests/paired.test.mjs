import { test } from "node:test"
import assert from "node:assert/strict"
import { matchedDifferences, holm } from "../benchmarks/paired.mjs"

test("two models succeeding on the same 3 assignments yield 3 independent sign flips", () => {
  assert.deepEqual(matchedDifferences([2, 2, 2]), {
    tasks: 3,
    wins: 3,
    ties: 0,
    losses: 0,
    meanDifference: 1,
    twoSidedP: 0.25,
  })
  assert.equal(matchedDifferences([1, 1, 1, 1]).twoSidedP, 0.125)
  assert.equal(matchedDifferences([1, -1, 2, -2]).twoSidedP, 1)
  assert.deepEqual(matchedDifferences([0, 0]), {
    tasks: 2,
    wins: 0,
    ties: 2,
    losses: 0,
    meanDifference: 0,
    twoSidedP: 1,
  })
  assert.throws(() => matchedDifferences([3]))
  assert.throws(() => matchedDifferences([]))
})
test("mixed paired changes agree with exhaustive enumeration, including ties", () => {
  const deltas = [2, 1, 1, -1, 0, 1, -2, 2]
  const total = 2 ** deltas.length
  let extreme = 0
  const magnitude = Math.abs(deltas.reduce((a, b) => a + b, 0))
  for (let i = 0; i < total; i++) {
    if (Math.abs(deltas.reduce((a, b, n) => a + ((i >> n) & 1 ? b : -b), 0)) >= magnitude) extreme++
  }
  const score = matchedDifferences(deltas)
  assert.equal(score.twoSidedP, extreme / total)
  assert.equal(score.meanDifference, 4 / 16)
})
test("Holm adjustments apply only to the declared family and never decrease with rank", () => {
  const raw = { opencode: 0.08, improved: 0.03, prune: 0.05 }
  assert.deepEqual(holm(raw), { opencode: 0.1, improved: 0.09, prune: 0.1 })
  assert.deepEqual(holm({ a: 0.95, b: 0.8 }), { a: 1, b: 1 })
  assert.deepEqual(raw, { opencode: 0.08, improved: 0.03, prune: 0.05 })
})

import { joint } from "../benchmarks/paired.mjs"
test("the joint comparison uses one paired difference per distinct assignment", () => {
  const make = (values) => values.map((success) => ({ score: { success } }))
  const one = {
    briefcase: make([true, true, false]),
    prune: make([false, true, false]),
    opencode: make([false, false, true]),
    improved: make([false, false, false]),
  }
  const two = {
    briefcase: make([true, false, false]),
    prune: make([false, true, true]),
    opencode: make([false, false, false]),
    improved: make([false, false, false]),
  }
  const result = joint(one, two)
  assert.equal(result.prune.tasks, 3)
  assert.equal(result.prune.meanDifference, 0)
  assert.equal(result.prune.wins, 1)
  assert.equal(result.prune.losses, 2)
  // Three successful Briefcase submissions and one successful OpenCode submission.
  assert.equal(result.opencode.meanDifference, (3 - 1) / 6)
  assert.deepEqual([result.opencode.wins, result.opencode.ties, result.opencode.losses], [2, 0, 1])
  assert.equal(result.improved.meanDifference, 0.5)
  assert.ok(result.improved.adjustedP >= result.improved.twoSidedP)
})
