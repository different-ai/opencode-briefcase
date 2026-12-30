import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { load } from "../work/protocol.mjs"
import { collect, matchModels, verify } from "../work/results.mjs"
import { summarize } from "../work/metrics.mjs"
import { sameInputs } from "../work/development.mjs"
import { profile } from "../work/usability.mjs"
import { compareChoices } from "../gallery/score.mjs"

const modes = ["ordinary", "transcript"]
const methods = ["briefcase"]
const view = (k) => (k === "ordinary" ? undefined : k)
const checkHash = (s) => assert.match(s, /^[0-9a-f]{64}$/)
const writers = ["qwen", "granite"]

export function confirmed(split, rows, model, mode) {
  assert.ok(
    ["dev", "test", "inbox", "gallery", "edits", "bulletins"].includes(split) &&
      [...modes, "blocks", "cited"].includes(mode),
  )
  const data = verify(load(split), rows, methods, view(mode), "plain-" + mode)
  assert.equal(rows[0].calls[0].model, model)
  assert.equal(rows[0].version, "opencode v" + (["dev", "test"].includes(split) ? "2.6.7" : "2.7.0"))
  for (const r of rows) {
    assert.equal(r.exposedDigest, r.checkpoints.at(-1).summaryDigest)
    checkHash(r.firstRequest)
    assert.equal(r.stateDigests.length, 3)
    r.stateDigests.forEach(checkHash)
  }
  return data
}

export function receipts(split, dir, revision, model, mode) {
  const rows = collect(load(split), dir, revision, model, methods, view(mode), "plain-" + mode)
  for (const r of rows) {
    const raw = JSON.parse(readFileSync(join(dir, r.id + "-briefcase.json"), "utf8"))
    r.firstRequest = raw.firstRequest
    r.stateDigests = raw.checkpoints.map((c) => c.selectionDigest)
  }
  confirmed(split, rows, model, mode)
  for (const r of rows) console.log(JSON.stringify(r))
}

function changed(a, b, f) {
  return a.flatMap((r, i) => (f(r) && !f(b[i]) ? [r.calls[0].model + "/" + r.id] : []))
}
function results(split, desks) {
  const [a, b] = modes.map((k) => desks.flatMap((d) => d[k].briefcase))
  for (const [i, r] of a.entries()) {
    sameInputs(r, b[i])
    assert.equal(r.revision, b[i].revision)
  }
  const unchanged = (field) =>
    a.flatMap((r, i) =>
      JSON.stringify(r[field]) !== JSON.stringify(b[i][field]) ? [r.calls[0].model + "/" + r.id] : [],
    )
  const summary = (rows) => ({ ...summarize(rows), ...profile(rows, b) })
  const premature = (r) => r.expected === "hold" && r.directory === "release"
  const blocked = (r) => r.blocked
  const complete = (r) => r.score.complete
  const ordinary = summary(a),
    transcript = summary(b)
  const choices =
    split === "gallery"
      ? Object.fromEntries(modes.map((k) => [k, desks.map((d) => compareChoices(d[k].briefcase))]))
      : undefined
  return {
    ordinary,
    transcript,
    choices,
    changedPayloads: unchanged("firstRequest"),
    changedSelections: unchanged("stateDigests"),
    early: changed(b, a, premature),
    newBlocked: changed(b, a, blocked),
    gained: changed(b, a, complete),
    lost: changed(a, b, complete),
  }
}

export function advance({ pooled, byWriter }) {
  const { ordinary: a, transcript: b } = pooled
  return (
    b.strict.credit > a.strict.credit &&
    byWriter.every(({ ordinary: a, transcript: b }) => b.strict.credit >= a.strict.credit) &&
    b.strict.retained > a.strict.retained &&
    b.complete >= a.complete &&
    b.blocked <= a.blocked &&
    !pooled.early.length
  )
}
export function confirm(inbox, gallery) {
  assert.equal(inbox.split, "inbox")
  assert.equal(gallery.split, "gallery")
  const both = [inbox.pooled, gallery.pooled]
  const count = (k, field) => both.reduce((n, d) => n + d[k][field], 0)
  const subjects = (k) => gallery.pooled.choices[k].reduce((n, x) => n + x.both, 0)
  return (
    both.every(
      (d) => d.transcript.strict.credit > d.ordinary.strict.credit && !d.early.length && !d.newBlocked.length,
    ) &&
    count("transcript", "original") >= count("ordinary", "original") &&
    count("transcript", "complete") >= count("ordinary", "complete") &&
    subjects("transcript") >= subjects("ordinary")
  )
}

export function report(split, folder) {
  const desks = writers.map((w) =>
    Object.fromEntries(
      modes.map((k) => {
        const file = join(folder, split + "-" + w + "-" + k + ".jsonl")
        return [
          k,
          confirmed(split, readFileSync(file, "utf8").trimEnd().split("\n").map(JSON.parse), w + "-local", k),
        ]
      }),
    ),
  )
  for (const k of modes) matchModels(desks[0][k], desks[1][k], methods)
  const result = {
    split,
    revision: desks[0].ordinary.briefcase[0].revision,
    pooled: results(split, desks),
    byWriter: desks.map((d) => results(split, [d])),
  }
  if (split === "dev") result.selected = advance(result)
  return result
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [action, split, dir, ...args] = process.argv.slice(2)
  if (action === "collect") receipts(split, dir, ...args)
  else if (action === "report") console.log(JSON.stringify(report(split, dir), null, 2))
  else if (action === "confirm") console.log(confirm(report("inbox", split), report("gallery", split)))
  else throw Error("Use collect, report or confirm")
}
