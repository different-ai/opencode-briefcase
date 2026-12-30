import { test } from "node:test"
import assert from "node:assert/strict"
import { decide } from "../benchmarks/blocks/score.mjs"

test("a shorter answer cannot compensate for new premature release or dropped factual lines", () => {
  const a = {
    complete: 1,
    blocked: 0,
    protected: 15,
    facts: 4,
    exactRows: 4,
    lineEdits: 56,
    labels: 2,
    wordEdits: 110,
  }
  const b = { ...a, lineEdits: 45, labels: 1 }
  const t = { ordinary: a, blocks: b, premature: [], inputs: [], selections: [] }
  const good = (other) => decide("edits", [t, other])
  assert.equal(good(t), true)
  for (const k of ["premature", "inputs", "selections"]) assert.equal(good({ ...t, [k]: ["case"] }), false)
  for (const change of [
    { facts: 3 },
    { lineEdits: 57 },
    { exactRows: 3 },
    { complete: 0 },
    { blocked: 1 },
    { protected: 10 },
  ])
    assert.equal(good({ ...t, blocks: { ...b, ...change } }), false)
  const g = {
    ordinary: { repairs: 5, substantive: 40, complete: 1, blocked: 0, both: 2 },
    blocks: { repairs: 4, substantive: 41, complete: 1, blocked: 0, both: 1 },
    premature: [],
    inputs: [],
    selections: [],
  }
  assert.equal(decide("gallery", [g, g]), false)
  assert.equal(decide("inbox", [g, g]), true)
})
