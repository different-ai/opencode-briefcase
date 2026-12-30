import assert from "node:assert/strict"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { readFileSync } from "node:fs"
import { pairs, run, summarize, compare, choose } from "./protocol.mjs"

const [split, data, dir, selection] = process.argv.slice(2)
const cases = pairs(data, split)
const load = (method) => import(pathToFileURL(resolve(dir, method, "dist/core/index.js")))
const first = await load("baseline")
const methods = ["local", "blend", "interleave"]
let chosen
if (split === "dev") {
  const results = JSON.parse(readFileSync(selection, "utf8"))
  assert.deepEqual(
    results.training.map((t) => t.method),
    methods,
  )
  chosen = choose(results.training)
  assert.equal(chosen, results.choice)
  assert.ok(methods.includes(chosen) || chosen === "baseline")
}
const memo = new Map()
const measure = (engine, staged, budget, named) => cases.map((t) => run(engine, t, budget, staged, named))
async function evaluate(method, budget, named) {
  const engine = method === "checkout" ? await import("opencode-briefcase/core") : await load(method)
  const layouts = [false, true].map((staged) => {
    const key = JSON.stringify({ budget, staged, named })
    if (!memo.has(key)) memo.set(key, measure(first, staged, budget, named))
    const a = memo.get(key)
    const b = measure(engine, staged, budget, named)
    const paired = compare(a, b)
    if (!named) assert.equal(paired.unchanged, a.length)
    return { staged, base: summarize(a), candidate: summarize(b), paired }
  })
  return { method, budget, named, layouts }
}
if (split === "train") {
  const training = []
  for (const method of methods) training.push(await evaluate(method, 2400, true))
  console.log(JSON.stringify({ training, choice: choose(training) }, null, 2))
} else {
  const confirmation = []
  for (const budget of [800, 2400, 4800]) confirmation.push(await evaluate(chosen, budget, true))
  confirmation.push(await evaluate(chosen, 2400, false))
  if (process.argv[6] === "verify") {
    for (const row of confirmation) {
      const actual = await evaluate("checkout", row.budget, row.named)
      for (const [i, layout] of row.layouts.entries())
        assert.equal(actual.layouts[i].candidate.fingerprint, layout.candidate.fingerprint)
    }
  }
  console.log(JSON.stringify({ choice: chosen, confirmation }, null, 2))
}
