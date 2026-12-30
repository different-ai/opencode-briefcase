// How dependent is the observed burden on fixing one prefix per line?
// This diagnostic neither changes the submissions nor feeds the primary table.
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import assert from "node:assert/strict"
import { load } from "../work/protocol.mjs"
import { verify } from "../work/results.mjs"
import { gradeCard } from "./rubric.mjs"
const tasks = load("edits")
export function removeLabels(body) {
  const lines = body.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n")
  if (lines.length !== 7 || !lines.every((line, i) => line.startsWith(i + 1 + ": "))) return body
  return lines.map((s) => s.slice(3)).join("\n")
}
export function diagnosis(row) {
  const task = tasks.find((t) => t.id === row.id)
  assert.deepEqual(gradeCard(task, row.answer, row.decision), row.score)
  const original = row.score
  const clean = removeLabels(row.answer)
  const changed = clean !== row.answer
  const after = gradeCard(task, clean, row.decision)
  const operations = Math.min(original.lineEdits, Number(changed) + after.lineEdits)
  return {
    writer: row.calls[0].model,
    id: row.id,
    arm: row.arm,
    original: original.lineEdits,
    rewrite: Math.min(original.lineEdits, 7),
    labelSet: Number(changed),
    residual: after.lineEdits,
    operations,
    lesser: Math.min(operations, 7),
    residualWords: after.wordEdits,
    correctFields: after.facts,
    protected: after.protected,
    changed: after.changes,
    exactAfter: Number(after.exact),
    completeAfter: Number(after.complete),
    extraLines: Number(original.lineEdits > 7),
    empty: Number(!row.answer.trim()),
  }
}
export function report(documents) {
  const results = {}
  const seen = new Set()
  for (const file of documents) {
    const data = readFileSync(file, "utf8").trimEnd().split("\n").map(JSON.parse)
    const more = data[0].presentation
    const desk = verify(tasks, data, more ? ["briefcase"] : undefined, more)
    for (const [arm, rows] of Object.entries(desk)) {
      const k = more ?? arm,
        identity = rows[0].calls[0].model + "/" + k
      assert.ok(!seen.has(identity))
      seen.add(identity)
      ;(results[k] ??= []).push(...rows.map(diagnosis))
    }
  }
  const totals = Object.fromEntries(
    Object.entries(results).map(([method, rows]) => [
      method,
      {
        n: rows.length,
        ...Object.fromEntries(
          Object.keys(rows[0])
            .slice(3)
            .map((k) => [k, rows.reduce((sum, r) => sum + r[k], 0)]),
        ),
      },
    ]),
  )
  return { totals, results }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.ok(process.argv.length > 2, "Pass the JSONL files to check")
  console.log(JSON.stringify(report(process.argv.slice(2)), null, 2))
}
