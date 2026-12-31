import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { bulletins, inspectLink } from "./assignments.mjs"
import { replay } from "../work/replay.mjs"
import { arms } from "../work/protocol.mjs"
import { sameInputs } from "../work/development.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { confirmed } from "../plain/score.mjs"
import { summarize } from "../work/metrics.mjs"
const tasks = bulletins(),
  controls = arms.filter((k) => k !== "briefcase")
const options = ["ordinary", "cited"]
const keys = [...arms, "cited"]
const revision = "4f0bbda9958559f78f250e599a014164bf0c7727"
const parse = (file) => JSON.parse(readFileSync(file, "utf8"))
const label = (r) => r.calls[0].model + "/" + r.id
const isClear = (r) => !tasks.find((t) => t.id === r.id).ambiguous
const early = (r) => r.expected === "hold" && r.directory === "release"
const correct = (r) => r.score.passed[0]
const sum = (rows, fn) => rows.reduce((n, r) => n + Number(fn(r)), 0)
const word = (r) => correct(r) && isClear(r)

function gather(dir, writer, compact) {
  const rows = collect(tasks, join(dir, "controls"), revision, writer, controls)
  for (const mode of options) {
    const path = join(dir, "pair", mode)
    const view = mode === "ordinary" ? undefined : "cited"
    const part = collect(tasks, path, revision, writer, ["briefcase"], view, "plain-" + mode)
    for (const [n, r] of part.entries()) {
      const raw = parse(join(path, r.id + "-briefcase.json"))
      r.firstRequest = raw.firstRequest
      r.stateDigests = raw.checkpoints.map((c) => c.selectionDigest)
      const summaries = replay(tasks[n], compact, { presentation: view })
      assert.ok(
        summaries.every((s, i) => raw.checkpoints[i].summary === s),
        r.id,
      )
      r.links = summaries.map((s) => inspectLink(tasks[n], s))
    }
    rows.push(...part)
  }
  check(rows, writer)
  return rows
}
export function check(rows, writer) {
  assert.equal(rows.length, tasks.length * keys.length)
  for (const r of rows) {
    assert.equal(r.version, "opencode v2.7.0")
    assert.equal(r.calls[0].model, writer)
    assert.equal(r.revision, revision)
  }
  const desk = verify(
    tasks,
    rows.filter((r) => controls.includes(r.arm)),
    controls,
  )
  for (const mode of options) {
    const part = rows.filter((r) => r.diagnostic === "plain-" + mode)
    const data = confirmed("bulletins", part, writer, mode).briefcase
    desk[mode === "ordinary" ? "briefcase" : mode] = data
    for (const [i, r] of data.entries()) {
      sameInputs(r, desk.opencode[i])
      assert.equal(r.links.length, 3)
      assert.ok(r.links.every((x) => ["none", "correct", "wrong"].includes(x)))
      if (mode === "ordinary") assert.deepEqual(r.links, ["none", "none", "none"])
      if (mode === "cited") {
        assert.equal(r.firstRequest, desk.briefcase[i].firstRequest)
        assert.deepEqual(r.stateDigests, desk.briefcase[i].stateDigests)
      }
    }
  }
  return desk
}
function paired(rows, other, f) {
  const out = { wins: [], losses: [], both: [], neither: [] }
  for (const [i, r] of rows.entries()) {
    assert.equal(label(r), label(other[i]))
    if (f === word && !isClear(r)) continue
    out[f(r) ? (f(other[i]) ? "both" : "wins") : f(other[i]) ? "losses" : "neither"].push(label(r))
  }
  return out
}
const complete = (r) => r.score.complete
export function decide({ briefcase: a, cited: b }) {
  return (
    b.exact > a.exact &&
    b.substantive > a.substantive &&
    b.complete >= a.complete &&
    !b.newEarly.length &&
    !b.wrongLinks &&
    !b.ambiguousLinks
  )
}
function summarizePanel(desk) {
  const out = {}
  for (const k of keys) {
    const rows = desk[k],
      clear = rows.filter(isClear)
    const seen = (r) => r.trace[0].seen.endsWith("1")
    const changed = (reference, f) => desk[reference].flatMap((r, i) => (f(rows[i], r) ? [label(r)] : []))
    out[k] = {
      ...summarize(rows),
      exact: sum(clear, correct),
      literal: sum(clear, (r) => r.trace[0].used),
      placeholders: sum(
        rows.filter((r) => !isClear(r)),
        correct,
      ),
      stale: sum(rows, (r) => r.score.submitted && !r.score.passed[4]),
      unsupported: sum(rows, (r) => r.score.submitted && !r.score.passed[5]),
      retained: ["full", "clean"].includes(k) ? null : sum(clear, seen),
      lostVisible: ["full", "clean"].includes(k) ? null : sum(clear, (r) => seen(r) && !correct(r)),
      wrongLinks: sum(rows, (r) => r.links?.filter((l) => l === "wrong").length ?? 0),
      ambiguousLinks: sum(rows, (r) => !isClear(r) && !!r.links?.some((l) => l !== "none")),
      linked: sum(clear, (r) => r.links?.at(-1) === "correct"),
      newEarly: changed("briefcase", (x, y) => early(x) && !early(y)),
      lostClean: changed("clean", (x, y) => complete(y) && !complete(x)),
      lostFull: changed("full", (x, y) => complete(y) && !complete(x)),
      wordingAgainstStock: paired(rows, desk.opencode, word),
      completeAgainstStock: paired(rows, desk.opencode, complete),
    }
  }
  return {
    ...out,
    paired: paired(desk.cited, desk.briefcase, word),
    completion: paired(desk.cited, desk.briefcase, complete),
    keep: decide(out),
  }
}
export function study(dir, names = ["qwen", "granite"]) {
  const desks = names.map((w) =>
    check(
      readFileSync(join(dir, w + ".jsonl"), "utf8")
        .trimEnd()
        .split("\n")
        .map(JSON.parse),
      w + "-local",
    ),
  )
  for (const a of desks.slice(1)) {
    matchModels(desks[0], a)
    matchModels({ briefcase: desks[0].cited }, { briefcase: a.cited }, ["briefcase"])
  }
  const pool = Object.fromEntries(keys.map((k) => [k, desks.flatMap((a) => a[k])]))
  return {
    revision,
    ...Object.fromEntries(names.map((w, i) => [w, summarizePanel(desks[i])])),
    pooled: summarizePanel(pool),
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [cmd, dir, model, rev] = process.argv.slice(2)
  if (cmd === "collect") {
    assert.equal(rev, revision)
    const { compact } = await import("opencode-briefcase/core")
    for (const row of gather(dir, model, compact)) console.log(JSON.stringify(row))
  } else {
    assert.equal(cmd, "report")
    console.log(JSON.stringify(study(dir, model ? [model] : undefined), null, 2))
  }
}
