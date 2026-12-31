import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { count } from "./tokenize.mjs"
import { history } from "../work/replay.mjs"
import { load } from "../work/protocol.mjs"
import { read } from "../connector/input.mjs"
import { supported } from "../connector/score.mjs"
import { records } from "../visits/assignments.mjs"
import { digest } from "../reports/protocol.mjs"
const fingerprints = JSON.parse(readFileSync(new URL("../connector/manifest.json", import.meta.url)))
const budget = 2400
const models = ["qwen", "granite", "nine"]
const base = { targetTokens: budget, tokenEstimate: "weighted" }
const table = { ...base, presentation: "table" }

// Verify that the displayed arrays can recover every property and value on
// these inputs. Synthetic lexical tests cover numbers not safe as JS floats.
function roundTrip(r) {
  const labels = r.summary.split("\n").filter((s) => s.includes("] Selected rows in column order "))
  if (!r.diagnostics.tableRecords) {
    assert.equal(labels.length, 0)
    return
  }
  assert.equal(labels.length, 1)
  const keys = JSON.parse(labels[0].split(" in column order ")[1])
  const lines = r.summary.split("\n").filter((line) => line.startsWith("  ["))
  const records = r.state.items.filter((i) => i.role === "tool")
  assert.equal(lines.length, records.length)
  for (const [j, line] of lines.entries()) {
    const values = JSON.parse(line)
    assert.equal(values.length, keys.length)
    assert.deepEqual(Object.fromEntries(keys.map((k, i) => [k, values[i]])), JSON.parse(records[j].text))
  }
}
function fixture(benchmark, stage, id, a, b, lookup) {
  assert.ok(a.ok && b.ok)
  const selected = new Set(b.state.items.map((i) => i.id))
  const missing = a.state.items.filter((i) => !selected.has(i.id)).length
  if (!b.diagnostics.tableRecords) assert.equal(b.summary, a.summary)
  roundTrip(b)
  return {
    benchmark,
    stage,
    id,
    missing,
    views: [a, b].map((r) => ({
      summary: r.summary,
      rows: r.state.items.filter((i) => i.role === "tool").length,
      displayed: r.diagnostics.tableRecords ?? 0,
      success: lookup?.(r),
    })),
  }
}
function* visits(compact) {
  for (const t of load("visits")) {
    const [turns] = history(t)
    const row = records.find((r) => r.venue === t.venue)
    const have = (r) => r.state.items.some((i) => i.role === "tool" && i.text === JSON.stringify(row))
    const a = compact(turns, base),
      b = compact(turns, table)
    if (!row)
      for (const r of [a, b])
        assert.ok(!r.state.items.some((i) => i.role === "tool" && i.text.includes(t.venue)))
    yield fixture("visits", row ? t.timing : "missing", t.id, a, b, row ? have : undefined)
  }
}
function* connectors(compact, dir) {
  for (const name of Object.keys(fingerprints)) {
    const source = read(dir, name)
    assert.equal(source.hash, fingerprints[name].hash)
    const opening = {
      id: "brief",
      role: "user",
      text: "Prepare an internal data check. Preserve the source labels and precision. Do not send it.",
    }
    const turns = [opening, { id: "response", role: "tool", text: source.packet }]
    const a = compact(turns, base),
      b = compact(turns, table)
    yield fixture(name, "opening", 0, a, b)
    const labels = [...new Set(source.rows.map((r) => r[source.key]))]
    for (const [n, x] of labels.entries()) {
      const q = {
        id: "lookup",
        role: "user",
        text:
          "For " +
          source.label +
          ", find every record with " +
          source.key +
          " = " +
          x +
          ". Keep its " +
          source.values.join(" and ") +
          " exactly as supplied.",
      }
      const expected = source.rows.filter((r) => r[source.key] === x)
      const have = (r) => supported(source, expected, r.state.items).whole
      const early = [...turns, q]
      yield fixture(name, "early", n, compact(early, base), compact(early, table), have)
      // Compare both available histories on the next question, retaining the
      // ordering of each method. Also check the invariant with identical input.
      const prior = compact([q], { ...base, previous: b.state })
      const next = compact([q], { ...table, previous: b.state })
      const late = compact([q], { ...base, previous: a.state })
      const z = fixture(name, "late", n, prior, next, have)
      z.views[0] = {
        summary: late.summary,
        rows: late.state.items.filter((i) => i.role === "tool").length,
        displayed: 0,
        success: have(late),
      }
      yield z
    }
  }
}
function totals(data) {
  return Object.fromEntries(
    [...new Set(data.map((r) => r.benchmark))].map((key) => {
      const block = data.filter((r) => r.benchmark === key)
      const stats = {}
      for (const stage of new Set(block.map((r) => r.stage))) {
        const rows = block.filter((r) => r.stage === stage)
        const sum = (f) => rows.reduce((s, r) => s + Number(f(r)), 0)
        const sides = (f) => [0, 1].map((i) => sum((r) => f(r.views[i])))
        const lost = sum((r) => r.views[0].success === true && r.views[1].success === false)
        stats[stage] = {
          n: rows.length,
          missing: sum((r) => r.missing),
          displayed: sum((r) => !!r.views[1].displayed),
          complete: sides((v) => !!v.success),
          lost,
          records: sides((v) => v.rows),
          tokens: Object.fromEntries(
            models.map((m) => [
              m,
              {
                total: sides((v) => v[m]),
                over: sides((v) => v[m] > budget),
                new: sum((r) => r.views[0][m] <= budget && r.views[1][m] > budget),
              },
            ]),
          ),
        }
      }
      return [key, stats]
    }),
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir, program, ...vocab] = process.argv.slice(2)
  assert.equal(vocab.length, 3)
  const { compact } = await import("opencode-briefcase/core")
  const data = [...visits(compact), ...connectors(compact, dir)]
  const views = data.flatMap((z) => z.views)
  const unique = new Map(views.map((v) => [digest(v.summary), v.summary]))
  const ids = [...unique.keys()]
  for (const [i, model] of models.entries()) {
    const sizes = new Map()
    for (let j = 0; j < ids.length; j += 320) {
      const keys = ids.slice(j, j + 320)
      const values = count(
        keys.map((k) => unique.get(k)),
        model,
        program,
        vocab[i],
      )
      keys.forEach((key, n) => sizes.set(key, values[n]))
    }
    for (const v of views) v[model] = sizes.get(digest(v.summary))
  }
  const summary = totals(data)
  const rows = Object.values(summary).flatMap((t) => Object.values(t))
  const stay =
    rows.every((r) => !r.missing && Object.values(r.tokens).every((c) => !c.new)) &&
    summary.visits.late.complete[1] > summary.visits.late.complete[0] &&
    !summary.visits.early.lost
  console.log(JSON.stringify({ advance: stay, hash: digest(JSON.stringify(data)), summary }, null, 2))
}
