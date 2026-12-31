// A model can reproduce an absolute staging path as part of a fake tool call.
// Only redact a known temporary prefix in the saved text. Preserve all failed
// checks and never repair the draft, reroll it or remove the whole example.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { inspect } from "./inspection.mjs"
import { load } from "./protocol.mjs"
import { grade } from "./results.mjs"

const mac = /(?:\/private)?\/var\/folders\/[\w-]+\/[\w-]+\/T\/[\w.-]+\/(?=[\w-]+\.txt\b)/gu
const path = /\/(?:Users|Volumes|private|var|home)\//i
export function protect(row, task) {
  assert.equal(row.id, task.id)
  assert.equal(row.bodyDigest, digest(row.answer))
  const answer = row.answer.replace(mac, "[workspace]/")
  let out = row
  if (answer !== row.answer) {
    assert.equal(row.unmaskedDigest, undefined)
    assert.deepEqual(row.score, grade(task, row.answer, row.decision))
    assert.deepEqual(row.score, grade(task, answer, row.decision))
    assert.deepEqual(row.inspection, inspect(task, row.answer))
    const inspection = inspect(task, answer)
    assert.deepEqual({ ...inspection, unmatched: row.inspection.unmatched }, row.inspection)
    out = { ...row, answer, inspection, unmaskedDigest: row.bodyDigest, bodyDigest: digest(answer) }
  }
  assert.ok(!path.test(JSON.stringify(out)), "Unrecognized machine path in public output")
  return out
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [split, file] = process.argv.slice(2)
  const tasks = load(split)
  const rows = readFileSync(file, "utf8").trimEnd().split("\n").map(JSON.parse)
  const clean = rows.map((r) =>
    protect(
      r,
      tasks.find((t) => t.id === r.id),
    ),
  )
  for (const row of clean) console.log(JSON.stringify(row))
}
