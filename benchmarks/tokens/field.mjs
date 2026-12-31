// Count the same rendered text with three local vocabularies. No decoding.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { compact, validate } from "opencode-briefcase/core"
import { count } from "./tokenize.mjs"
import { history } from "../work/replay.mjs"
import { load } from "../work/protocol.mjs"
import { track } from "../work/trace.mjs"
import { limits } from "../pressure/session.mjs"
import { digest } from "../reports/protocol.mjs"

const vocabularies = ["qwen", "granite", "nine"]
const panels = [
  "test",
  "edits",
  "gallery",
  "inbox",
  "spot",
  "visits",
  "shifts",
  "pressure",
  "bulletins",
  "months",
]
const methods = ["ordinary", "weighted"]
export function simulate(t, method, targetTokens) {
  assert.ok(methods.includes(method))
  const pressure = t.family === "pressure"
  const chain = history(t)
  if (pressure) chain[0] = chain[0].slice(0, -3)
  const views = []
  const charges = []
  let previous, fallback
  for (const turns of chain) {
    const r = compact(turns, {
      previous,
      contextWindow: pressure ? limits.context : 40960,
      targetTokens,
      tokenEstimate: method === "weighted" ? "weighted" : undefined,
    })
    if (!r.ok) {
      fallback = r.diagnostics.fallback
      break
    }
    assert.ok(validate(r.state))
    previous = r.state
    views.push({ summary: r.summary })
    charges.push(r.diagnostics.outputTokens)
  }
  const trace = track(t, views, "")
  const retained = fallback ? 0 : trace.filter((m) => m.seen.endsWith("1")).length
  return {
    id: t.id,
    method,
    targetTokens,
    markers: trace.length,
    retained,
    hash: views.map((v) => digest(v.summary)),
    charges,
    ...(fallback ? { fallback } : {}),
    texts: views.map((v) => v.summary),
  }
}
export function report(rows, model) {
  let attempts = 0,
    fallback = 0,
    ready = 0,
    marked = 0,
    markers = 0,
    retained = 0,
    preserved = 0,
    within = 0,
    usable = 0,
    over = 0,
    cuts = 0,
    input = 0,
    worst = 0
  for (const row of rows) {
    attempts++
    if (row.markers) marked++
    markers += row.markers
    retained += row.retained
    const sizes = row[model]
    assert.equal(sizes.length, row.charges.length)
    for (const n of sizes) {
      assert.ok(Number.isSafeInteger(n) && n > 0)
      cuts++
      input += n
      if (n > row.targetTokens) over++
      worst = Math.max(worst, n - row.targetTokens)
    }
    if (row.fallback) {
      fallback++
      continue
    }
    ready++
    const fits = sizes.length > 0 && sizes.every((n) => n <= row.targetTokens)
    if (fits) within++
    if (row.markers && row.markers === row.retained) {
      preserved++
      if (fits) usable++
    }
  }
  return {
    attempts,
    ready,
    fallback,
    marked,
    markers,
    retained,
    preserved,
    within,
    usable,
    cuts,
    input,
    over,
    worst,
  }
}
function records() {
  const rows = []
  for (const group of panels)
    for (const t of load(group))
      for (const method of methods)
        for (const n of [1200, 2400]) {
          rows.push({ group, ...simulate(t, method, n) })
        }
  return rows
}
function measure(program, ...vocab) {
  const data = records(),
    texts = new Map()
  for (const r of data) r.texts.forEach((s, i) => texts.set(r.hash[i], s))
  const order = [...texts.keys()]
  const result = data.map(({ texts, ...rest }) => rest)
  for (const [i, name] of vocabularies.entries()) {
    const sizes = new Map()
    // Keep the vocabulary CLI's input and output bounded on large changes.
    for (let j = 0; j < order.length; j += 256) {
      const keys = order.slice(j, j + 256)
      const numbers = count(
        keys.map((k) => texts.get(k)),
        name,
        program,
        vocab[i],
      )
      keys.forEach((key, k) => sizes.set(key, numbers[k]))
    }
    for (const r of result) r[name] = r.hash.map((k) => sizes.get(k))
  }
  for (const record of result) console.log(JSON.stringify(record))
}
function summarize(file, group) {
  const rows = readFileSync(file, "utf8").trimEnd().split("\n").map(JSON.parse)
  const data = records()
  assert.equal(rows.length, data.length)
  const seen = new Map()
  for (const [i, record] of rows.entries()) {
    const { texts, ...expected } = data[i]
    const { qwen, granite, nine, ...claims } = record
    assert.deepEqual(expected, claims)
    for (const model of vocabularies) {
      assert.equal(record[model].length, texts.length)
      record[model].forEach((n, j) => {
        const key = model + record.hash[j]
        if (seen.has(key)) assert.equal(seen.get(key), n)
        seen.set(key, n)
      })
    }
  }
  if (group) assert.ok(panels.includes(group))
  const out = []
  for (const n of [1200, 2400])
    for (const method of methods) {
      const block = rows.filter(
        (r) => r.targetTokens === n && r.method === method && (!group || r.group === group),
      )
      for (const model of vocabularies) out.push({ target: n, method, model, ...report(block, model) })
    }
  console.log(JSON.stringify(out, null, 2))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2)
  if (command === "measure") {
    assert.equal(args.length, 4)
    measure(...args)
  } else {
    assert.equal(command, "report")
    summarize(...args)
  }
}
