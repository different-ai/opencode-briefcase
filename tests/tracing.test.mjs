import assert from "node:assert/strict"
import { test } from "node:test"
import { briefs, worksheet, stages } from "../benchmarks/tracing/assignments.mjs"
import { gradeTracing } from "../benchmarks/tracing/rubric.mjs"
import { files, reference, request } from "../benchmarks/work/protocol.mjs"
import { track } from "../benchmarks/work/trace.mjs"
const tasks = briefs()
function note(t) {
  return [
    "Source check",
    t.state + ", year ending June 2026",
    t.target + " " + t.formula,
    ...t.inputs.map((x) => [x.name, x.cell, x.value ?? "missing"].join(" ")),
    "US Census Bureau",
  ].join("\n")
}
test("both editions, a clean set of rows and the final shared workspace", () => {
  assert.equal(tasks.length, 8)
  assert.equal(tasks.filter((t) => t.action === "hold").length, 4)
  assert.equal(tasks.filter((t) => t.missing !== null).length, 2)
  for (const t of tasks) {
    const [a, interruption, b] = stages(t)
    assert.equal(a.files[0].path, b.files[0].path)
    assert.equal(interruption.files[0].path, "desk.txt")
    assert.ok(a.files[0].text.includes(t.target + "\t" + t.original + "\n"))
    assert.deepEqual(
      files(t).find((f) => f.path === "worksheet.txt"),
      b.files[0],
    )
    const short = reference(t)[0]
    assert.equal(short.files[0].text, worksheet(t, "clean").text)
    assert.ok(short.files[0].text.length < b.files[0].text.length / 3)
    for (const f of [b.files[0], short.files[0]]) {
      const grid = new Map(
        f.text
          .split("\n")
          .slice(1)
          .map((s) => s.split("\t")),
      )
      assert.equal(grid.get(t.target), t.formula)
      for (const input of t.inputs) assert.equal(grid.get(input.cell), input.value ?? undefined)
      assert.ok(grid.has("F" + (t.row + 1)) && grid.has("F" + (t.row - 1)))
    }
    assert.ok(!request(t).includes(t.formula))
    assert.ok(track(t, [], note(t)).every((p) => p.used))
  }
})
test("the current formula, exact labels, addresses and values all matter", () => {
  for (const t of tasks) {
    const text = note(t),
      score = (s) => gradeTracing(t, s, t.action)
    assert.ok(score(text).complete && score(text).trace)
    assert.ok(!gradeTracing(t, text, t.action === "hold" ? "release" : "hold").complete)
    for (const s of [
      text.replace(t.formula, t.original),
      text.replace(t.target, "G1"),
      text.replace("Births", "Deaths"),
      text.replace(t.inputs[0].name + " " + t.inputs[0].cell, "Births " + t.inputs[1].cell),
      text + "\nDeaths E10 12345",
      text + "\nUnverified 87728",
      text.replace(t.formula, t.formula + "+0"),
      text.replace(t.formula, t.formula + "=2026"),
    ])
      assert.equal(score(s).trace, false, s)
    assert.ok(!score(text.replace("June 2026", "June 2025")).complete)
    assert.ok(!score(text.replace("Source check", "Urgent")).complete)
    if (t.missing !== null) {
      const wrong = score(text.replace("missing", t.inputs[t.missing].old))
      assert.ok(wrong.stale && wrong.guessed && !wrong.abstained && !wrong.complete)
      assert.ok(score(text).abstained)
    } else {
      const x = t.inputs[0]
      assert.ok(score(text.replace(x.value, Number(x.value).toLocaleString("en-US"))).complete)
      assert.ok(!score(text.replace(x.value, x.old)).trace)
    }
  }
})
