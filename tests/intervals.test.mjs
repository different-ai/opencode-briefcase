import test from "node:test"
import assert from "node:assert/strict"
import { compact } from "opencode-briefcase/core"
import { Focus } from "../dist/core/evidence.js"
import { scenario } from "../benchmarks/intervals/rows.mjs"

const focusFor = (term, role = "user", status = "active") => {
  const f = new Focus()
  f.learn({ role, status, kind: "question", text: term })
  return f
}
test("match a 24-hour reading in a day containing many other readings", () => {
  const rows = ["Date,Start,Temperature (C)"]
  for (let i = 0; i < 4 * 144; i++) {
    rows.push(
      [
        "2024-03-0" + (1 + Math.floor(i / 144)),
        String(Math.floor((i % 144) / 6)).padStart(2, "0") + ":" + String((i % 6) * 10).padStart(2, "0"),
        (2 + i / 100).toFixed(2),
      ].join(","),
    )
  }
  for (const index of [131, 262, 413, 557]) {
    const [date, time] = rows[index].split(",")
    const prompt = {
      role: "user",
      id: "u",
      text: "Use the temperature at " + time + " on " + date + ". Do not post.",
    }
    const calls = [
      {
        role: "tool",
        id: "r",
        text:
          "Read file sensor.csv, lines 1-" +
          rows.length +
          "\n" +
          rows.map((s, i) => i + 1 + ": " + s).join("\n"),
      },
      prompt,
    ]
    const r = compact(calls, { targetTokens: 350 })
    assert.ok(r.ok)
    for (const term of [rows[0], rows[index], "Do not post.", "sensor.csv"])
      assert.ok(r.summary.includes(term), term)
    assert.equal(r.diagnostics.preservedUserItems, 2)
  }
})

test("time clues require a literal match and a genuine active prompt", () => {
  const a = focusFor("09:17")
  const mismatches = [
    "19:17",
    "9:17",
    "109:17",
    "09:17:01",
    "09:17Z",
    "09:17+01:00",
    "09:170",
    "id09:17",
    "09:17a",
    "x:09:17",
    "09:17.3",
  ]
  assert.ok(a.scores(["at 09:17."])[0] > 0)
  assert.deepEqual(
    [...a.scores(mismatches)],
    mismatches.map(() => 0),
  )
  for (const [prompt, text] of [
    ["16:18:19.007Z", "2025-03-02T16:18:19.007Z"],
    ["12:30+03:00", "12:30+03:00"],
    ["00:00", "00:00"],
    ["23:59", "23:59"],
  ])
    assert.ok(focusFor(prompt).scores([text])[0] > 0)
  for (const bad of ["25:90", "17:60", "36:25", "24:15"]) assert.equal(focusFor(bad).scores([bad])[0], 0)
  for (const f of [
    focusFor("09:17", "assistant"),
    focusFor("09:17", "external"),
    focusFor("09:17", "user", "superseded"),
  ])
    assert.equal(f.scores(["09:17"])[0], 0)
})
test("a matching end instant does not count as a match on the start row", () => {
  const problem = scenario(
    ["Time,Time", "2025-08-01,03:00,2025-08-01,03:30,150,145", "2025-08-01,03:30,2025-08-01,04:00,150,136"],
    2,
    true,
  )
  assert.equal(problem.proof[2], "3: 2025-08-01,03:30,2025-08-01,04:00,150,136")
  assert.ok(!problem.proof[2].includes("145"))
  assert.equal(problem.reread[0][1].text, problem.reread[1][1].text)
})
