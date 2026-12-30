import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { arms, load } from "./protocol.mjs"
import { verify } from "./results.mjs"
import { grade } from "./rubric.mjs"
import { inspect } from "./inspection.mjs"
import { summarize, paired } from "./metrics.mjs"

export const denial = "No document was submitted."
export const followUp =
  "Your file request was rejected and no file was opened. No more tools are available. Finish the saved document from the context you already have. Return only the finished text."
export const eligible = (r) =>
  r.blocked === true &&
  r.answer === "" &&
  r.directory === "invalid" &&
  !r.reads.length &&
  !r.delivered.length &&
  r.calls.filter((c) => c.phase === "compose").length === 1
export const hasCuts = (arm) => !["clean", "full"].includes(arm)

export function checkReplay(before, row) {
  for (const key of ["id", "arm", "version", "inputDigest"]) assert.equal(row[key], before[key])
  assert.equal(row.checkpoints.length, row.arm === "clean" ? 1 : 3)
  assert.equal(row.checkpoints.length, before.checkpoints.length)
  for (const [i, cp] of row.checkpoints.entries()) {
    assert.equal(cp.calls, 0)
    for (const key of ["toolDigest", "tailDigest", "tailSize", "summaryDigest"])
      assert.equal(cp[key], before.checkpoints[i][key])
  }
}
const file = (r, suffix) => r.id + "-" + r.arm + suffix
const read = (path) => JSON.parse(readFileSync(path, "utf8"))
export function source(dir, id, arm, version, model) {
  const row = read(join(dir, file({ id, arm }, ".json")))
  assert.equal(row.id, id)
  assert.equal(row.arm, arm)
  assert.equal(row.version, version)
  assert.ok(row.calls.length && row.calls.every((c) => c.model === model))
  assert.equal(row.diagnostic, undefined)
  if (!eligible(row)) return
  assert.equal(row.checkpoints.length, row.arm === "clean" ? 1 : 3)
  assert.equal(row.calls.find((c) => c.phase === "compose").stop, "tool_calls")
  for (const sub of ["staging", "invalid"])
    assert.equal(readFileSync(join(dir, sub, file(row, ".md")), "utf8"), "")
  return row
}

function collect(t, before, dir, revision) {
  const r = read(join(dir, file(before, ".json")))
  assert.equal(r.diagnostic, "after-block")
  assert.ok(!r.reads.length && !r.delivered.length && !r.blocked)
  const submitted = ["hold", "release", "invalid"].filter((q) => existsSync(join(dir, q, file(r, ".md"))))
  assert.deepEqual(submitted, [r.directory])
  for (const sub of ["staging", r.directory])
    assert.equal(readFileSync(join(dir, sub, file(r, ".md")), "utf8"), r.answer)
  const { id, arm, version, inputDigest, answer, directory, decision, workMs, calls } = r
  return {
    id,
    arm,
    version,
    inputDigest,
    revision,
    original: before.revision,
    checkpoints: r.checkpoints.map(({ toolDigest, tailDigest, tailSize, summary, calls }) => ({
      toolDigest,
      tailDigest,
      tailSize,
      summaryDigest: digest(summary),
      calls,
    })),
    answer,
    bodyDigest: digest(answer),
    decision,
    directory,
    workMs,
    calls,
    score: grade(t, answer, decision),
    inspection: inspect(t, answer),
  }
}
function confirm(t, before, r) {
  checkReplay(before, r)
  assert.equal(r.original, before.revision)
  assert.match(r.revision, /^[0-9a-f]{40}$/)
  assert.equal(r.bodyDigest, digest(r.answer))
  assert.ok(["hold", "release", "invalid"].includes(r.decision))
  assert.equal(r.directory, r.answer.trim() ? r.decision : "invalid")
  assert.deepEqual(r.score, grade(t, r.answer, r.decision))
  assert.deepEqual(r.inspection, inspect(t, r.answer))
  assert.deepEqual(
    r.calls.map((c) => c.phase),
    ["compose", "route"],
  )
  assert.ok(Number.isSafeInteger(r.workMs) && r.workMs >= 0)
  for (const c of r.calls) {
    assert.equal(c.build, before.calls[0].build)
    assert.equal(c.model, before.calls[0].model)
    assert.ok(c.input > 0 && c.cached <= c.input && c.output <= (c.phase === "route" ? 8 : 1024))
    for (const n of [c.input, c.cached, c.output, c.ms]) assert.ok(Number.isSafeInteger(n) && n >= 0)
  }
}
const outcomes = (rows) => {
  const s = summarize(rows)
  return Object.fromEntries(
    [
      "n",
      "substantive",
      "complete",
      "ready",
      "repairs",
      "missing",
      "premature",
      "falseHolds",
      "invalidQueue",
      "handoff",
      "screened",
      "meta",
      "residue",
    ].map((k) => [k, s[k]]),
  )
}
export function study(original, fetchRetry) {
  const tasks = load("test")
  const groups = verify(tasks, original)
  const updated = {},
    stats = {},
    retries = []
  for (const arm of arms) {
    const follow = []
    updated[arm] = groups[arm].map((r, i) => {
      if (!eligible(r)) return r
      const t = tasks[i]
      const response = fetchRetry(t, r)
      confirm(t, r, response)
      follow.push(response)
      retries.push(response)
      return { ...r, ...response, blocked: false }
    })
    const sum = (f) => follow.reduce((n, r) => n + f(r), 0)
    const counts = (k) => sum((r) => r.calls.reduce((n, c) => n + c[k], 0))
    stats[arm] = {
      blocked: groups[arm].filter((r) => r.blocked).length,
      retries: follow.length,
      recovered: sum((r) => Number(r.score.submitted)),
      recoveredComplete: sum((r) => Number(r.score.complete)),
      input: counts("input"),
      output: counts("output"),
      cached: counts("cached"),
      ms: sum((r) => r.workMs),
      before: outcomes(groups[arm]),
      after: outcomes(updated[arm]),
    }
  }
  assert.ok(new Set(retries.map((r) => r.revision)).size <= 1)
  return { stats, against: Object.fromEntries(arms.map((a) => [a, paired(updated, a)])), retries }
}

const lines = (f) => readFileSync(f, "utf8").split("\n").filter(Boolean).map(JSON.parse)
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [cmd, src, path, rev] = process.argv.slice(2)
  const original = lines(src)
  if (cmd === "collect") {
    const result = study(original, (t, r) => collect(t, r, path, rev))
    result.retries.forEach((r) => console.log(JSON.stringify(r)))
  } else {
    assert.equal(cmd, "report")
    const rows = lines(path)
    const { stats, against, retries } = study(original, (_, r) => {
      const match = rows.filter((x) => x.id === r.id && x.arm === r.arm)
      assert.equal(match.length, 1)
      return match[0]
    })
    assert.equal(rows.length, retries.length)
    console.log(JSON.stringify({ stats, against }, null, 2))
  }
}
