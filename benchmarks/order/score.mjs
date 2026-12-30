import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { load } from "../work/protocol.mjs"
import { summarize } from "../work/metrics.mjs"
import { sameInputs } from "../work/development.mjs"
import { orders, proposal } from "./format.mjs"

const methods = ["briefcase"]
const writers = ["qwen", "granite"]
const read = (f) => readFileSync(f, "utf8").trimEnd().split("\n").map(JSON.parse)
const current = (r) => r.calls.find((c) => c.phase === "compose").input
export function select(candidates) {
  const total = (r) => r.content.reduce((n, r) => n + r, 0)
  const control = [candidates.selected, candidates.repeat]
  const eligible = ["dialogue", "roles"].filter((name) => {
    const row = candidates[name]
    return control.every(
      (base) =>
        row.premature.every((k) => base.premature.includes(k)) &&
        row.content.every((v, i) => v >= base.content[i]) &&
        total(row) > total(base) &&
        row.complete >= base.complete &&
        row.misses < base.misses,
    )
  })
  eligible.sort((x, y) => {
    const a = candidates[x],
      b = candidates[y]
    return a.misses - b.misses || total(b) - total(a) || a.input - b.input
  })
  return eligible[0] ?? null
}

const tasks = load("dev")
function check(rows, writer, order) {
  const reference = order === "selected"
  const data = verify(tasks, rows, methods, undefined, reference ? undefined : order)
  assert.equal(rows[0].calls[0].model, writer + "-local")
  for (const [i, row] of data.briefcase.entries()) {
    const { accepted, after } = proposal(tasks[i], reference ? "repeat" : order)
    assert.deepEqual(
      row.checkpoints.map((c) => c.summaryDigest),
      accepted.map(digest),
    )
    if (!reference) assert.equal(row.exposedDigest, digest(after))
  }
  return data
}

export function compare(folder) {
  const desk = {},
    candidates = {},
    reports = {}
  let revision
  for (const order of ["selected", ...orders]) {
    const perWriter = writers.map((w) => {
      const file =
        order === "selected"
          ? new URL("../work/results/dev/w1-" + w + ".jsonl", import.meta.url)
          : join(folder, w + "-" + order + ".jsonl")
      const rows = read(file)
      if (order !== "selected") {
        revision ??= rows[0].revision
        assert.equal(revision, rows[0].revision)
      }
      return check(rows, w, order)
    })
    matchModels(...perWriter, methods)
    const groups = perWriter.map((x) => x.briefcase)
    const rows = groups.flat()
    desk[order] = rows
    rows.forEach((r, i) => sameInputs(desk.selected[i], r))
    const summary = summarize(rows)
    candidates[order] = {
      content: groups.map((g) => summarize(g).substantive),
      misses: summary.repairs,
      complete: summary.complete,
      input: summary.initialDraftPrompt,
      premature: rows.flatMap((r, i) => (r.expected === "hold" && r.directory === "release" ? [i] : [])),
    }
    reports[order] = { ...summary, byWriter: groups.map(summarize) }
  }
  const paired = desk.selected.map((r, i) => {
    const a = desk.dialogue[i],
      b = desk.roles[i],
      repeat = desk.repeat[i]
    return {
      id: r.id,
      writer: r.calls[0].model,
      unchangedBody: r.bodyDigest === repeat.bodyDigest,
      unchangedQueue: r.directory === repeat.directory,
      repeatTokenDelta: current(repeat) - current(r),
      orderTokenDelta: current(a) - current(b),
      dialogueContentGain: a.score.substantive - b.score.substantive,
      dialogueMissesSaved: b.score.repairs - a.score.repairs,
    }
  })
  return { selected: select(candidates), revision, candidates, reports, paired }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, folder, revision, writer, order] = process.argv.slice(2)
  if (cmd === "collect") {
    assert.ok(orders.includes(order) && writers.includes(writer))
    const rows = collect(tasks, folder, revision, writer + "-local", methods, undefined, order)
    check(rows, writer, order)
    rows.forEach((r) => console.log(JSON.stringify(r)))
  } else {
    assert.equal(cmd, "report")
    console.log(JSON.stringify(compare(folder), null, 2))
  }
}
