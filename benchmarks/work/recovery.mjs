// Descriptive evidence only. A delivered read can cover a partial file. The
// receipt lacks offsets, so it cannot show that the writer saw a given line.
import assert from "node:assert/strict"
import { pathToFileURL } from "node:url"
import { readFileSync } from "node:fs"
import { arms, load, files, phases, request } from "./protocol.mjs"
import { verify, matchModels } from "./results.mjs"

const includes = (text, term) => text.toLowerCase().includes(term.toLowerCase())
export function sources(t, r) {
  assert.equal(t.id, r.id)
  const available = files(t)
  const stages = phases(t)
  const dialogue = stages.flatMap((s) => s.history.flat()).concat(request(t))
  return r.trace.map(({ term, seen, used }) => {
    const current = available.filter((f) => includes(f.text, term))
    const paths = new Set(
      stages.flatMap((s) => s.files.filter((f) => includes(f.text, term)).map((f) => f.path)),
    )
    const source = current.length === 1 && paths.size === 1 ? current[0].path : null
    const otherClue = dialogue.some((text) => includes(text, term))
    return {
      id: r.id,
      model: r.calls[0].model,
      arm: r.arm,
      term,
      source,
      otherClue,
      eligible: !!(seen && source && !otherClue),
      present: seen.endsWith("1"),
      requested: !!source && r.reads.includes(source),
      delivered: !!source && r.delivered.some((index) => r.reads[index] === source),
      used,
    }
  })
}
export function recovery(data) {
  const rows = data.filter((d) => d.eligible)
  const count = (f) => rows.filter(f).length
  return {
    total: data.length,
    eligible: rows.length,
    present: count((d) => d.present),
    presentUnused: count((d) => d.present && !d.used),
    absent: count((d) => !d.present),
    requestedAfterLoss: count((d) => !d.present && d.requested),
    deliveredAfterLoss: count((d) => !d.present && d.delivered),
    usedAfterDelivery: count((d) => !d.present && d.delivered && d.used),
    usedWithoutDelivery: count((d) => !d.present && !d.delivered && d.used),
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [split, ...paths] = process.argv.slice(2)
  const tasks = load(split)
  const methods = split === "dev" && paths[0] === "--selected" ? ["briefcase"] : arms
  if (methods !== arms) paths.shift()
  assert.ok(paths.length)
  const desks = paths.map((path) =>
    verify(tasks, readFileSync(path, "utf8").trimEnd().split("\n").map(JSON.parse), methods),
  )
  for (const other of desks.slice(1)) matchModels(desks[0], other, methods)
  const data = desks.flatMap((desk) =>
    methods.flatMap((a) => desk[a].flatMap((r, i) => sources(tasks[i], r))),
  )
  const summary = (rows) =>
    Object.fromEntries(
      methods
        .filter((a) => !["clean", "full"].includes(a))
        .map((a) => [a, recovery(rows.filter((r) => r.arm === a))]),
    )
  const models = desks.map((d) => d.briefcase[0].calls[0].model)
  console.log(
    JSON.stringify(
      {
        total: summary(data),
        byModel: Object.fromEntries(models.map((m) => [m, summary(data.filter((r) => r.model === m))])),
        data,
      },
      null,
      2,
    ),
  )
}
