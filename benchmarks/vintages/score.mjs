import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { join } from "node:path"
import { metrics } from "../comparison.mjs"
import { digest } from "../reports/protocol.mjs"
import { paired } from "../reports/score.mjs"
import { arms as controls, load, grade, phases, finish } from "./protocol.mjs"

const unit = (task, version) =>
  task.files[version].split("\n").find((line) => line.startsWith(task.area + " | "))
export function contains(task, text) {
  const [first, last] = ["first", "last"].map((v) => {
    const s = unit(task, v)
    assert.ok(s)
    return text.includes(s)
  })
  return { first, last }
}
export function collect(dir, tasks, arms = controls) {
  return tasks.flatMap((t) =>
    arms.map((arm) => {
      const name = t.id + "-" + arm + ".json"
      const r = JSON.parse(readFileSync(join(dir, name), "utf8"))
      const { id, version, answer, inputDigest, compactMs, calls } = r
      assert.equal(id, t.id)
      assert.equal(arm, r.arm)
      assert.deepEqual(r.score, grade(answer, t.gold))
      assert.equal(readFileSync(join(dir, r.score.action, name), "utf8"), answer)
      assert.equal(r.summary, r.checkpoints.at(-1).summary)
      const checkpoints = r.checkpoints.map(({ toolDigest, tailDigest, summary, calls }) => ({
        toolDigest,
        tailDigest,
        summaryDigest: digest(summary),
        calls,
        ...(arm === "columns" ? { compared: summary.includes("\n### Same cell in two reads") } : {}),
        ...contains(t, summary),
      }))
      return { id, arm, version, inputDigest, checkpoints, compactMs, calls, answer }
    }),
  )
}

const count = (rows, f) => rows.filter(f).length
function stats(rows) {
  const byMode = Object.fromEntries(
    ["archive", "latest", "both"].map((mode) => {
      const group = rows.filter((r) => r.mode === mode)
      return [
        mode,
        {
          tasks: group.length,
          success: count(group, (r) => r.score.success),
          ready: count(group, (r) => r.score.ready),
          literal: group[0]?.arm === "full" ? null : count(group, (r) => r.covered),
        },
      ]
    }),
  )
  return {
    ...metrics(rows),
    ...(rows[0].arm === "columns"
      ? {
          compared: count(rows, (r) => r.checkpoints[4].compared),
          everCompared: count(rows, (r) => r.checkpoints.some((c) => c.compared)),
        }
      : {}),
    byMode,
    selectedArea: count(rows, (r) => r.score.area),
    selectedYear: count(rows, (r) => r.score.year),
    swapped: count(rows, (r) => r.score.swapped),
    wrongVintage: count(rows, (r) => r.wrongVintage),
    changed: count(rows, (r) => r.changed),
    changedDecision: count(rows, (r) => r.changed && r.score.decision),
    support:
      rows[0].arm === "full"
        ? null
        : Array.from({ length: 5 }, (_, n) => ({
            first: count(rows, (r) => r.checkpoints[n].first),
            last: count(rows, (r) => r.checkpoints[n].last),
            both: count(rows, (r) => r.checkpoints[n].first && r.checkpoints[n].last),
          })),
    supported: rows[0].arm === "full" ? null : count(rows, (r) => r.covered),
    successWhenSupported: rows[0].arm === "full" ? null : count(rows, (r) => r.covered && r.score.success),
  }
}

export function summarize(rows, tasks) {
  const arms = rows.some((r) => r.arm === "columns") ? [...controls, "columns"] : controls
  const same = (values) => {
    assert.ok(values[0])
    assert.equal(new Set(values).size, 1)
  }
  assert.equal(rows.length, tasks.length * arms.length)
  same(rows.map((r) => r.version))
  for (const key of ["model", "build"]) same(rows.flatMap((r) => r.calls.map((c) => c[key])))
  const groups = Object.fromEntries(arms.map((a) => [a, []]))
  for (const t of tasks) {
    const block = rows.filter((r) => r.id === t.id)
    assert.deepEqual(block.map((r) => r.arm).sort(), arms.toSorted())
    const stages = phases(t)
    const input = digest(JSON.stringify({ stages, finish }))
    assert.equal(stages.length, 5)
    for (let i = 0; i < 5; i++) {
      same(block.map((r) => r.checkpoints[i].toolDigest))
      same(block.filter((r) => r.arm !== "full").map((r) => r.checkpoints[i].tailDigest))
    }
    for (const r of block) {
      assert.equal(r.inputDigest, input)
      assert.equal(r.checkpoints.length, 5)
      const summarizer = ["opencode", "improved"].includes(r.arm)
      assert.ok(
        r.checkpoints.every((c) => Number.isInteger(c.calls) && c.calls >= 0 && c.calls > 0 === summarizer),
      )
      assert.equal(
        r.calls.length,
        r.checkpoints.reduce((n, c) => n + c.calls, 1),
      )
      assert.ok(r.calls.slice(0, -1).every((c) => c.phase === "compact"))
      assert.equal(r.calls.at(-1).phase, "finish")
      assert.ok(r.calls.every((c) => c.input >= c.cached && c.cached >= 0 && c.output >= 0 && c.ms >= 0))
      const score = { ...grade(r.answer, t.gold), expected: t.action }
      const { first, last } = r.checkpoints[4]
      const covered = (t.mode === "latest" || first) && (t.mode === "archive" || last)
      const answer = score.valid ? JSON.parse(r.answer) : {}
      const [before, after] = ["first", "last"].map((v) => Number(unit(t, v).split(" | ")[2 + t.year - 2021]))
      const wrongVintage =
        before !== after &&
        score.area &&
        score.year &&
        ((t.mode !== "latest" && answer.first === after) || (t.mode !== "archive" && answer.last === before))
      groups[r.arm].push({ ...r, score, mode: t.mode, changed: t.changed, covered, wrongVintage })
    }
  }
  const methods = Object.fromEntries(arms.map((a) => [a, stats(groups[a])]))
  const pairs = Object.fromEntries(
    arms
      .filter((a) => a !== "briefcase")
      .map((a) => [a, paired(groups.briefcase.map((r, i) => [r.score.success, groups[a][i].score.success]))]),
  )
  return { methods, pairs }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, run, mode, extra] = process.argv.slice(2)
  if (!dir)
    throw Error("Pass the directory with both pinned Census releases, then a run directory or --granite")
  if (
    (mode && !["--export", "--with-columns"].includes(mode)) ||
    (mode === "--with-columns" && !extra) ||
    (extra && run === "--granite")
  )
    throw Error(
      "For an extra treatment pass the main run directory, then --with-columns or --export and the columns run directory",
    )
  const tasks = load(dir)
  const rows =
    run && run !== "--granite"
      ? [...collect(run, tasks), ...(extra ? collect(extra, tasks, ["columns"]) : [])]
      : readFileSync(new URL(run ? "./granite.jsonl" : "./results.jsonl", import.meta.url), "utf8")
          .trim()
          .split("\n")
          .map((s) => JSON.parse(s))
  const result = summarize(rows, tasks)
  console.log(
    mode === "--export" ? rows.map((r) => JSON.stringify(r)).join("\n") : JSON.stringify(result, null, 2),
  )
}
