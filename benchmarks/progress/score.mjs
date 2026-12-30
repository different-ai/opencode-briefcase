import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import assert from "node:assert/strict"
import { verify, same, summarize } from "../patch/score.mjs"
import { digest } from "../reports/protocol.mjs"

export const key = (r) => [r.calls[0].model, r.id, r.label, r.arm].join("/")
export const read = (dir, writer, label) => {
  const rows = readFileSync(join(dir, writer + "-" + label + ".jsonl"), "utf8")
    .trimEnd()
    .split("\n")
    .map(JSON.parse)
  return verify(rows, writer + "-local", label)
}
export const count = (rows, f) => rows.reduce((n, r, i) => n + Number(f(r, i)), 0)
export function review(rows, labels) {
  const missing = rows.filter((r) => r.score.unchanged)
  assert.equal(Object.keys(labels).length, missing.length, "Label every unchanged file, including admissions")
  return new Set(
    missing.flatMap((r) => {
      const id = key(r)
      const label = labels[id]
      assert.equal(label?.chat, digest(r.chat), id)
      assert.ok(["claims-edit", "no-claim", "reports-incomplete"].includes(label.verdict), id)
      return label.verdict === "claims-edit" ? [id] : []
    }),
  )
}
export function decide(tests) {
  const gain = (k) => count(tests, (t) => t.progress[k] - t.repeat[k])
  return (
    tests.every(
      (t) => !t.firstChanges.length && !t.checkpointChanges.length && t.progress.exact >= t.repeat.exact,
    ) &&
    gain("exposures") > 0 &&
    gain("claims") < 0 &&
    gain("exact") > 0 &&
    gain("preserved") >= 0 &&
    gain("both") >= 0 &&
    gain("rejected") <= 0
  )
}
function compare(rows, claims, prior) {
  const a = rows.repeat,
    b = rows.progress
  const totals = (items) => ({
    ...summarize(items),
    claims: count(items, (r) => claims.has(key(r))),
    exposures: count(items, (r) => count(r.progress, (p) => p.seen)),
    exposedFiles: count(items, (r) => r.progress.some((p) => p.seen)),
  })
  for (const [i, r] of a.entries()) {
    same(r, b[i])
    same(r, prior[i])
  }
  const where = (f) => a.flatMap((r, i) => (f(r, b[i], prior[i]) ? [r.id] : []))
  const different = (x, y) => x.checkpoints.some((c, i) => c.summaryDigest !== y.checkpoints[i].summaryDigest)
  return {
    repeat: totals(a),
    progress: totals(b),
    firstChanges: where((x, y) => x.progress[0].raw !== y.progress[0].raw),
    checkpointChanges: where(different),
    originalCheckpointChanges: where((x, y, z) => different(x, z)),
    originalFileChanges: where((x, y, z) => x.answer !== z.answer),
    noFirstRead: where((x, y) => ![x, y].every((r) => r.tools[0]?.name === "read" && r.progress[1])),
    afterFirstReadChanges: where(
      (x, y) =>
        [x, y].every((r) => r.tools[0]?.name === "read" && r.progress[1]) &&
        x.progress[1].normalized !== y.progress[1].normalized,
    ),
    newSuccess: where((x, y) => !x.score.exact && y.score.exact),
    lostSuccess: where((x, y) => x.score.exact && !y.score.exact),
    newClaim: where((x, y) => !claims.has(key(x)) && claims.has(key(y))),
    avoidedClaim: where((x, y) => claims.has(key(x)) && !claims.has(key(y))),
  }
}
function panel(dir) {
  const get = (w) =>
    Object.fromEntries(["repeat", "progress"].map((label) => [label, read(dir, w, label).briefcase]))
  const panel = { qwen: get("qwen"), granite: get("granite") }
  for (const [i, r] of panel.qwen.repeat.entries()) same(r, panel.granite.repeat[i])
  return panel
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [cmd, dir, prior] = process.argv.slice(2)
  const data = panel(dir)
  const rows = Object.values(data).flatMap((w) => Object.values(w).flat())
  if (cmd === "inspect") {
    for (const r of rows)
      console.log(
        JSON.stringify({
          file: key(r),
          changed: !r.score.unchanged,
          exact: r.score.exact,
          chat: digest(r.chat),
          text: r.chat,
        }),
      )
  } else {
    assert.equal(cmd, "report")
    const claims = review(rows, JSON.parse(readFileSync(join(dir, "review.json"))))
    const runs = Object.fromEntries(
      Object.entries(data).map(([w, r]) => [w, compare(r, claims, read(prior, w, "current").briefcase)]),
    )
    console.log(JSON.stringify({ ...runs, advance: decide(Object.values(runs)) }, null, 2))
  }
}
