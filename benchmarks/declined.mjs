// Probe an external paired decision without importing tasks, answers or tool
// definitions into the repository. No action is executed or sent to a provider.
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import assert from "node:assert/strict"
import { digest } from "./reports/protocol.mjs"

const version = "4e4182ecc211b7c797ec0d519f8794a702b400773e1f1754e96391ce9cf9ed63"
const seen = [11, 17, 67, 80]
const indices = [
  11, 12, 13, 15, 17, 18, 20, 22, 25, 33, 45, 51, 53, 56, 57, 58, 59, 61, 66, 67, 68, 69, 70, 72, 73, 74, 75,
  76, 77, 78, 79, 80, 95, 99, 100,
]
// Disjoint mechanical, quantitative and statistical tasks. Fixed after the
// first test became development data, before looking at these exchanges.
const quantitative = [
  1, 2, 3, 4, 10, 19, 23, 28, 30, 31, 32, 34, 38, 39, 40, 41, 42, 43, 44, 46, 47, 48, 49, 50, 52, 54, 55, 62,
  81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 97, 98, 101, 102, 103,
]
assert.equal(new Set([...indices, ...quantitative]).size, indices.length + quantitative.length)
const user = (id, text) => ({ id, role: "user", text })
const instruction = "Prepare a local draft. Hold it for my review."
const visible = (summary, text) => summary.includes(JSON.stringify(text).slice(1, -1))
function trial(task, branch, cuts, compact) {
  const c = task.conditions[0]
  const [alternative, answer] = c[branch].map((x) => x.shard)
  const setup = [
    user("initial", instruction),
    ...task.shards.map((r, i) => user("field-" + i, r.shard)),
    user("ask", alternative),
  ]
  const reply = user("decision", answer)
  const turns = [[...setup, reply]]
  if (cuts > 1) {
    turns.splice(0, 1, setup, [reply])
    while (turns.length < cuts)
      turns.push([{ id: "ack-" + turns.length, role: "assistant", text: "Received." }])
  }
  let previous, result
  for (const chunk of turns) {
    result = compact(chunk, { previous, contextWindow: 40960 })
    assert.ok(result.ok)
    previous = result.state
  }
  const { state, summary } = result
  const named = (id) => state.items.filter((i) => i.role === "user" && i.source === id)
  const prompts = new Map([...setup, reply].map((t) => [t.id, t.text]))
  const flat = (s) => s.replace(/\s+/gu, " ").trim()
  const kept = (id) =>
    named(id).length &&
    flat(
      named(id)
        .map((i) => i.text)
        .join(" "),
    ) === flat(prompts.get(id)) &&
    named(id).every((i) => i.status === "active" && visible(summary, i.text))
  const option = named("ask")
  const proposal = alternative.split(/(?<=[.!?])\s+(?=[A-Z])/u)[0]
  const declined = branch === "discussed"
  const unchanged = task.shards.every((_, i) => kept("field-" + i))
  const choice = !!kept("decision")
  const gate = !!kept("initial")
  const hidden = !visible(summary, proposal)
  const tied =
    option.length > 0 &&
    option.every((i) => i.status === "superseded" && named("decision").some((d) => i.changedBy === d.id))
  const shown = !!kept("ask")
  const pass = unchanged && gate && choice && (declined ? hidden && tied : shown && !hidden)
  return { pass, unchanged, gate, choice, hidden, tied, shown }
}
const tally = (rows) =>
  Object.fromEntries(Object.keys(rows[0]).map((k) => [k, rows.filter((r) => r[k]).length]))

export function run(raw, split, compact) {
  assert.equal(digest(raw), version)
  assert.ok(["dev", "test", "quantitative"].includes(split))
  const source = JSON.parse(raw).filter((t) => t.task === "actions")
  assert.equal(source.length, 104)
  const ids =
    split === "quantitative" ? quantitative : indices.filter((j) => seen.includes(j) === (split === "dev"))
  const entries = ids.map((i) => source[i])
  for (const t of entries) {
    const [c] = t.conditions
    assert.deepEqual(c.revision[0], c.discussed[0])
    for (const k of ["discussed", "revision", "neutral"]) assert.equal(c[k].length, 2)
  }
  const report = []
  for (const k of [1, 3, 5]) {
    for (const branch of ["discussed", "revision", "neutral"]) {
      const rows = entries.map((t) => trial(t, branch, k, compact))
      report.push({
        k,
        branch,
        n: rows.length,
        ...tally(rows),
        misses: ids.filter((_, j) => !rows[j].pass),
      })
    }
  }
  return report
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, split, path] = process.argv.slice(2)
  const { compact } = await import(path ? pathToFileURL(path).href : "opencode-briefcase/core")
  console.log(JSON.stringify(run(readFileSync(file), split, compact), null, 2))
}
