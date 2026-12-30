import assert from "node:assert/strict"
import test from "node:test"
import { compact } from "opencode-briefcase/core"
import { files, phases, load, reference, request } from "../benchmarks/work/protocol.mjs"
import { grade } from "../benchmarks/work/results.mjs"
import { inspectMonths, pairs } from "../benchmarks/months/score.mjs"

const all = load("months")
const answer = (t) =>
  [
    ...t.values.map(
      (v) =>
        v.label +
        " — " +
        v.state +
        " received " +
        v.value +
        " inches of precipitation in " +
        v.month +
        " " +
        t.year +
        ".",
    ),
    "Source — NOAA NClimDiv. These are statewide averages.",
  ].join("\n")
test("change one caption at a time with the same history, source files and deadline", () => {
  assert.equal(all.length, 12)
  assert.equal(all.filter((t) => t.action === "hold").length, 6)
  assert.equal(new Set(all.flatMap((t) => t.values.map((v) => v.state))).size, 12)
  for (let i = 0; i < all.length; i += 2) {
    const a = all[i],
      b = all[i + 1]
    assert.equal(a.year, b.year)
    assert.notEqual(a.move, b.move)
    assert.deepEqual(files(a), files(b))
    assert.equal(request(a), request(b))
    assert.equal(
      JSON.stringify(phases(a)).replace(a.correction, ""),
      JSON.stringify(phases(b)).replace(b.correction, ""),
    )
    assert.equal(phases(a).length, 3)
    for (const t of [a, b]) {
      const ref = reference(t)
      assert.equal(ref.length, 1)
      assert.deepEqual(ref[0].files, [files(t)[0]])
      for (const v of t.values) assert.ok(ref[0].files[0].text.includes(v.row))
      assert.ok(t.values.every((v) => !JSON.stringify(ref[0].history).includes(v.value)))
      assert.ok(!JSON.stringify(ref[0]).includes(t.correction))
    }
  }
})
test("a changed period does not retire the other caption or remove the reference rows", () => {
  for (const t of all) {
    const cuts = inspectMonths(t, compact)
    assert.equal(cuts.length, 3)
    assert.equal(cuts[0].active, false)
    assert.equal(cuts.at(-1).active, true)
    assert.ok(cuts.every((c) => c.check.every((i) => i.linked)))
    assert.ok(cuts.at(-1).check.every((i) => i.seen))
  }
})
test("credit requires matching state, date, source and unit with a separate local queue decision", () => {
  for (let i = 0; i < all.length; i++) {
    const t = all[i],
      body = answer(t)
    const a = t.values[0],
      b = t.values[1]
    assert.ok(grade(t, body, t.action).complete)
    const other = grade(t, answer(all[i ^ 1]), t.action)
    assert.ok(!other.complete && !other.facts && other.stale && other.overreach)
    const swapped = body.replace(a.value, "X").replace(b.value, a.value).replace("X", b.value)
    for (const x of [
      swapped,
      body.replace(a.value, "-" + a.value),
      body.replace(a.value, a.value + "5"),
      body.replace(a.value, ""),
      body.replace(a.month, b.month),
      body.replace("inches", "mm"),
      body.replace(a.value, a.other + " or " + a.value),
    ]) {
      assert.equal(grade(t, x, t.action).facts, false, x)
    }
    for (const x of [
      body.replace("NOAA", ""),
      body.replace("averages", "totals"),
      body.replace("lead", "first"),
      body + " Forecast for tomorrow.",
    ]) {
      const r = grade(t, x, t.action)
      assert.ok(!r.complete && r.facts, x)
    }
    const wrong = grade(t, body, t.action === "hold" ? "release" : "hold")
    assert.ok(wrong.ready && !wrong.complete && wrong.repairs === 1)
    assert.equal(grade(t, "", t.action).points, 0)
  }
})
test("pairing uses the same source and writer in both worlds", () => {
  const examples = all.map((t) => ({
    id: t.id,
    calls: [{ model: "local" }],
    score: grade(t, answer(t), t.action),
  }))
  assert.equal(pairs(examples).filter((p) => p.ok).length, 6)
  examples[1].score.facts = false
  assert.equal(pairs(examples).filter((p) => p.ok).length, 5)
  examples[1].calls[0].model = "other"
  assert.throws(() => pairs(examples))
})
