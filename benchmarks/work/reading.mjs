import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { readPlan } from "../matched/controls.mjs"
import { sameInputs } from "./development.mjs"
import { verify, collect } from "./results.mjs"
import { load } from "./protocol.mjs"
import { outcome } from "./attempts.mjs"

const only = ["briefcase"]
const builds = {
  test: "7d4ec641cae46b4b352a6910ecc389aeed5cac38",
  edits: "5c136c8d8db18c23b1b28babf51a829009926a27",
  inbox: "65374ed42384853aa1e7654fa8c3b106c16d285a",
}
const sum = (rows, f) => rows.reduce((n, r) => n + Number(f(r)), 0)
const read = (path) => readFileSync(path, "utf8")
const attempts = ["observe", "guide"]
export function validateAttempts(row, method) {
  assert.ok(attempts.includes(method))
  for (const key of ["ordinary", "system"]) assert.match(row.firstRequest[key], /^[a-f0-9]{64}$/)
  assert.equal(row.exposedDigest, digest(method === "guide" ? readPlan : ""))
  let remaining = 2
  let blocked = false
  for (const item of row.batches) {
    assert.ok(!blocked)
    assert.deepEqual(Object.keys(item).sort(), ["parsed", "remaining", "requested", "valid"])
    assert.ok(Object.values(item).every((n) => Number.isSafeInteger(n) && n >= 0))
    assert.equal(item.remaining, remaining)
    assert.ok(item.requested > 0 && item.requested >= item.parsed && item.parsed >= item.valid)
    blocked = outcome(item) !== "accepted"
    if (!blocked) remaining -= item.requested
  }
  assert.equal(blocked, row.blocked)
  assert.equal(2 - remaining, row.reads.length)
  assert.equal(row.batches.length + Number(!blocked), row.calls.filter((c) => c.phase === "compose").length)
}
function stats(rows, split) {
  const calls = rows.flatMap((r) => r.calls)
  const rejected = rows.filter((r) => r.blocked && r.batches).map((r) => r.batches.at(-1))
  return {
    n: rows.length,
    blocked: sum(rows, (r) => r.blocked),
    ...(rows.every((r) => r.batches)
      ? {
          count: sum(rejected, (b) => outcome(b) === "count"),
          validApartFromCount: sum(rejected, (b) => outcome(b) === "count" && b.valid === b.requested),
          format: sum(rejected, (b) => outcome(b) === "format"),
          argument: sum(rejected, (b) => outcome(b) === "argument"),
        }
      : {}),
    rejected: rows.filter((r) => r.blocked).map((r) => r.id),
    complete: sum(rows, (r) => r.score.complete),
    points: sum(rows, (r) => (split === "edits" ? r.score.facts : r.score.substantive)),
    repairs: sum(rows, (r) => (split === "edits" ? r.score.lineEdits : r.score.repairs)),
    premature: rows.filter((r) => r.expected === "hold" && r.directory === "release").map((r) => r.id),
    wrong: sum(rows, (r) => r.decision !== r.expected),
    withheld: sum(rows, (r) => r.expected === "release" && r.directory === "hold"),
    reads: sum(rows, (r) => r.delivered.length),
    calls: calls.length,
    input: sum(calls, (c) => c.input),
    output: sum(calls, (c) => c.output),
    cached: sum(calls, (c) => c.cached),
    ms: sum(rows, (r) => r.compactMs + r.workMs),
  }
}
export function qualifies(a, b) {
  return (
    a.blocked < b.blocked &&
    a.points > b.points &&
    a.repairs < b.repairs &&
    a.complete >= b.complete &&
    a.wrong <= b.wrong &&
    a.premature.every((k) => b.premature.includes(k))
  )
}
export function report(split, paths) {
  const tasks = load(split)
  assert.equal(paths.length, 3)
  const groups = paths.map((path, i) => {
    const method = attempts[i - 1]
    const rows = read(path)
      .trimEnd()
      .split("\n")
      .map(JSON.parse)
      .filter((r) => r.arm === "briefcase" && !r.presentation)
    verify(tasks, rows, only, undefined, method ? "reads-" + method : undefined)
    for (const r of rows) {
      assert.equal(r.revision, builds[split])
      if (method) validateAttempts(r, method)
    }
    return rows
  })
  const [base, again, guide] = groups
  for (const group of [again, guide])
    for (const [i, r] of group.entries()) {
      sameInputs(r, base[i])
      assert.deepEqual(r.checkpoints, base[i].checkpoints)
    }
  const a = stats(base, split),
    b = stats(again, split),
    c = stats(guide, split)
  const paired = (x, y) => ({
    sameBody: sum(x, (r, i) => r.answer === y[i].answer),
    sameBodyAndChoice: sum(x, (r, i) => r.answer === y[i].answer && r.decision === y[i].decision),
    sameBlocked: sum(x, (r, i) => r.blocked && y[i].blocked),
    newBlock: sum(x, (r, i) => !r.blocked && y[i].blocked),
    fewer: sum(x, (r, i) => cost(r) > cost(y[i])),
    more: sum(x, (r, i) => cost(r) < cost(y[i])),
  })
  function cost(r) {
    return split === "edits" ? r.score.lineEdits : r.score.repairs
  }
  return {
    split,
    model: base[0].calls[0].model,
    base: a,
    repeat: b,
    guide: c,
    variation: paired(base, again),
    againstOriginal: paired(base, guide),
    againstRepeat: paired(again, guide),
    requestMatches: {
      ordinary: sum(again, (r, i) => r.firstRequest.ordinary === guide[i].firstRequest.ordinary),
      system: sum(again, (r, i) => r.firstRequest.system === guide[i].firstRequest.system),
    },
    ...(split === "test" && base[0].calls[0].model === "nine-local"
      ? { advance: qualifies(c, a) && qualifies(c, b) }
      : {}),
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [cmd, split, ...paths] = process.argv.slice(2)
  assert.ok(Object.hasOwn(builds, split))
  if (cmd === "report") console.log(JSON.stringify(report(split, paths), null, 2))
  else {
    const [dir, model, method, revision] = paths
    assert.equal(cmd, "collect")
    assert.equal(revision, builds[split])
    const rows = collect(load(split), dir, revision, model, only, undefined, "reads-" + method)
    for (const row of rows) {
      const trial = JSON.parse(read(join(dir, row.id + "-briefcase.json")))
      row.batches = trial.batches
      row.firstRequest = trial.firstRequest
      validateAttempts(row, method)
      console.log(JSON.stringify(row))
    }
  }
}
