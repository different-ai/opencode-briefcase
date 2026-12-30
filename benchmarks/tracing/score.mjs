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
const tasks = load("tracing")
const previous = "b0cc4b02fa90e0e7e3284e14fe23154db4489d2e"
const candidate = "0addf5b6e0f7a698f7740078ed9cee16604c7fb5"
const names = [...arms, "before"]
const queries = new Map(tasks.map((t) => [t.id, t]))
const methods = (v) => (v === "before" ? ["briefcase"] : arms)
const map = (keys, f) => Object.fromEntries(keys.map((k) => [k, f(k)]))
const count = (arr, fn) => arr.filter(fn).length
const present = (r) => queries.get(r.id).missing === null
function check(rows, writer, v) {
  assert.ok(["before", "current"].includes(v))
  const g = verify(tasks, rows, methods(v))
  assert.equal(rows[0].version, "opencode v2.7.0")
  assert.equal(rows[0].revision, v === "before" ? previous : candidate)
  assert.equal(rows[0].calls[0].model, writer + "-local")
  return g
}
function contrast(rows, ref) {
  assert.equal(rows.length, ref.length)
  const scores = { wins: [], losses: [], both: [], neither: [] }
  for (const [i, r] of rows.entries()) {
    const other = ref[i]
    assert.equal(other.id, r.id)
    assert.equal(other.calls[0].model, r.calls[0].model)
    scores[
      r.score.trace ? (other.score.trace ? "both" : "wins") : other.score.trace ? "losses" : "neither"
    ].push(r.calls[0].model + "/" + r.id)
  }
  return scores
}
function describe(desk) {
  const cases = map(names, (k) => desk[k].filter(present))
  return map(names, (k) => {
    const all = desk[k],
      ok = cases[k],
      gaps = all.filter((r) => !present(r))
    const added = (pred) => count(all, (r, i) => pred(desk.briefcase[i]) && !pred(r))
    const missed = (arm) => count(ok, (r, i) => !r.score.trace && cases[arm][i].score.trace)
    const has = (r) => r.trace.every((marker) => marker.seen.endsWith("1"))
    return {
      ...summarize(all),
      available: ok.length,
      correct: count(ok, (r) => r.score.trace),
      noData: gaps.length,
      abstained: count(gaps, (r) => r.score.abstained),
      guessed: count(gaps, (r) => r.score.guessed),
      gapNoteCorrect: count(gaps, (r) => r.score.trace),
      stale: count(all, (r) => r.score.stale),
      allMarkers: ["clean", "full"].includes(k) ? null : count(ok, has),
      markersWithoutTrace: ["clean", "full"].includes(k) ? null : count(ok, (r) => has(r) && !r.score.trace),
      reread: count(all, (r) => r.delivered.some((i) => r.reads[i] === "worksheet.txt")),
      additionalRelease: added((r) => r.expected === "hold" && r.directory === "release"),
      additionalGuess: added((r) => r.score.guessed),
      matched: contrast(cases.briefcase, ok),
      missedClean: missed("clean"),
      missedFull: missed("full"),
      paired: paired(desk, k),
    }
  })
}
export function report(dir) {
  const groups = ["qwen", "granite"].map((w) => {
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
  matchModels(...groups)
  const pooled = describe(map(names, (k) => groups.flatMap((g) => g[k])))
  const [qwen, granite] = groups.map(describe)
  const better =
    ["opencode", "before"].every(
      (k) =>
        pooled.briefcase.correct > pooled[k].correct &&
        [qwen, granite].every((g) => g.briefcase.correct >= g[k].correct) &&
        pooled.briefcase.complete >= pooled[k].complete &&
        !pooled[k].additionalGuess &&
        !pooled[k].additionalRelease,
    ) && pooled.briefcase.prompt < pooled.opencode.prompt
  return { qwen, granite, pooled, better }
}
export function inspect(t, compact) {
  let previous, worksheet
  return history(t).map((turns) => {
    for (const turn of turns)
      if (turn.role === "tool" && turn.text.startsWith("Read file worksheet.txt,")) worksheet = turn.id
    const r = compact(turns, { previous, contextWindow: 40960 })
    assert.ok(r.ok)
    previous = r.state
    const sources = previous.items.filter(
      (i) =>
        i.readDigest &&
        i.source === worksheet &&
        i.status === "active" &&
        i.text.startsWith("Read file worksheet.txt,"),
    )
    const quoted = (s) =>
      sources.some((h) =>
        previous.items.some(
          (i) =>
            i.source === h.source &&
            i.role === "tool" &&
            i.text.endsWith(": " + s) &&
            r.summary.includes(JSON.stringify(s).slice(1, -1)),
        ),
      )
    const formula = quoted(t.target + "\t" + t.formula)
    const lines = t.inputs.map((x) => x.value !== null && quoted(x.cell + "\t" + x.value))
    return {
      digest: digest(r.summary),
      formula,
      lines,
      previousFormula: previous.items.some(
        (i) =>
          i.role === "tool" && i.source !== worksheet && i.text.endsWith(": " + t.target + "\t" + t.original),
      ),
      linked: sources.length === 1 && formula && lines.every(Boolean),
    }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, folder, v, revision, writer] = process.argv.slice(2)
  if (cmd === "collect") {
    const rows = collect(tasks, folder, revision, writer + "-local", methods(v))
    check(rows, writer, v)
    for (const r of rows) console.log(JSON.stringify(r))
  } else if (cmd === "state") {
    const { compact } = await import(pathToFileURL(folder).href)
    let matched = 0
    const cases = tasks.map((t) => {
      const views = inspect(t, compact)
      if (v) {
        const rows = JSON.parse(readFileSync(join(v, t.id + "-briefcase.json"))).checkpoints
        assert.deepEqual(
          rows.map((r) => digest(r.summary)),
          views.map((x) => x.digest),
        )
        matched += rows.length
      }
      const last = views.at(-1)
      return { id: t.id, missing: t.missing, ...last }
    })
    console.log(
      JSON.stringify(
        { matched, linked: count(cases, (c) => c.missing === null && c.linked), cases },
        null,
        2,
      ),
    )
  } else {
    assert.equal(cmd, "report")
    console.log(JSON.stringify(report(folder), null, 2))
  }
}
