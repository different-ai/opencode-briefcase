// Local core timings only. Execute from a built checkout. Supply a compiled older core for paired runs.
import { performance } from "node:perf_hooks"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { compact, estimate, validate } from "opencode-briefcase/core"
import assert from "node:assert/strict"
const turns = (sources, lines, duplicates, selected) => {
  const result = [
    {
      id: "u1",
      role: "user",
      text: "Prepare a short report. Exclude VAT. Wait for my approval before sending.",
    },
  ]
  for (let i = 0; i < sources; i++) {
    const rows = Array.from({ length: lines }, (_, n) =>
      n === 0
        ? "Branch | 2024 | 2025"
        : i === selected && n === Math.floor(lines / 2)
          ? "Silver branch | USD 2,099.10 | USD 2,187.03"
          : "Branch " +
            i +
            "-" +
            n +
            " | USD " +
            (i * lines + n) +
            ".13 | USD " +
            (10000 + i * lines + n) +
            ".34",
    )
    const text =
      "Read file register-" +
      i +
      ".csv, lines 1-" +
      lines +
      "\n" +
      rows.map((s, n) => n + 1 + ": " + s).join("\n")
    for (let copy = 0; copy <= duplicates; copy++)
      result.push({ id: "read-" + i + "-" + copy, role: "tool", text })
  }
  result.push({ id: "u2", role: "user", text: "What did the Silver branch report in 2025?" })
  return result
}
function inputs() {
  return {
    short: turns(1, 10, 0, 0),
    rereads: turns(6, 450, 14, 2),
    unique: turns(120, 90, 0, 8),
    large: turns(300, 160, 0, 14),
  }
}
const median = (xs) => {
  const ordered = xs.toSorted((a, b) => a - b)
  return ordered[Math.floor(ordered.length / 2)]
}
export function measure(versions, reps = 11) {
  const summary = {}
  for (const [name, records] of Object.entries(inputs())) {
    const bytes = records.reduce((n, t) => n + Buffer.byteLength(t.text), 0)
    const results = {}
    for (let i = -1; i < reps; i++) {
      const order = Object.entries(versions)
      if (i % 2 === 1) order.reverse()
      for (const [label, v] of order) {
        const start = performance.now()
        const r = v.compact(records, { targetTokens: 2400 })
        const elapsed = performance.now() - start
        if (r.ok) {
          assert.ok(v.validate(r.state))
          assert.ok(r.summary.includes("Exclude VAT."))
          assert.ok(r.summary.includes("Wait for my approval before sending."))
          assert.ok(estimate(r.summary) <= 2400)
        }
        const { outputTokens, duplicateTools } = r.diagnostics
        const meta = {
          status: r.ok ? "ready" : r.diagnostics.fallback,
          grounded:
            r.ok &&
            r.summary.includes("Silver branch | USD 2,099.10 | USD 2,187.03") &&
            r.summary.includes(
              "Read file register-" +
                (name === "short" ? 0 : name === "rereads" ? 2 : name === "unique" ? 8 : 14) +
                ".csv,",
            ),
          outputTokens,
          duplicateTools,
        }
        if (i === -1) results[label] = { meta, durations: [] }
        else {
          assert.deepEqual(results[label].meta, meta)
          results[label].durations.push(Number(elapsed.toFixed(3)))
        }
      }
    }
    for (const { meta, durations } of Object.values(results)) meta.medianMs = median(durations)
    summary[name] = { bytes, tools: records.length - 2, results }
  }
  return { node: process.version, arch: process.arch, platform: process.platform, measured: reps, summary }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const versions = { briefcase: { compact, validate } }
  if (process.argv[2]) versions.reference = await import(pathToFileURL(resolve(process.argv[2])).href)
  console.log(JSON.stringify(measure(versions), null, 2))
}
