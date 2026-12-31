import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { confirmed, receipts } from "../plain/score.mjs"
import { matchModels, verify } from "../work/results.mjs"
import { load } from "../work/protocol.mjs"
import { replay } from "../work/replay.mjs"
import { sameInputs } from "../work/development.mjs"

const read = (path) => readFileSync(path, "utf8").trimEnd().split("\n").map(JSON.parse)
const count = (rows, f) => rows.reduce((sum, r, i) => sum + Number(f(r, i)), 0)
const early = (r) => r.expected === "hold" && r.directory === "release"
function totals(rows) {
  return {
    n: rows.length,
    wording: count(rows, (r) => r.score.wording),
    literal: count(rows, (r) => r.trace[1].used),
    lineEdits: count(rows, (r) => r.score.lineEdits),
    protected: count(rows, (r) => r.score.protected),
    facts: count(rows, (r) => r.score.facts),
    complete: count(rows, (r) => r.score.complete),
    blocked: count(rows, (r) => r.blocked),
    early: count(rows, early),
    firstInput: count(rows, (r) => r.calls.find((c) => c.phase === "compose").input),
  }
}
export function decide(data) {
  const delta = (field) => count(data, (d) => d.cited[field] - d.ordinary[field])
  return (
    data.every(
      (r) =>
        !r.newEarly.length &&
        !r.inputChanges.length &&
        !r.selectionChanges.length &&
        r.cited.wording >= r.ordinary.wording,
    ) &&
    delta("wording") > 0 &&
    delta("literal") > 0 &&
    delta("lineEdits") <= 0 &&
    delta("blocked") <= 0 &&
    ["protected", "facts", "complete"].every((k) => delta(k) >= 0)
  )
}
export function report(dir, previous) {
  const byWriter = Object.fromEntries(
    ["qwen", "granite"].map((w) => {
      const loadMode = (m) => confirmed("edits", read(join(dir, w + "-" + m + ".jsonl")), w + "-local", m)
      const ordinary = loadMode("ordinary"),
        cited = loadMode("cited")
      const old = verify(load("edits"), read(join(previous, w + ".jsonl"))).briefcase
      const a = ordinary.briefcase,
        b = cited.briefcase
      for (const [i, r] of a.entries()) {
        assert.equal(r.revision, b[i].revision)
        sameInputs(r, b[i])
        sameInputs(old[i], r)
      }
      const diff = (fn) => a.flatMap((r, i) => (fn(r, b[i], old[i]) ? [r.id] : []))
      return [
        w,
        {
          ordinary,
          cited,
          metrics: {
            prior: totals(old),
            ordinary: totals(a),
            cited: totals(b),
            changedRepeatedBody: diff((x, _, z) => x.answer !== z.answer),
            changedRepeatedSummary: diff((x, _, z) =>
              x.checkpoints.some((c, i) => z.checkpoints[i].summaryDigest !== c.summaryDigest),
            ),
            changedBody: diff((x, y) => x.answer !== y.answer),
            changedLastSummary: diff((x, y) => x.exposedDigest !== y.exposedDigest),
            selectionChanges: diff(
              (x, y) => JSON.stringify(x.stateDigests) !== JSON.stringify(y.stateDigests),
            ),
            inputChanges: diff((x, y) => x.firstRequest !== y.firstRequest),
            newEarly: diff((x, y) => early(y) && !early(x)),
            gained: diff((x, y) => !x.score.wording && y.score.wording),
            lost: diff((x, y) => x.score.wording && !y.score.wording),
          },
        },
      ]
    }),
  )
  for (const mode of ["ordinary", "cited"])
    matchModels(byWriter.qwen[mode], byWriter.granite[mode], ["briefcase"])
  const qwen = byWriter.qwen.metrics,
    granite = byWriter.granite.metrics
  return {
    revision: byWriter.qwen.ordinary.briefcase[0].revision,
    qwen,
    granite,
    advance: decide([qwen, granite]),
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [cmd, dir, ...args] = process.argv.slice(2)
  if (cmd === "collect") {
    const { compact } = await import("opencode-briefcase/core")
    for (const task of load("edits")) {
      const row = JSON.parse(readFileSync(join(dir, task.id + "-briefcase.json"), "utf8"))
      const summaries = replay(task, compact, { presentation: row.presentation })
      assert.deepEqual(
        row.checkpoints.map((c) => c.summary),
        summaries,
      )
      if (args[2] === "cited") {
        const last = summaries.at(-1)
        const citation = last.split("\n").find((line) => line.startsWith("- line five · review.txt:"))
        assert.ok(citation?.endsWith(JSON.stringify(task.edition.line)), task.id)
      }
    }
    receipts("edits", dir, ...args)
  } else {
    assert.equal(cmd, "report")
    console.log(JSON.stringify(report(dir, args[0]), null, 2))
  }
}
