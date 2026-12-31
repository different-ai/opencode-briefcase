import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { read } from "./input.mjs"

const manifest = JSON.parse(readFileSync(new URL("./manifest.json", import.meta.url)))
const targets = [512, 1200, 2400]
function has(s, k, v) {
  const part = JSON.stringify(k) + ":" + JSON.stringify(v)
  let i = s.indexOf(part)
  while (i >= 0) {
    const end = s[i + part.length]
    if (end === undefined || /[,\]}]/.test(end)) return true
    i = s.indexOf(part, i + 1)
  }
  return false
}

export function supported(data, expected, items) {
  assert.ok(expected.length)
  const chunks = items
    .filter((i) => i.role === "tool" && i.source === "response" && i.status === "active")
    .map((i) => i.text)
  const fields = (row) => [
    [data.key, row[data.key]],
    ...data.values.map((k) => [k, (row.properties ?? row)[k]]),
  ]
  return {
    loose: expected.every((row) => fields(row).every(([k, v]) => chunks.some((s) => has(s, k, v)))),
    together: expected.every((row) => chunks.some((s) => fields(row).every(([k, v]) => has(s, k, v)))),
    whole: expected.every((row) => chunks.some((s) => s.includes(JSON.stringify(row)))),
  }
}

export function run(data, core, budget) {
  const groups = new Map()
  for (const row of data.rows) {
    const label = row[data.key]
    assert.ok(label && data.values.every((k) => Object.hasOwn(row.properties ?? row, k)))
    if (!groups.has(label)) groups.set(label, [])
    groups.get(label).push(row)
  }
  const opening = {
    id: "brief",
    role: "user",
    text: "Prepare an internal data check. Preserve the source labels and precision. Do not send it.",
  }
  const source = { id: "response", role: "tool", text: data.packet }
  const options = { targetTokens: budget }
  const first = core.compact([opening, source], options)
  assert.ok(first.ok)
  const summarize = (observations) => {
    const count = (f) => observations.reduce((sum, row) => sum + Number(f(row)), 0)
    const times = observations.map((r) => r.ms).sort((a, b) => a - b)
    return {
      n: observations.length,
      loose: count((r) => r.loose),
      together: count((r) => r.together),
      whole: count((r) => r.whole),
      multi: count((r) => r.multiple),
      multiTogether: count((r) => r.multiple && r.together),
      totalBytes: count((r) => r.bytes),
      p50ms: times[Math.ceil(0.5 * times.length) - 1],
      p95ms: times[Math.ceil(0.95 * times.length) - 1],
      failures: observations.flatMap((r, i) => (r.together ? [] : [i])),
    }
  }
  const each = (late) =>
    summarize(
      [...groups].map(([label, rows]) => {
        const request = {
          role: "user",
          id: "lookup",
          text:
            "For " +
            data.label +
            ", find every record with " +
            data.key +
            " = " +
            label +
            ". Keep its " +
            data.values.join(" and ") +
            " exactly as supplied.",
        }
        const r = late
          ? core.compact([request], { ...options, previous: first.state })
          : core.compact([opening, source, request], options)
        assert.ok(r.ok && core.validate(r.state))
        assert.equal(r.diagnostics.activeUserItems, r.diagnostics.preservedUserItems)
        assert.ok(r.diagnostics.outputTokens <= budget)
        const observed = supported(data, rows, r.state.items)
        return {
          ...observed,
          multiple: rows.length > 1,
          bytes: Buffer.byteLength(r.summary),
          ms: r.diagnostics.durationMs,
        }
      }),
    )
  return { budget, initialBytes: Buffer.byteLength(first.summary), known: each(false), late: each(true) }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [split, dir, module] = process.argv.slice(2)
  assert.ok(["dev", "test"].includes(split) && dir)
  const core = await import(module ? pathToFileURL(resolve(module)).href : "opencode-briefcase/core")
  const out = {}
  for (const name of split === "dev" ? ["debt"] : ["event", "fx", "solar"]) {
    const data = read(dir, name)
    assert.equal(
      data.hash,
      manifest[name].hash,
      name + " has changed upstream. Keep the revised data separate.",
    )
    out[name] = targets.map((n) => run(data, core, n))
  }
  console.log(JSON.stringify(out))
}
