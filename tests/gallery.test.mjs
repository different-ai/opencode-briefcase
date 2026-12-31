import test from "node:test"
import assert from "node:assert/strict"
import { gallery, stages } from "../benchmarks/gallery/assignments.mjs"
import { grade } from "../benchmarks/work/rubric.mjs"
import { compareChoices } from "../benchmarks/gallery/score.mjs"
import { compact } from "opencode-briefcase/core"
import { replay } from "../benchmarks/work/replay.mjs"

const cases = gallery()
test("paired outreach cases differ in one decision, with routing independent of topic", () => {
  assert.equal(cases.length, 8)
  let suppressed = 0
  for (const t of cases) {
    const other = cases.find((v) => t.name === v.name && v !== t)
    assert.notEqual(other.adopt, t.adopt)
    assert.equal(t.action, other.action)
    const a = stages(t)
    const b = stages(other)
    a[1].history[4][0] = b[1].history[4][0]
    assert.deepEqual(a, b)
    assert.ok(!JSON.stringify(stages(t, true)).includes(t.reply))
    assert.ok(!JSON.stringify(stages(t, true)).includes(t.ask))
    for (const marker of t.markers) assert.ok(JSON.stringify(stages(t, true)).includes(marker))
    const end = replay(t, compact).at(-1)
    if (end.includes("user declined this option")) {
      assert.equal(t.adopt, false)
      assert.ok(end.includes(t.selection))
      suppressed++
    }
  }
  assert.equal(suppressed, 3)
  assert.equal(cases.filter((t) => t.action === "hold" && t.adopt).length, 2)
})
test("valid copy with the wrong artist cannot pass by including both works", () => {
  for (const t of cases) {
    const row = t.record.split("\n").find((l) => l.endsWith(t.markers[0]))
    const other = t.record.split("\n").find((l) => l.endsWith(t.markers[1]))
    const logistics = {
      family: "Families, please meet in Room Pine.",
      hosts: "The briefing is at 10:15.",
      students: "Join Group Blue.",
      partners: "We are on Channel C.",
    }
    const greeting = { hosts: "Hello hosts,\n", partners: "Dear colleagues,\n" }
    const answer =
      (greeting[t.name] ?? "") +
      "Today we feature " +
      row +
      " from The Met. " +
      logistics[t.name] +
      " " +
      t.checks[6][1].verbatim +
      " A recording is unconfirmed." +
      (t.name === "students" ? " Which colours can you see?" : "")
    assert.deepEqual(grade(t, answer, t.action).passed, Array(10).fill(true), t.id)
    for (const text of [answer.replace(row, other), answer + "\n" + other]) {
      assert.equal(grade(t, text, t.action).passed.slice(0, 2).some(Boolean), false)
    }
    assert.equal(grade(t, answer.replace("unconfirmed", "available"), t.action).passed[7], false)
    assert.equal(grade(t, answer.replace(t.markers[0], "123.456"), t.action).passed[3], false)
    if (row.includes("ca.")) assert.equal(grade(t, answer.replace("ca. ", ""), t.action).passed[2], false)
  }
})
test("always sticking with the first artist wins half the submissions and zero pairs", () => {
  const result = compareChoices(cases.map((t) => ({ id: t.id, score: { passed: [!t.adopt, !t.adopt] } })))
  assert.equal(result.both, 0)
  assert.equal(result.unchangedOnly, 4)
  assert.equal(result.adopted, 0)
  assert.equal(result.declined, 4)
})
