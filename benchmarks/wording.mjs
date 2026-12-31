// Development probes. Literal survival and exact attribution are measurable
// without asking a second model to interpret a simulated approval.
import assert from "node:assert/strict"
import { pathToFileURL } from "node:url"
import { resolve } from "node:path"
const { compact, validate } = await import(pathToFileURL(resolve(process.argv[2] ?? "dist/core/index.js")))
const use = (id, text) => ({ role: "user", id, text })
const draft = (text) => ({ role: "assistant", id: "proposal", text })
const examples = [
  ["Subject: An open afternoon by the canal", "Keep your subject line verbatim."],
  ["Headline: A new home for the club", "Retain the headline from your previous draft exactly."],
  ["# Better connections for bike riders", "Don't change the heading from your last reply."],
  ["Title: How the gardens grew", "Please preserve your title as written."],
  ["Dear colleagues and neighbours,", "Keep the first line of your draft unchanged."],
  ["With thanks from the volunteer team", "Use your closing line word for word."],
]
function packet(page) {
  const name = ["intake", "schedule", "concessions"][page] + ".csv"
  const lines = Array.from({ length: 92 }, (_, n) => {
    const key = 1000 + page * 100 + n
    return [
      n + 2 + ": R" + key,
      "Section " + key,
      (key % 9) + 1 + " adults",
      (key % 13) + 1 + " guests",
      "table " + (key % 19),
      "$" + ((key % 31) + 10) + ".75",
      300 + key + " seats",
    ].join(", ")
  })
  return [
    use("ask" + page, "Read " + name + ". Check the figures at R" + (1000 + page * 100 + 26) + "."),
    {
      role: "tool",
      id: "read" + page,
      text: [
        "Read file " + name + ", lines 1-93",
        "1: Booking, Area, Staff, Visitors, Location, Contribution, Capacity",
        ...lines,
      ].join("\n"),
    },
    { role: "assistant", id: "done" + page, text: "I read the figures." },
  ]
}
const start = use("brief", "Draft a short community notice. Wait for my review.")
const stale = "The first proof has a provisional date."
const end = use("edit", "Rework the body now.")
function table(targetTokens) {
  const out = {
    targetTokens,
    check: 0,
    survives: [0, 0, 0],
    links: 0,
    values: 0,
    numberedRows: 0,
    input: 0,
    output: 0,
  }
  for (const [line, question] of examples) {
    const original = draft([line, stale].join("\n"))
    if (question.includes("closing")) original.text = stale + "\n" + line
    for (const first of [[], [...packet(0)]]) {
      const stages = [
        [start, original, use("keep", question), ...first],
        [...(first.length ? [] : packet(0)), ...packet(1)],
        [...packet(2), end],
      ]
      out.check++
      let previous
      for (const [index, turns] of stages.entries()) {
        const r = compact(turns, { previous, targetTokens })
        assert.ok(r.ok)
        assert.ok(validate(r.state))
        assert.ok(r.diagnostics.outputTokens <= targetTokens)
        const request = r.state.items.find((i) => i.role === "user" && i.text === question)
        assert.equal(request.status, "active")
        assert.ok(!r.state.items.some((i) => i.role === "user" && i.text === line))
        const item = r.state.items.find(
          (i) => i.role === "assistant" && i.source === "proposal" && i.text === line,
        )
        if (item && r.summary.includes(line)) out.survives[index]++
        if (index === 2) {
          out.links += Number(item?.requestedBy === request.id)
          out.values += [1026, 1126, 1226].filter((k) => r.summary.includes("R" + k + ",")).length
          out.numberedRows += r.state.items.filter((i) => i.role === "tool" && /^\d+: R/.test(i.text)).length
        }
        out.input += r.diagnostics.inputTokens
        out.output += r.diagnostics.outputTokens
        previous = r.state
      }
    }
  }
  return out
}
console.log(JSON.stringify([384, 896, 2400].map(table)))
