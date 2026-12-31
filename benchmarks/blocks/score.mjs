import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { confirmed, receipts } from "../plain/score.mjs"
import { matchModels } from "../work/results.mjs"
import { sameInputs } from "../work/development.mjs"
import { summarize } from "../work/metrics.mjs"
import { compareChoices } from "../gallery/score.mjs"
import { removeLabels } from "../edit/cleanup.mjs"

const count = (rows, f) => rows.reduce((n, r) => n + Number(f(r)), 0)
const modes = ["ordinary", "blocks"]
const value = (r) => r.score.complete
function stats(split, rows) {
  if (split !== "edits")
    return { ...summarize(rows), ...(split === "gallery" ? { both: compareChoices(rows).both } : {}) }
  return {
    n: rows.length,
    lineEdits: count(rows, (r) => r.score.lineEdits),
    wordEdits: count(rows, (r) => r.score.wordEdits),
    protected: count(rows, (r) => r.score.protected),
    facts: count(rows, (r) => r.score.facts),
    exactRows: count(rows, (r) => r.score.exactRows),
    labels: count(rows, (r) => removeLabels(r.answer) !== r.answer),
    complete: count(rows, value),
    blocked: count(rows, (r) => r.blocked),
    early: count(rows, (r) => r.expected === "hold" && r.directory === "release"),
    holds: count(rows, (r) => r.expected === "release" && r.directory === "hold"),
    firstInput: count(rows, (r) => r.calls.find((c) => c.phase === "compose").input),
  }
}
export function compare(split, first, second) {
  const a = first.briefcase,
    b = second.briefcase
  const inputs = [],
    selections = [],
    premature = [],
    changed = []
  for (const [i, r] of a.entries()) {
    const t = b[i]
    sameInputs(r, t)
    assert.equal(r.revision, t.revision)
    if (r.firstRequest !== t.firstRequest) inputs.push(r.id)
    if (JSON.stringify(r.stateDigests) !== JSON.stringify(t.stateDigests)) selections.push(r.id)
    if (t.expected === "hold" && t.directory === "release" && r.directory !== "release") premature.push(r.id)
    if (t.exposedDigest !== r.exposedDigest) changed.push(r.id)
  }
  return { ordinary: stats(split, a), blocks: stats(split, b), inputs, selections, premature, changed }
}
export function decide(split, data) {
  const total = (k, field) => count(data, (d) => d[k][field])
  const delta = (field) => total("blocks", field) - total("ordinary", field)
  const ok =
    data.every((t) => !t.inputs.length && !t.selections.length && !t.premature.length) &&
    delta("complete") >= 0 &&
    delta("blocked") <= 0
  if (split === "edits")
    return (
      ok &&
      delta("lineEdits") < 0 &&
      data.every((t) => t.blocks.lineEdits <= t.ordinary.lineEdits) &&
      delta("protected") >= 0 &&
      delta("facts") >= 0 &&
      delta("exactRows") >= 0 &&
      (delta("labels") < 0 || delta("wordEdits") < 0)
    )
  return (
    ok && delta("repairs") < 0 && delta("substantive") >= 0 && (split !== "gallery" || delta("both") >= 0)
  )
}
export function report(split, folder) {
  const byMode = modes.map((mode) =>
    ["qwen", "granite"].map((w) => {
      const name = join(folder, split + "-" + w + "-" + mode + ".jsonl")
      return confirmed(
        split,
        readFileSync(name, "utf8").trimEnd().split("\n").map(JSON.parse),
        w + "-local",
        mode,
      )
    }),
  )
  for (const [a, b] of byMode) matchModels(a, b, ["briefcase"])
  const data = [0, 1].map((i) => compare(split, byMode[0][i], byMode[1][i]))
  return {
    split,
    revision: byMode[0][0].briefcase[0].revision,
    qwen: data[0],
    granite: data[1],
    advance: decide(split, data),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, split, dir, ...args] = process.argv.slice(2)
  assert.ok(["edits", "gallery", "inbox"].includes(split))
  if (command === "collect") receipts(split, dir, ...args)
  else {
    assert.equal(command, "report")
    console.log(JSON.stringify(report(split, dir), null, 2))
  }
}
