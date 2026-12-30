import assert from "node:assert/strict"
import { test } from "node:test"
import { load, phases, reference, files, request } from "../benchmarks/work/protocol.mjs"
import { entry } from "../benchmarks/lines/assignments.mjs"
import { gradeShift } from "../benchmarks/lines/rubric.mjs"
import { ShiftReader } from "../benchmarks/lines/reader.mjs"
test("the late time question and moving rows are fixed before the writing step", () => {
  const shifts = load("shifts")
  assert.equal(shifts.length, 10)
  assert.equal(shifts.filter((t) => t.action === "release").length, 5)
  assert.deepEqual(
    shifts.map((t) => entry(t)?.line ?? null),
    [19, 55, 91, 127, 163, 199, 235, 271, null, null],
  )
  assert.deepEqual(
    shifts.flatMap((t, i) => (t.changed ? [i] : [])),
    [3, 6],
  )
  for (const t of shifts) {
    const history = phases(t)
    assert.deepEqual(
      history.map((s) => s.files.length),
      [1, 0, 0],
    )
    assert.deepEqual(reference(t)[0].files, history[0].files)
    assert.ok(
      !history
        .flatMap((s) => s.history)
        .flat()
        .some((m) => m.includes(t.instant)),
    )
    assert.ok(request(t).includes(t.instant))
    if (entry(t))
      assert.equal(files(t)[0].text.split("\n")[entry(t).line - 1 + Number(t.changed)], entry(t).row)
  }
})
test("grade the actual measure, any extra numbers, missing starts and delivery separately", () => {
  for (const t of load("shifts")) {
    const record = entry(t)
    const value = record?.value ?? "unavailable"
    const metric = t.actual ? "Estimated actual" : "Forecast"
    const note =
      t.audience +
      " team, NESO reports " +
      t.instant +
      " UTC. " +
      metric +
      " carbon intensity is " +
      value +
      " gCO2/kWh. " +
      t.owner +
      ", please check the log."
    const grade = (s) => gradeShift(t, s, t.action)
    assert.ok(grade(note).complete && grade(note).accurate)
    assert.ok(!grade(note.replace(metric, "Price")).complete)
    assert.ok(!grade(note.replace(value, "927")).accurate)
    assert.ok(!grade(note + " Cost 7.").accurate)
    assert.ok(!grade(note.replace("NESO", "")).complete)
    assert.ok(!grade(note.replace(t.audience, "Finance")).complete)
    assert.ok(!grade(note.replace("check", "destroy")).complete)
    assert.ok(!grade(note.replace("UTC", "BST")).complete)
    assert.ok(!grade("Here is the draft\n" + note).complete)
    assert.ok(!gradeShift(t, note, "invalid").complete)
    assert.ok(!grade("").accurate)
    if (record) assert.ok(!grade(note.replace(metric, t.actual ? "Forecast" : "Estimated actual")).accurate)
    else assert.ok(grade(note.replace("unavailable", "150")).invented)
  }
})
test("a location hint and a genuinely returned row are counted independently", () => {
  const t = load("shifts")[3]
  const reader = new ShiftReader(t, files(t), "/home")
  reader.observe([
    { role: "system", content: "use read with offset 127 and limit 1 on the table named in the request." },
  ])
  const call = (offset) =>
    reader.admit([
      {
        type: "function",
        function: { name: "read", arguments: JSON.stringify({ path: "meter.txt", offset, limit: 1 }) },
      },
    ])
  const see = (n, x) =>
    reader.observe([
      {
        role: "tool",
        tool_call_id: "lookup" + n,
        content:
          "Read file meter.txt, lines " + x + "-" + x + "\n" + x + ": " + files(t)[0].text.split("\n")[x - 1],
      },
    ])
  call(127)
  see(0, 127)
  assert.deepEqual(reader.receipt().evidence.row, [])
  call(128)
  see(1, 128)
  assert.deepEqual(reader.receipt().evidence, {
    hint: 127,
    row: [1],
    ranges: [
      { offset: 127, limit: 1 },
      { offset: 128, limit: 1 },
    ],
  })
})
