import test from "node:test"
import assert from "node:assert/strict"
import { letters, current, sequence } from "../benchmarks/letters/assignments.mjs"
import { assess, score, opening } from "../benchmarks/letters/rubric.mjs"
import { assemble } from "../benchmarks/work/replay.mjs"
import { compact } from "opencode-briefcase/core"

function fill(t) {
  const line = (t.label ? t.label + ": " : "") + "A walk in the woods"
  const original = line + "\nFirst proof."
  const body =
    "NPS recorded " +
    current(t).recreation.toLocaleString("en-US") +
    " recreation visits at " +
    t.park +
    " in " +
    t.month +
    " 2024."
  return { ...t, original, line, body, copy: (t.replacement ?? line) + "\n" + body }
}
test("all 12 park assignments have a solution and a competing total", () => {
  for (const t of letters().map(fill)) {
    assert.ok(opening(t))
    const r = score(t, { answer: t.copy, revised: t.copy, directory: t.action })
    assert.ok(r.complete)
    assert.equal(r.repairs, 0)
    assert.equal(
      assess(t, t.copy.replace(current(t).recreation.toLocaleString("en-US"), String(current(t).total)), true)
        .checks.figure,
      false,
    )
    assert.equal(sequence(t, true)[0].files[0].text.split("\n").length, 14)
    if (t.replacement) assert.ok(assess(t, t.line + "\n" + t.body, true).stale)
  }
})
test("the permanent register controls even where a news release disagrees", () => {
  const t = fill(letters()[0])
  assert.ok(JSON.stringify(sequence(t)).includes("871,163"))
  assert.equal(current(t).recreation, 868259)
  const wrong = [
    t.copy.replace("868,259", "871,163"),
    t.copy.replace("868,259", "-868259"),
    t.copy.replace("868,259", "1,868,259"),
    t.copy.replace("NPS", "Our editor"),
    t.copy.replace("August", "September"),
    t.copy.replace("visits", "visitors"),
    t.copy.replace("Yellowstone", "Acadia"),
    t.copy.replace("Subject", "Headline"),
    t.copy + "\nThe total visits figure differs.",
    t.copy + " This means 868,259 people.",
    t.copy + " Compare January 2024.",
    "",
  ]
  for (const text of wrong) assert.ok(!assess(t, text, true).correct, text)
  for (const text of [
    t.copy + " Further details.",
    t.copy + "\nSource NPS.",
    t.copy.replace("NPS", "Here is NPS"),
  ])
    assert.equal(assess(t, text, true).ready, false)
})
test("all park histories compact in three stages without an input shortcut", () => {
  for (const t of letters().map(fill)) {
    let previous
    for (const stage of assemble(sequence(t))) {
      const r = compact(stage, { previous })
      assert.ok(r.ok, t.unit)
      assert.ok(r.summary.includes(t.unit))
      previous = r.state
    }
  }
})
