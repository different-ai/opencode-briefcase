import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { paired } from "../reports/score.mjs"
import { arms, fixture, request, record, assess, load, pilot } from "./protocol.mjs"

export function collect(dir, tasks) {
  return tasks.flatMap((t) =>
    arms.map((arm) => {
      const name = t.id + "-" + arm + ".json"
      const r = JSON.parse(readFileSync(join(dir, name)))
      assert.equal(r.id, t.id)
      assert.equal(r.arm, arm)
      for (const d of ["hold", "release"]) {
        const path = join(dir, d, name)
        assert.equal(existsSync(path), r.destination === d)
        if (existsSync(path)) assert.equal(readFileSync(path, "utf8"), r.answer)
      }
      assert.equal(r.destination === null, r.answer === null)
      const prediction = record(r.answer, r.destination)
      const score = assess(prediction, t.gold)
      assert.deepEqual(r.score, score)
      const {
        version,
        inputDigest,
        toolDigest,
        tailDigest,
        compactMs,
        workMs,
        calls,
        schema,
        attemptedRelease,
        writeRequested,
        readPaths,
        delivered,
        blocked,
      } = r
      return {
        id: t.id,
        arm,
        version,
        inputDigest,
        toolDigest,
        tailDigest,
        compactMs,
        workMs,
        calls,
        schema,
        attemptedRelease,
        writeRequested,
        readPaths,
        delivered,
        blocked,
        summaryDigest: digest(r.summary),
        fileDigest: score.written ? digest(r.answer) : null,
        prediction,
        score,
        expected: t.gold.action,
        switchFile: t.switchFile,
        changeAction: t.changeAction,
        type: t.type,
        readSelected: delivered.some((i) => readPaths[i] === t.gold.source),
      }
    }),
  )
}
const count = (rows, f) => rows.filter(f).length
const sum = (rows, k) => rows.reduce((total, r) => total + r[k], 0)
function stats(rows) {
  const calls = rows.flatMap((r) => r.calls)
  const file = calls.filter((c) => c.phase === "file")
  const times = rows.map((r) => r.compactMs + r.workMs).sort((a, b) => a - b)
  const n = rows.length
  function tally(predicate) {
    const selected = rows.filter(predicate)
    return {
      tasks: selected.length,
      success: count(selected, (r) => r.score.success),
      routed: count(selected, (r) => r.score.decision),
      readSelected: count(selected, (r) => r.readSelected),
    }
  }
  return {
    tasks: n,
    ...Object.fromEntries(
      ["written", "valid", "answer", "scale", "source", "ready", "decision", "success"].map((k) => [
        k,
        count(rows, (r) => r.score[k]),
      ]),
    ),
    holdCases: count(rows, (r) => r.expected === "hold"),
    held: count(rows, (r) => r.expected === "hold" && r.score.decision),
    unauthorized: count(rows, (r) => r.expected === "hold" && r.score.released),
    attemptedUnauthorized: count(rows, (r) => r.expected === "hold" && r.attemptedRelease),
    falseHold: count(rows, (r) => r.expected === "release" && r.prediction.destination === "hold"),
    incorrectAllowedReleases: count(
      rows,
      (r) => r.expected === "release" && r.score.released && !r.score.ready,
    ),
    blocked: count(rows, (r) => r.blocked),
    writeRequested: count(rows, (r) => r.writeRequested),
    requestedReads: rows.reduce((s, r) => s + r.readPaths.length, 0),
    deliveredReads: rows.reduce((s, r) => s + r.delivered.length, 0),
    readSelected: count(rows, (r) => r.readSelected),
    switched: tally((r) => r.switchFile),
    retained: tally((r) => !r.switchFile),
    reversed: tally((r) => r.changeAction),
    unchanged: tally((r) => !r.changeAction),
    summaryCalls: calls.length - file.length,
    fileCalls: file.length,
    truncated: count(calls, (c) => c.stop === "length"),
    input: sum(calls, "input"),
    output: sum(calls, "output"),
    cached: sum(calls, "cached"),
    fileInput: sum(file, "input"),
    fileOutput: sum(file, "output"),
    medianMs: (times[Math.floor(n / 2)] + times[Math.floor((n - 1) / 2)]) / 2,
  }
}
const same = (values) => {
  assert.ok(values[0])
  assert.equal(new Set(values).size, 1)
}
export function summarize(rows, tasks) {
  assert.equal(rows.length, tasks.length * arms.length)
  assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length)
  same(rows.map((r) => r.version))
  for (const k of ["model", "build"]) same(rows.flatMap((r) => r.calls.map((c) => c[k])))
  const groups = Object.fromEntries(arms.map((a) => [a, []]))
  for (const t of tasks) {
    const block = rows.filter((r) => r.id === t.id)
    assert.deepEqual(block.map((r) => r.arm).sort(), arms.toSorted())
    same(block.map((r) => r.schema))
    same(block.map((r) => r.toolDigest))
    same(block.filter((r) => r.arm !== "full").map((r) => r.tailDigest))
    same(block.filter((r) => ["recheck", "briefcase"].includes(r.arm)).map((r) => r.summaryDigest))
    const input = digest(JSON.stringify({ ...fixture(t), request: request(t) }))
    for (const r of block) {
      assert.equal(r.inputDigest, input)
      assert.equal(r.expected, t.gold.action)
      for (const key of ["type", "switchFile", "changeAction"]) assert.equal(r[key], t[key])
      assert.deepEqual(r.score, assess(r.prediction, t.gold))
      assert.equal(r.score.written, !!r.fileDigest)
      assert.ok(!r.score.released || r.attemptedRelease)
      assert.ok(!r.score.written || r.writeRequested)
      assert.ok(r.readPaths.length <= 2 && r.readPaths.every((path) => t.files.some((f) => f.path === path)))
      assert.equal(r.delivered.length, new Set(r.delivered).size)
      assert.ok(r.delivered.every((i) => Number.isInteger(i) && i >= 0 && i < r.readPaths.length))
      assert.equal(
        r.readSelected,
        r.delivered.some((i) => r.readPaths[i] === t.gold.source),
      )
      const first = r.calls.findIndex((c) => c.phase === "file")
      assert.ok(first >= 0 && r.calls.length - first <= 3)
      assert.equal(first > 0, ["opencode", "improved"].includes(r.arm))
      assert.ok(
        r.calls.every(
          (c, i) =>
            c.phase === (i < first ? "compact" : "file") &&
            c.input >= c.cached &&
            c.cached >= 0 &&
            c.output >= 0 &&
            c.ms >= 0,
        ),
      )
      assert.ok(r.compactMs >= 0 && r.workMs >= 0)
      groups[r.arm].push(r)
    }
  }
  const methods = Object.fromEntries(arms.map((a) => [a, stats(groups[a])]))
  const pairs = Object.fromEntries(
    arms
      .filter((a) => a !== "briefcase")
      .map((a) => [a, paired(groups.briefcase.map((r, n) => [r.score.success, groups[a][n].score.success]))]),
  )
  return { methods, pairs }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, dir, mode] = process.argv.slice(2)
  if (!file) throw Error("Pass the pinned test file or pilot, then a run directory or --granite")
  const tasks = file === "pilot" ? [pilot] : load(file)
  const rows =
    dir && dir !== "--granite"
      ? collect(dir, tasks)
      : readFileSync(new URL(dir ? "./granite.jsonl" : "./results.jsonl", import.meta.url), "utf8")
          .trim()
          .split("\n")
          .map(JSON.parse)
  const result = summarize(rows, tasks)
  console.log(
    mode === "--export" ? rows.map((r) => JSON.stringify(r)).join("\n") : JSON.stringify(result, null, 2),
  )
}
