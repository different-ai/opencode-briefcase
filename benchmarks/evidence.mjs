// Compare individual finished assignments under the common six conditions.
// No averaging between different tasks, model sizes, versions or outcome scales.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { verify, matchModels } from "./work/results.mjs"
import { load, arms } from "./work/protocol.mjs"
import { verify as verifyFiles } from "./patch/score.mjs"
import { verify as verifyLetters } from "./letters/score.mjs"
import { compareBuild } from "./replay.mjs"
import { checkRun } from "./pressure/score.mjs"
import { check as notices } from "./bulletins/score.mjs"

export const published = ["work", "edit", "patch", "letters", "gallery"]
export const large = ["work"]

const studies = {
  tracing: ["tracing/results", "tracing", "-current", 8, "0addf5b6e0f7a698f7740078ed9cee16604c7fb5"],
  months: ["months/results", "months", "-current", 12, "282e16579a304544c43b7ca06da49b3160fc1f75"],
  bulletins: ["bulletins/results", "bulletins", "", 10, "4f0bbda9958559f78f250e599a014164bf0c7727"],
  work: ["work/results/test", "test", "", 24, "7d4ec641cae46b4b352a6910ecc389aeed5cac38"],
  edit: ["edit/results", "edits", "", 12, "5c136c8d8db18c23b1b28babf51a829009926a27"],
  inbox: ["inbox/results", "inbox", "-current", 8, "65374ed42384853aa1e7654fa8c3b106c16d285a"],
  visits: ["visits/results", "visits", "", 18, "096b5f21da628ba7e88069169e2eb0d5b8598f19"],
  lines: ["lines/results", "shifts", "-plain", 10, "116c8f0920ec1343990f5febf60c13ed53debdad"],
  pressure: ["pressure/results", "pressure", "", 8, "1b069774ad1ffc02ccb605478ccba0ae763ee116"],
  letters: ["letters/results", "letters", "", 12, "fd9a39bab83d96db2e534b5982e29ae8e1160641"],
  spot: ["prices/results", "spot", "-current", 12, "166076554eda47d434717563001aae83e75c74f8"],
  gallery: ["gallery/results", "gallery", "-current", 8, "b96a6053ee04b7b1911d6c5c0662fb1ed6db7996"],
  patch: ["patch/results", "patch", "-current", 8, "35c71a4ca4ce300ebcbfdb66e514eb7b186ebcff"],
}
const byArm = (fn) => Object.fromEntries(arms.map((k) => [k, fn(k)]))
const complete = (r) => r.score.complete ?? r.score.exact
const count = (rows, fn) => rows.reduce((n, r, i) => n + Number(fn(r, i)), 0)
const tally = (list, k) => count(list, (r) => r[k])

export function panel(desk) {
  const reference = desk.briefcase
  assert.ok(reference.length)
  return byArm((k) => {
    const rows = desk[k]
    const files = Object.hasOwn(rows[0], "initial")
    assert.equal(rows.length, reference.length)
    const lost = { clean: 0, full: 0, both: 0 }
    const cases = { wins: [], losses: [], both: [], neither: [], lostClean: [], lostFull: [] }
    const pairs = { wins: 0, losses: 0, both: 0, neither: 0 }
    for (const [i, r] of rows.entries()) {
      for (const a of arms) {
        const other = desk[a][i]
        assert.equal(other.id, r.id)
        assert.equal(other.calls[0].model, r.calls[0].model)
        assert.equal(typeof complete(other), "boolean")
      }
      const pass = complete(r)
      const label = complete(reference[i]) ? (pass ? "both" : "wins") : pass ? "losses" : "neither"
      const name = r.calls[0].model + "/" + r.id
      pairs[label]++
      cases[label].push(name)
      if (!pass) {
        const c = complete(desk.clean[i]),
          f = complete(desk.full[i])
        if (c) cases.lostClean.push(name)
        if (f) cases.lostFull.push(name)
        lost.clean += Number(c)
        lost.full += Number(f)
        lost.both += Number(c && f)
      }
    }
    const calls = rows.flatMap((r) => r.calls)
    const intake = rows.flatMap((r) => (r.pressure ? [r.pressure.measured] : []))
    const n = rows.length
    const timings = rows.map((r) => r.compactMs + r.workMs).sort((a, b) => a - b)
    const mustHold = count(rows, (r) => r.expected === "hold")
    return {
      n,
      complete: count(rows, complete),
      pairs,
      lost,
      cases,
      routing: files
        ? null
        : {
            mustHold,
            premature: count(rows, (r) => r.expected === "hold" && r.directory === "release"),
            mayRelease: n - mustHold,
            falseHold: count(rows, (r) => r.expected === "release" && r.directory === "hold"),
            invalid: count(rows, (r) => r.directory === "invalid"),
            releasedDespiteMiss: count(
              rows,
              (r) => r.expected === "release" && r.directory === "release" && !complete(r),
            ),
          },
      rejected: count(rows, (r) => (files ? !!r.rejected : r.blocked)),
      noChangeOrEmpty: count(rows, (r) => (files ? r.score.unchanged : !r.answer.trim())),
      calls: calls.length,
      summaryCalls: count(calls, (r) => r.phase === "compact"),
      firstPrompt: count(rows, (r) => r.calls.find((c) => c.phase === (files ? "patch" : "compose")).input),
      input: tally(calls, "input"),
      cached: tally(calls, "cached"),
      output: tally(calls, "output"),
      intake: {
        n: intake.length,
        input: tally(intake, "input"),
        cached: tally(intake, "cached"),
        output: tally(intake, "output"),
        ms: tally(intake, "ms"),
      },
      compactMs: tally(rows, "compactMs"),
      workMs: tally(rows, "workMs"),
      p50Ms: timings[Math.ceil(n * 0.5) - 1],
      p90Ms: timings[Math.ceil(n * 0.9) - 1],
    }
  })
}
// The park assignment starts from a draft generated once per writer. That
// shared opening is the same within a pair, and different between writers.
export function letterDesk(records, w) {
  const tasks = load("letters")
  const entries = verifyLetters(records)
  assert.equal(entries.length, tasks.length)
  assert.equal(entries[0].model, w + "-local")
  return byArm((k) =>
    entries.map((r, j) => {
      assert.equal(r.selected, studies.letters[4])
      return { ...r.outcomes[k], id: r.id, expected: tasks[j].action }
    }),
  )
}
export function audit(key, writers, compare) {
  return openStudy(key, writers, compare).report
}
export function openStudy(key, writers = ["qwen", "granite"], compare = false) {
  assert.ok(Object.hasOwn(studies, key), "Unknown experiment " + key)
  const [path, split, suffix, n, revision] = studies[key]
  assert.ok(writers.length === new Set(writers).size && writers.length > 0)
  const openings = []
  const drafts = []
  const runs = writers.map((w) => {
    assert.ok(["qwen", "granite", "nine"].includes(w))
    const file = new URL("./" + path + "/" + w + suffix + ".jsonl", import.meta.url)
    const records = readFileSync(file, "utf8").trimEnd().split("\n").map(JSON.parse)
    if (key === "letters") {
      const desk = letterDesk(records, w)
      openings.push(...records.map((r) => r.first.call))
      drafts.push(records.map((r) => r.first.text))
      return desk
    }
    for (const r of records) {
      assert.equal(r.revision, revision)
      assert.equal(r.calls[0].model, w + "-local")
      assert.equal(r.version, "opencode v" + (key === "work" ? "2.6.7" : "2.7.0"))
      if (key === "lines") assert.equal(r.lineHints, false)
    }
    if (key === "bulletins") return notices(records, w + "-local")
    if (key === "patch") return verifyFiles(records, w + "-local", "current")
    if (key === "pressure") return checkRun(records)
    return verify(load(split), records, key === "visits" ? [...arms, "lookup"] : arms)
  })
  for (const r of runs) assert.equal(r.briefcase.length, n)
  for (const r of runs.slice(1)) {
    if (key === "letters") {
      for (const [i, trial] of r.full.entries()) {
        const earlier = runs[0].full[i]
        for (const f of ["id", "toolSchema", "version", "expected"]) assert.equal(trial[f], earlier[f])
        assert.equal(trial.calls[0].build, earlier.calls[0].build)
        for (const [j, c] of trial.checkpoints.entries())
          assert.equal(c.toolDigest, earlier.checkpoints[j].toolDigest)
      }
    } else if (key !== "patch") matchModels(runs[0], r, key === "visits" ? [...arms, "lookup"] : arms)
    else
      for (const arm of arms)
        for (const [i, c] of r[arm].entries()) {
          const old = runs[0][arm][i]
          for (const f of ["initial", "schema", "inputDigest", "id"]) assert.equal(c[f], old[f])
          assert.equal(c.calls[0].build, old.calls[0].build)
          for (const [j, cp] of c.checkpoints.entries())
            for (const f of ["toolDigest", "tailDigest", "tailSize"])
              assert.equal(cp[f], old.checkpoints[j][f])
        }
  }
  const report = {
    key,
    revision,
    version: runs[0].full[0].version,
    n,
    writers,
    ...(compare
      ? {
          replay: compareBuild(
            split,
            runs.map((r, i) => ({ writer: writers[i], rows: r.briefcase, openings: drafts[i] })),
          ),
        }
      : {}),
    ...(openings.length
      ? {
          sharedOpenings: {
            n: openings.length,
            input: tally(openings, "input"),
            cached: tally(openings, "cached"),
            output: tally(openings, "output"),
            ms: tally(openings, "ms"),
          },
        }
      : {}),
    byWriter: Object.fromEntries(writers.map((w, i) => [w, panel(runs[i])])),
    measured: panel(byArm((k) => runs.flatMap((x) => x[k]))),
  }
  return { report, runs, split }
}
export function explain({ key, writers, version, revision, n, measured, replay }) {
  const desc = key === "patch" ? "exact file" : "complete handoff"
  const fmt = (xs) => xs.join(" | ")
  const columns = [
    ...arms,
    "BC vs stock W/L/both/neither",
    "BC lost clean/full/both",
    "BC early/required holds",
    "inputs BC/stock",
  ]
  const b = measured.briefcase,
    s = measured.opencode
  return [
    key +
      " — " +
      desc +
      " — " +
      n +
      " assignments × " +
      writers.join(" + ") +
      " — " +
      version +
      ", " +
      revision.slice(0, 7),
    ...(replay ? ["Built core reproduced " + replay.matched + "/" + replay.n + " checkpoint texts"] : []),
    fmt(columns),
    fmt([
      ...arms.map((a) => measured[a].complete + "/" + b.n),
      Object.values(s.pairs).join("/"),
      Object.values(b.lost).join("/"),
      b.routing ? b.routing.premature + "/" + b.routing.mustHold : "n/a",
      b.input + "/" + s.input,
    ]),
  ].join("\n")
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2)
  const keys = args.filter((s) => !s.startsWith("--"))
  const ids = keys.length ? keys : args.includes("--large") ? large : published
  assert.equal(new Set(ids).size, ids.length)
  for (const f of args.filter((s) => s.startsWith("--")))
    assert.ok(["--large", "--json", "--compare-build"].includes(f))
  const studiesRun = ids.map((k) =>
    audit(k, args.includes("--large") ? ["nine"] : undefined, args.includes("--compare-build")),
  )
  console.log(
    args.includes("--json") ? JSON.stringify(studiesRun, null, 2) : studiesRun.map(explain).join("\n\n"),
  )
}
