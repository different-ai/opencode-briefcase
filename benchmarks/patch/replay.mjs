import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { assemble } from "../work/replay.mjs"
import { assignments } from "./tasks.mjs"

export function summaries(t, compact, presentation) {
  // An OpenCode text read numbers real lines. A single terminal newline
  // terminates a line and does not add an extra empty line to that read.
  // Never remove this byte when verifying the saved file.
  const stages = t.stages.map((stage) => ({
    ...stage,
    files: stage.files.map((f) => ({ ...f, text: f.text.replace(/\n$/, "") })),
  }))
  let previous
  return assemble(stages).map((turns) => {
    const result = compact(turns, { previous, contextWindow: 40960, presentation })
    assert.ok(result.ok)
    previous = result.state
    return result.summary
  })
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [file, dir, presentation] = process.argv.slice(2)
  const { compact } = await import(pathToFileURL(resolve(file)))
  let checked = 0
  for (const t of assignments()) {
    const record = JSON.parse(readFileSync(resolve(dir, t.id + "-briefcase.json"), "utf8"))
    const cuts = summaries(t, compact, presentation)
    assert.equal(record.checkpoints.length, cuts.length)
    for (const [i, summary] of cuts.entries()) {
      assert.ok(
        record.checkpoints[i].summary === summary,
        "Checkpoint mismatch for " + t.id + ", cut " + (i + 1),
      )
      checked++
    }
  }
  console.log(checked, "accepted file-edit summaries reproduced")
}
