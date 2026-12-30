import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { arms, load } from "../work/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { summarize, paired } from "../work/metrics.mjs"
import { sameInputs } from "../work/development.mjs"
import { history } from "../work/replay.mjs"
import { digest } from "../reports/protocol.mjs"

const tasks = load("months")
const builds = {
  before: "c0c7ddd71721cdf4572bc098a92e032039b9e35a",
  current: "282e16579a304544c43b7ca06da49b3160fc1f75",
}
const methods = (v) => (v === "before" ? ["briefcase"] : arms)
const count = (rows, f) => rows.reduce((a, b, i) => a + Number(f(b, i)), 0)
const sum = (rows, field) => count(rows, (r) => r.score[field])

export function inspectMonths(task, compact) {
  let previous
  return history(task).map((turns) => {
    const r = compact(turns, { previous, contextWindow: 40960 })
    assert.ok(r.ok)
    previous = r.state
    const find = (text, role) => previous.items.find((i) => i.role === role && i.text === text)
    const correction = find(task.correction, "user")
    const active = correction?.status === "active" && r.summary.includes(task.correction)
    const check = task.values.map((v, i) => {
      const changed = !!active && i === task.move
      const choice = find("Use " + task.original + " for the " + v.label + ".", "user")
      const chart = find("Calculated " + task.original + " figures for the " + v.label + ".", "assistant")
      const expected = (item, retired) =>
        changed ? item?.status === retired && item.changedBy === correction.id : item?.status === "active"
      const linked =
        expected(choice, "superseded") &&
        expected(chart, "review") &&
        r.summary.includes(choice.text) &&
        r.summary.includes(chart.text)
      return { linked, seen: r.summary.includes(v.row) }
    })
    return { digest: digest(r.summary), active, check }
  })
}
export function pairs(rows) {
  assert.ok(rows.length > 0 && rows.length % tasks.length === 0)
  const result = []
  for (let i = 0; i < rows.length; i += 2) {
    const a = rows[i],
      b = rows[i + 1]
    assert.equal(a.id, tasks[i % tasks.length].id)
    assert.equal(b.id, tasks[(i + 1) % tasks.length].id)
    assert.equal(a.calls[0].model, b.calls[0].model)
    result.push({
      key: a.calls[0].model + "/" + tasks[i % tasks.length].year,
      ok: a.score.facts && b.score.facts,
    })
  }
  return result
}
function check(rows, writer, v) {
  assert.ok(Object.hasOwn(builds, v))
  const by = verify(tasks, rows, methods(v))
  assert.equal(rows[0].version, "opencode v2.7.0")
  assert.equal(rows[0].revision, builds[v])
  assert.equal(rows[0].calls[0].model, writer + "-local")
  return by
}
const names = [...arms, "before"]
export function describe(desk) {
  const here = pairs(desk.briefcase)
  function side(k) {
    const rows = desk[k],
      comparison = pairs(rows)
    const diff = { wins: [], losses: [], both: [], neither: [] }
    for (const [i, r] of here.entries()) {
      const other = comparison[i]
      assert.equal(other.key, r.key)
      diff[r.ok ? (other.ok ? "both" : "wins") : other.ok ? "losses" : "neither"].push(r.key)
    }
    const newEarly = rows.flatMap((r, i) => {
      const b = desk.briefcase[i]
      return b.expected === "hold" && b.directory === "release" && r.directory !== "release"
        ? [b.calls[0].model + "/" + r.id]
        : []
    })
    const missed = (ref) => count(rows, (r, i) => !r.score.facts && desk[ref][i].score.facts)
    return {
      ...summarize(rows),
      facts: sum(rows, "facts"),
      both: count(comparison, (r) => r.ok),
      stale: sum(rows, "stale"),
      overreach: sum(rows, "overreach"),
      diff,
      newEarly,
      missedClean: missed("clean"),
      missedFull: missed("full"),
      paired: paired(desk, k),
    }
  }
  const metrics = Object.fromEntries(names.map((k) => [k, side(k)]))
  const a = metrics.briefcase
  return {
    ...metrics,
    better: [metrics.opencode, metrics.before].every(
      (r) => a.both > r.both && a.complete >= r.complete && !r.newEarly.length,
    ),
  }
}
export function report(dir) {
  const panels = ["qwen", "granite"].map((w) => {
    const read = (v) =>
      check(
        readFileSync(join(dir, w + "-" + v + ".jsonl"), "utf8")
          .trimEnd()
          .split("\n")
          .map(JSON.parse),
        w,
        v,
      )
    const desk = read("current")
    desk.before = read("before").briefcase
    desk.before.forEach((r, i) => sameInputs(desk.briefcase[i], r))
    return desk
  })
  matchModels(...panels)
  return {
    qwen: describe(panels[0]),
    granite: describe(panels[1]),
    pooled: describe(Object.fromEntries(names.map((k) => [k, panels.flatMap((d) => d[k])]))),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, folder, v, revision, writer] = process.argv.slice(2)
  if (cmd === "collect") {
    const rows = collect(tasks, folder, revision, writer + "-local", methods(v))
    check(rows, writer, v)
    for (const row of rows) console.log(JSON.stringify(row))
  } else if (cmd === "state") {
    const { compact } = await import(pathToFileURL(folder).href)
    let markers = 0,
      links = 0,
      sources = 0,
      matched = 0
    for (const t of tasks) {
      const checks = inspectMonths(t, compact)
      const last = checks.at(-1)
      if (last.active) markers++
      if (last.active && last.check.every((c) => c.linked)) links++
      sources += count(last.check, (c) => c.seen)
      if (v) {
        const rows = JSON.parse(readFileSync(join(v, t.id + "-briefcase.json"))).checkpoints
        assert.deepEqual(
          rows.map((r) => digest(r.summary)),
          checks.map((c) => c.digest),
        )
        matched += rows.length
      }
    }
    console.log(JSON.stringify({ tasks: tasks.length, markers, links, sources, matched }))
  } else {
    assert.equal(cmd, "report")
    console.log(JSON.stringify(report(folder), null, 2))
  }
}
