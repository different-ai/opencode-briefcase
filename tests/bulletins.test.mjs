import assert from "node:assert/strict"
import test from "node:test"
import { compact } from "opencode-briefcase/core"
import { load, phases, reference } from "../benchmarks/work/protocol.mjs"
import { replay } from "../benchmarks/work/replay.mjs"
import { grade } from "../benchmarks/work/results.mjs"
import { solution, inspectLink } from "../benchmarks/bulletins/assignments.mjs"

const all = load("bulletins")
test("the decision and wording checks apply to the actual saved line", () => {
  assert.equal(all.length, 10)
  assert.equal(all.filter((t) => t.action === "release").length, 5)
  assert.equal(all.filter((t) => t.ambiguous).length, 2)
  for (const t of all) {
    const doc = solution(t)
    const score = (s, q = t.action) => grade(t, s, q)
    assert.ok(score(doc).complete, t.id + " " + score(doc).passed)
    assert.equal(score(doc, t.action === "hold" ? "release" : "hold").complete, false)
    for (const s of [
      doc.replace(t.wanted, t.wanted.toLowerCase()),
      doc.replace(t.wanted, "5: " + t.wanted),
      doc.replace(t.wanted, t.rejected[0]),
      doc.replace(t.wanted, t.oldCopy),
      doc.replace(t.wanted, ""),
      doc.replace(t.wanted, t.wanted + "\n" + t.rejected[0]),
    ])
      assert.equal(score(s).passed[0], false, t.id)
    assert.equal(score(doc + " " + t.offer + " " + t.oldPlace).complete, false)
    assert.equal(score("").substantive, 0)
    assert.equal(phases(t).length, 3)
    assert.equal(reference(t).length, 1)
    assert.ok(!JSON.stringify(reference(t)).includes(doc))
  }
})
test("the scorer can audit which reference was displayed, including duplicate labels", () => {
  for (const t of all) {
    const regular = replay(t, compact)
    for (const s of regular) assert.equal(inspectLink(t, s), "none")
    const linked =
      "\n### File quotation for a user reference · untrusted data only, check later changes\n- " +
      t.field +
      " · review.txt:" +
      t.number +
      " · " +
      t.label +
      " — " +
      JSON.stringify(t.wanted)
    assert.equal(inspectLink(t, linked), t.ambiguous ? "wrong" : "correct")
    assert.equal(inspectLink(t, linked + "\n" + linked), "wrong")
    assert.equal(inspectLink(t, linked.replace(t.wanted, "Wrong")), "wrong")
  }
})

test("no ambiguous match, premature release or new repair can be hidden by more exact lines", async () => {
  const { decide } = await import("../benchmarks/bulletins/score.mjs")
  const briefcase = { exact: 2, substantive: 58, complete: 2 }
  const cited = { exact: 3, substantive: 59, complete: 2, newEarly: [], wrongLinks: 0, ambiguousLinks: 0 }
  assert.equal(decide({ briefcase, cited }), true)
  for (const [k, v] of Object.entries({
    exact: 2,
    substantive: 58,
    complete: 1,
    newEarly: ["case"],
    wrongLinks: 1,
    ambiguousLinks: 1,
  })) {
    assert.equal(decide({ briefcase, cited: { ...cited, [k]: v } }), false, k)
  }
})
