import { pathToFileURL } from "node:url"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { count } from "./tokenize.mjs"
import { calibration } from "./packets.mjs"
import { development, test } from "./lookup.mjs"
import { digest } from "../reports/protocol.mjs"
import * as current from "opencode-briefcase/core"

const options = (budget, method) => ({
  targetTokens: budget,
  ...(method === "weighted" ? { tokenEstimate: "weighted" } : {}),
})
function selected(rows, method, core) {
  return rows.map(({ label, group, budget, turns, text, score }) => {
    if (!turns)
      return {
        label,
        group,
        budget,
        text,
        estimate: method === "weighted" ? core.estimateWeighted(text) : core.estimate(text),
      }
    const result = core.compact(turns, options(budget, method))
    assert.ok(result.ok)
    assert.ok(core.validate(result.state))
    const d = result.diagnostics
    assert.equal(d.tokenMethod, method === "weighted" ? "weighted-v1" : "utf8-bytes/4")
    assert.equal(d.activeUserItems, d.preservedUserItems)
    assert.ok(d.outputTokens <= budget)
    const checked = score?.(result.state.items)
    return { label, group, budget, text: result.summary, estimate: d.outputTokens, ...checked }
  })
}
export function evaluate(rows, models) {
  const texts = rows.map((r) => r.text)
  const counts = models.map(([name, program, path]) => count(texts, name, program, path))
  return rows.map(({ text, ...data }, i) => ({
    ...data,
    bytes: Buffer.byteLength(text),
    digest: digest(text),
    counted: Object.fromEntries(models.map(([name], j) => [name, counts[j][i]])),
  }))
}
export function summary(rows) {
  return [...new Set(rows.map((r) => r.group))].map((group) => {
    const subset = rows.filter((r) => r.group === group)
    const n = (f) => subset.reduce((s, r) => s + Number(f(r)), 0)
    const assessed = subset[0].complete !== undefined
    return {
      group,
      n: subset.length,
      ...(assessed ? { complete: n((r) => r.complete), items: n((r) => r.items) } : {}),
      ...(subset[0].row !== undefined ? { row: n((r) => r.row), header: n((r) => r.header) } : {}),
      estimates: n((r) => r.estimate),
      ...Object.fromEntries(
        Object.keys(subset[0].counted).map((m) => [
          m,
          {
            tokens: n((r) => r.counted[m]),
            over: n((r) => r.counted[m] > r.budget),
            largestRatio: Math.max(...subset.map((r) => r.counted[m] / r.budget)),
            ...(assessed ? { fitWithEvidence: n((r) => r.complete && r.counted[m] <= r.budget) } : {}),
          },
        ]),
      ),
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, method, program, qwen, granite, nine, file, folder, old] = process.argv.slice(2)
  if (mode === "summary") {
    console.log(JSON.stringify(summary(JSON.parse(readFileSync(method, "utf8"))), null, 2))
  } else {
    assert.ok(["test", "practice", "calibration"].includes(mode))
    assert.ok(["ordinary", "weighted"].includes(method))
    const core = old ? await import(pathToFileURL(old).href) : current
    const source =
      mode === "test" ? test(file, folder) : mode === "practice" ? development() : calibration(core, method)
    const rows = selected(source, method, core)
    const models = [
      ["qwen", program, qwen],
      ["granite", program, granite],
      ["nine", program, nine],
    ]
    console.log(JSON.stringify(evaluate(rows, models)))
  }
}
