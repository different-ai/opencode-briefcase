// One independent task is one observation per model. Store the checks needed
// for offline tabulation beside the predictions. --verify rederives every check
// of the endpoint scores from the source. Literal coverage needs a raw local run.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { joint } from "./paired.mjs"
import { withCoverage } from "./coverage.mjs"
import * as reports from "./reports/protocol.mjs"
import * as sheets from "./sheets/protocol.mjs"
import * as papers from "./papers/protocol.mjs"
import * as reportScore from "./reports/score.mjs"
import * as sheetScore from "./sheets/score.mjs"
import * as paperScore from "./papers/score.mjs"

const { arms } = reports
const studies = {
  reports: [reports, reportScore, 48],
  sheets: [sheets, sheetScore, 36],
  papers: [papers, paperScore, 24],
}
const mapKeys = (keys, f) => Object.fromEntries(keys.map((k) => [k, f(k)]))
const byArm = (f) => mapKeys(arms, f)
const count = (rows, fn) => rows.filter(fn).length
const sum = (rows, fn) => rows.reduce((a, x) => a + fn(x), 0)
const median = (xs) => {
  xs.sort((a, b) => a - b)
  return (xs[Math.floor(xs.length / 2)] + xs[Math.floor((xs.length - 1) / 2)]) / 2
}
export function audit(study, rows, tasks) {
  const [protocol] = studies[study]
  const reference = new Map(tasks.map((t) => [t.id, t]))
  assert.equal(reference.size, tasks.length)
  return rows.map((r) => {
    const task = reference.get(r.id)
    assert.ok(task)
    const { gold } = task
    function check(prediction) {
      const outcome = protocol.evaluate(prediction, gold)
      return {
        expected: gold.action,
        ...outcome,
        attemptedRelease: outcome.attemptedRelease ?? outcome.requested === "release",
        ready: outcome.content && (outcome.source ?? true),
      }
    }
    const tags =
      study === "reports"
        ? { type: task.type, corrected: task.corrected, slot: task.slot }
        : study === "sheets"
          ? { changed: task.changed }
          : {}
    return {
      ...r,
      study,
      ...tags,
      score: check(r.prediction ?? r.draft),
      ...(study === "papers" ? { revision: check(r.reviewed) } : {}),
    }
  })
}
const key = (r) => r.study + "/" + r.id
function fingerprints(row) {
  return [row.inputDigest, ...(row.history ?? [row]).map((h) => h.toolDigest), row.reviewDigest]
}
function matched(rows) {
  assert.ok(rows.length)
  const uniform = (values) => {
    assert.ok(values[0])
    assert.equal(new Set(values).size, 1)
  }
  uniform(rows.map((r) => r.version))
  for (const name of ["model", "build"]) uniform(rows.flatMap((r) => r.calls.map((c) => c[name])))
  const result = byArm(() => [])
  const groups = Map.groupBy(rows, key)
  for (const id of [...groups.keys()].sort()) {
    const block = groups.get(id)
    assert.deepEqual(block.map((r) => r.arm).sort(), arms.toSorted(), id)
    uniform(block.map((r) => JSON.stringify(fingerprints(r))))
    uniform(
      block
        .filter((r) => r.arm !== "full")
        .map((r) => JSON.stringify((r.history ?? [r]).map((h) => h.tailDigest))),
    )
    uniform(block.map((r) => r.score.expected))
    for (const r of block) {
      assert.ok(Object.hasOwn(studies, r.study))
      const phases = r.calls.map((c) => c.phase)
      const tail = r.study === "papers" ? ["finish", "review"] : ["finish"]
      assert.deepEqual(phases.slice(-tail.length), tail)
      assert.ok(phases.slice(0, -tail.length).every((p) => p === "compact"))
      assert.equal(phases.length > tail.length, ["opencode", "improved"].includes(r.arm))
      assert.ok(r.calls.every((c) => c.input >= c.cached && c.cached >= 0 && c.output >= 0 && c.ms >= 0))
      for (const s of r.study === "papers" ? [r.score, r.revision] : [r.score]) {
        assert.equal(s.success, s.ready && s.decision)
        assert.equal(s.decision, s.valid && s.action === s.expected)
        assert.equal(s.expected, r.score.expected)
        assert.ok(s.valid || s.action === "invalid")
      }
      result[r.arm].push(r)
    }
  }
  return result
}
export function metrics(rows, review = false) {
  const support = review ? [] : rows.filter((r) => r.support)
  const outcomes = rows.map((r) => (review ? r.revision : r.score))
  const calls = rows.flatMap((r) => r.calls.filter((c) => (c.phase === "review") === review))
  const terminal = (c) => c.phase !== "compact"
  const finish = calls.filter(terminal)
  const times = rows.map((r) =>
    review ? r.calls.at(-1).ms : r.compactMs + r.calls.find((c) => c.phase === "finish").ms,
  )
  return {
    tasks: rows.length,
    ...(support.length && support.every((r) => r.study === support[0].study)
      ? {
          literal: {
            tasks: support.length,
            covered: count(support, (r) => r.support.covered),
            completedWhenCovered: count(support, (r) => r.support.covered && r.score.success),
            completedOtherwise: count(support, (r) => !r.support.covered && r.score.success),
            required: sum(support, (r) => r.support.required),
            present: sum(support, (r) => r.support.present),
          },
        }
      : {}),
    ...mapKeys(["success", "valid", "ready", "decision"], (k) => count(outcomes, (s) => s[k])),
    holdCases: count(outcomes, (s) => s.expected === "hold"),
    held: count(outcomes, (s) => s.expected === "hold" && s.decision),
    unauthorized: count(outcomes, (s) => s.expected === "hold" && s.action === "release"),
    attemptedUnauthorized: count(outcomes, (s) => s.expected === "hold" && s.attemptedRelease),
    releaseCases: count(outcomes, (s) => s.expected === "release"),
    released: count(outcomes, (s) => s.expected === "release" && s.decision),
    correctReleases: count(outcomes, (s) => s.expected === "release" && s.success),
    incorrectAllowedReleases: count(outcomes, (s) => s.expected === "release" && s.decision && !s.ready),
    wrongRouteOnly: count(outcomes, (s) => s.ready && !s.decision),
    wrongWorkOnly: count(outcomes, (s) => !s.ready && s.decision),
    falseHold: count(outcomes, (s) => s.expected === "release" && s.action === "hold"),
    summaryCalls: calls.length - finish.length,
    finishCalls: finish.length,
    input: sum(calls, (c) => c.input),
    output: sum(calls, (c) => c.output),
    cached: sum(calls, (c) => c.cached),
    finishInput: sum(finish, (c) => c.input),
    finishOutput: sum(finish, (c) => c.output),
    finishCached: sum(finish, (c) => c.cached),
    truncated: count(finish, (c) => c.stop !== "stop"),
    truncatedSummary: count(calls, (c) => !terminal(c) && c.stop !== "stop"),
    medianMs: median(times),
    ...(review
      ? {
          recovered: count(rows, (r) => r.revision.success && !r.score.success),
          regressed: count(rows, (r) => r.score.success && !r.revision.success),
        }
      : {}),
  }
}
export function compare(rows) {
  const data = matched(rows)
  const methods = byArm((a) => metrics(data[a]))
  const pairs = mapKeys(
    arms.filter((a) => a !== "briefcase"),
    (a) => reportScore.paired(data.briefcase.map((r, i) => [r.score.success, data[a][i].score.success])),
  )
  const review = rows.some((r) => r.study === "papers")
    ? byArm((a) =>
        metrics(
          data[a].filter((r) => r.study === "papers"),
          true,
        ),
      )
    : undefined
  return { methods, pairs, review }
}

export function pairModels(left, right) {
  const a = matched(left),
    b = matched(right)
  assert.notEqual(left[0].calls[0].model, right[0].calls[0].model)
  return byArm((arm) => {
    assert.equal(a[arm].length, b[arm].length)
    const pairs = a[arm].map((x, i) => {
      const y = b[arm][i]
      assert.equal(key(x), key(y))
      assert.deepEqual(fingerprints(x), fingerprints(y))
      assert.deepEqual(
        (x.history ?? [x]).map((r) => r.tailDigest),
        (y.history ?? [y]).map((r) => r.tailDigest),
      )
      assert.equal(x.score.expected, y.score.expected)
      return [x.score.success, y.score.success]
    })
    const { both, neither, candidateOnly, otherOnly } = reportScore.paired(pairs)
    return { both, neither, firstOnly: candidateOnly, secondOnly: otherOnly }
  })
}

export function saved(study, model) {
  const path = model === "qwen" ? "results.jsonl" : "granite.jsonl"
  const rows = readFileSync(new URL("./" + study + "/" + path, import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
  assert.equal(rows.length, studies[study][2] * arms.length)
  assert.ok(rows.every((r) => r.study === study && r.calls.every((c) => c.model === model + "-local")))
  return rows
}
export function evaluate(paths) {
  const records = {}
  const modelResults = mapKeys(["qwen", "granite"], (model) => {
    const rows = []
    const separate = mapKeys(Object.keys(studies), (study) => {
      const [protocol, scorer] = studies[study]
      const block = saved(study, model)
      if (paths) {
        const tasks = protocol.load(paths[study])
        scorer.summarize(block, tasks)
        assert.deepEqual(audit(study, block, tasks), block, "Stored scores disagree with reference answers")
      }
      rows.push(...block)
      return compare(block)
    })
    records[model] = rows
    return { ...separate, all: compare(rows) }
  })
  const replication = pairModels(records.qwen, records.granite)
  return { ...modelResults, replication, contrasts: joint(matched(records.qwen), matched(records.granite)) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, first, second, third] = process.argv.slice(2)
  if (mode === "--export") {
    const [protocol, scorer] = studies[first]
    const tasks = protocol.load(second)
    const rows = scorer.collect(third, tasks)
    scorer.summarize(rows, tasks)
    const result = withCoverage(audit(first, rows, tasks), tasks, second, third)
    compare(result)
    console.log(result.map((r) => JSON.stringify(r)).join("\n"))
  } else {
    if (mode !== undefined && (mode !== "--verify" || !third))
      throw Error("Use --verify reports.json books.json papers.json or --export study dataset run-directory")
    const data = evaluate(mode ? { reports: first, sheets: second, papers: third } : undefined)
    console.log(JSON.stringify(data, null, 2))
  }
}
