import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { entry, shifts } from "./assignments.mjs"
import { arms } from "../work/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { sameInputs } from "../work/development.mjs"
import { summarize, paired } from "../work/metrics.mjs"
const tasks = shifts()
const writers = ["qwen", "granite"]
const methods = (name) => (name === "hint" ? ["briefcase"] : arms)
const keys = [...arms, "hint"]

function checked(rows, writer, name) {
  assert.ok(["plain", "hint"].includes(name) && writers.includes(writer))
  assert.equal(rows[0].calls[0].model, writer + "-local")
  assert.equal(rows[0].version, "opencode v2.7.0")
  assert.ok(rows.every((row) => row.lineHints === (name === "hint")))
  return verify(tasks, rows, methods(name))
}
function record(desk, indices) {
  const n = indices.length
  const subset = Object.fromEntries(keys.map((k) => [k, indices.map((i) => desk[k][i])]))
  return Object.fromEntries(
    keys.map((k) => {
      const rs = subset[k]
      const count = (f) => rs.filter(f).length
      const result = { wins: 0, losses: 0, both: 0, neither: 0 }
      for (const [i, row] of rs.entries()) {
        const a = subset.hint[i].score.accurate,
          b = row.score.accurate
        result[a ? (b ? "both" : "wins") : b ? "losses" : "neither"]++
      }
      return [
        k,
        {
          n,
          accurate: count((r) => r.score.accurate),
          sourced: count((r) => r.score.passed.slice(0, 5).every(Boolean)),
          quantity: count((r) => r.score.passed[0]),
          invented: count((r) => r.score.invented),
          visible: count((r) => r.trace[0]?.seen.endsWith("1")),
          hints: count((r) => r.evidence.hint !== null),
          oneRow: count((r) => r.evidence.ranges.some((x) => x.limit === 1)),
          followed: count(
            (r) =>
              r.evidence.hint !== null &&
              r.evidence.ranges.some((x) => x.limit === 1 && x.offset === r.evidence.hint),
          ),
          delivered: count((r) => !!r.evidence.row.length),
          afterRead: count((r) => r.score.accurate && !!r.evidence.row.length),
          versusHint: result,
        },
      ]
    }),
  )
}
function report(desk) {
  const cases = desk.full.map((r) => tasks.find((t) => t.id === r.id))
  const select = (f) =>
    record(
      desk,
      cases.flatMap((t, i) => (f(t) ? [i] : [])),
    )
  return {
    total: Object.fromEntries(
      keys.map((k) => [
        k,
        {
          ...summarize(desk[k]),
          finalIndexBytes: desk[k].map((r) => r.indexBytes),
          versusBriefcase: paired(desk, k),
          versusHint: paired(
            { ...desk, briefcase: desk.hint, baseline: desk.briefcase },
            k === "briefcase" ? "baseline" : k,
          ),
        },
      ]),
    ),
    all: select(() => true),
    stable: select((t) => entry(t) && !t.changed),
    moved: select((t) => t.changed),
    missing: select((t) => !entry(t)),
    submissions: cases.map((t, i) => ({
      id: t.id,
      writer: desk.full[i].calls[0].model,
      expected: entry(t)?.value ?? "unavailable",
      moved: t.changed,
      results: Object.fromEntries(
        keys.map((k) => {
          const r = desk[k][i]
          return [
            k,
            {
              accurate: r.score.accurate,
              complete: r.score.complete,
              repairs: r.score.repairs,
              hint: r.evidence.hint,
              seen: r.trace[0]?.seen ?? "",
              ranges: r.evidence.ranges,
              returned: r.evidence.row,
            },
          ]
        }),
      ),
    })),
  }
}
export function compare(folder) {
  const both = writers.map((writer) => {
    const read = (name) =>
      checked(
        readFileSync(join(folder, writer + "-" + name + ".jsonl"), "utf8")
          .trimEnd()
          .split("\n")
          .map(JSON.parse),
        writer,
        name,
      )
    const data = read("plain")
    const hint = read("hint").briefcase
    hint.forEach((r, i) => {
      const other = data.briefcase[i]
      sameInputs(r, other)
      assert.equal(r.revision, other.revision)
      assert.deepEqual(r.checkpoints, other.checkpoints)
    })
    return { ...data, hint }
  })
  matchModels(...both)
  matchModels(...both.map((g) => ({ briefcase: g.hint })), ["briefcase"])
  return {
    byWriter: Object.fromEntries(writers.map((w, i) => [w, report(both[i])])),
    pooled: report(Object.fromEntries(keys.map((k) => [k, both.flatMap((g) => g[k])]))),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , cmd, dir, name, sha, writer] = process.argv
  if (cmd === "collect") {
    const rows = collect(tasks, dir, sha, writer + "-local", methods(name))
    checked(rows, writer, name)
    for (const r of rows) console.log(JSON.stringify(r))
  } else {
    assert.equal(cmd, "report")
    console.log(JSON.stringify(compare(dir), null, 2))
  }
}
