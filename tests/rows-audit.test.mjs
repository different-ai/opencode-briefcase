import test from "node:test"
import assert from "node:assert/strict"
import { advance, pair } from "../benchmarks/rows/score.mjs"

test("partial table results need correct files and fields, all headings and no extra damage", () => {
  const ordinary = {
    n: 8,
    exact: 1,
    pop: 2,
    rate: 2,
    bothRows: 8,
    unchanged: 3,
    claims: 2,
    preserved: 8,
    rejected: 0,
    input: 800,
  }
  const rows = { ...ordinary, exact: 2, pop: 3, input: 700 }
  const works = { ordinary, rows }
  const flat = { ordinary, rows: ordinary }
  assert.equal(advance([works, flat]), true)
  for (const [k, v] of Object.entries({
    exact: 1,
    pop: 2,
    rate: 1,
    bothRows: 7,
    unchanged: 4,
    claims: 3,
    preserved: 7,
    rejected: 1,
    input: 800,
  }))
    assert.equal(advance([{ ordinary, rows: { ...rows, [k]: v } }, flat]), false, k)
  assert.equal(advance([works, works, { ordinary, rows: { ...rows, exact: 0 } }]), false)
  assert.equal(advance([{ ordinary: { ...ordinary, bothRows: 7 }, rows }, flat]), false)
})

test("comparisons reject a different selected item or non-summary request change", () => {
  const row = {
    id: "i",
    calls: [{ build: "b" }],
    firstRequest: "1",
    selections: ["2", "3"],
    checkpoints: [{ tailSize: 1 }],
  }
  pair(row, structuredClone(row))
  assert.throws(() => pair(row, { ...row, firstRequest: "2" }))
  assert.throws(() => pair(row, { ...row, selections: ["3", "2"] }))
})
