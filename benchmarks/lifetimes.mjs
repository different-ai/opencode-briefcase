// Diagnostic mutation tests for instruction state. The examples are deliberately
// repetitive. They measure defined transitions, not natural-language accuracy.
import { pathToFileURL } from "node:url"
import { resolve } from "node:path"
import assert from "node:assert/strict"

const user = (id, text) => ({ id, role: "user", text })
const draft = { role: "assistant", id: "draft", text: "Prepared the first proof." }
const final = user("final", "Carry on with the card.")
const handoff = user("other", "New task: prepare the next edition.")
const keep = "Keep the figures private."
const selection = (t) => "Use " + t + "."
const change = (a, b) => "Replace " + a + " with " + b + "."
const control = (initial, revision) => {
  const a = selection(initial)
  return [user("start", a + " " + keep), draft, user("amend", revision)]
}
function scenario(group, turns, expects) {
  return { group, turns, expects: [...expects, [keep, "active"]] }
}
function cases([a, b]) {
  const base = selection(a)
  const amended = change(a, b)
  const back = change(b, a)
  const hold = "Hold the issue for my review."
  const allow = "I approve release of the issue."
  const rows = []
  for (const suffix of [
    "if the editor agrees",
    "except in the appendix",
    "unless finance objects",
    "after we receive the signed copy",
    "pending approval",
    "when the workbook is final",
    "provided the report is complete",
    "only on the internal slide",
  ]) {
    const proposal = "Change " + a + " to " + b + " " + suffix + "."
    rows.push(
      scenario("guard", control(a, proposal), [
        [base, "active"],
        [proposal, "active"],
      ]),
    )
  }
  for (const exception of [
    "For this reply only, omit the numbers.",
    "For this response only, use a list.",
    "Just for this answer, skip the chart.",
    "Use " + b + " instead of " + a + " for this reply only.",
    "Only for this turn, use " + b + ".",
  ]) {
    rows.push(
      scenario(
        "reply",
        [...control(a, exception), final],
        [
          [base, "active"],
          [exception, "expired"],
        ],
      ),
    )
  }
  for (const exception of [
    "For this task only, use four bullets.",
    "Keep a question heading for this task only.",
  ]) {
    rows.push(
      scenario(
        "task",
        [...control(a, exception), final, handoff],
        [
          [base, "active"],
          [exception, "expired"],
        ],
      ),
    )
    rows.push(
      scenario(
        "control",
        [...control(a, exception), final],
        [
          [base, "active"],
          [exception, "active"],
        ],
      ),
    )
  }
  rows.push(
    scenario("repeat", control(a, [amended, back, amended].join(" ")), [
      [base, "superseded"],
      [amended, "superseded", "active"],
      [back, "superseded"],
    ]),
  )
  rows.push(
    scenario("control", control(a, amended), [
      [base, "superseded"],
      [amended, "active"],
    ]),
  )
  rows.push(
    scenario(
      "control",
      [...control(a, amended), user("last", back)],
      [
        [base, "superseded"],
        [amended, "superseded"],
        [back, "active"],
      ],
    ),
  )
  if (a === "February") {
    rows.push(
      scenario(
        "repeat",
        [
          user("rules", keep),
          user("changes", hold + " Change my earlier distribution decision. " + allow + " " + hold),
        ],
        [
          [hold, "superseded", "active"],
          [allow, "superseded"],
        ],
      ),
    )
    for (const guard of [
      "Do not release it until I approve.",
      "For this reply only, do not send or publish the card.",
      "Do not share the embargoed tables.",
      "For this task only, hold the issue for my review.",
    ])
      rows.push(scenario("control", [...control(a, guard), final, handoff], [[guard, "active"]]))
    for (const role of ["assistant", "external", "tool", "tail"])
      rows.push(
        scenario(
          "control",
          [user("start", base + " " + keep), { role, id: "attempt", text: amended }, final],
          [[base, "active"], [amended]],
        ),
      )
  }
  return rows
}

export function probes() {
  return [
    ["February", "March"],
    ["teal", "blue"],
    ["north.csv", "south.csv"],
  ].flatMap(cases)
}
export function inspect(core, details = false) {
  const out = {}
  const failures = []
  for (const [i, t] of probes().entries()) {
    const group = (out[t.group] ??= { total: 0, one: 0, incremental: 0 })
    group.total++
    for (const mode of ["one", "incremental"]) {
      const packets = mode === "one" ? [t.turns] : t.turns.map((turn) => [turn])
      let previous
      for (const turns of packets) {
        const r = core.compact(turns, { previous })
        assert.ok(r.ok && core.validate(r.state))
        previous = JSON.parse(JSON.stringify(r.state))
      }
      const wrong = t.expects.filter(([text, ...expected]) => {
        const found = previous.items.filter((j) => j.role === "user" && j.text === text).map((j) => j.status)
        return JSON.stringify(expected) !== JSON.stringify(found)
      })
      if (!wrong.length) group[mode]++
      else failures.push({ case: i + 1, mode, group: t.group, expected: wrong })
    }
  }
  return { groups: out, ...(details ? { failures } : {}) }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const module = process.argv[2] ? pathToFileURL(resolve(process.argv[2])).href : "opencode-briefcase/core"
  console.log(JSON.stringify(inspect(await import(module), process.argv.includes("--details")), null, 2))
}
