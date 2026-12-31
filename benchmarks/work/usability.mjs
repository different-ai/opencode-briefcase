// Descriptive stress test proposed after inspecting the original documents.
// Keep scores and denominators. No factual-credit assumption is made about
// the value of an answer with markup, copied text or editorial chatter.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { load, arms } from "./protocol.mjs"
import { verify, matchModels } from "./results.mjs"
import { sameInputs } from "./development.mjs"

export function profile(rows, reference) {
  assert.equal(rows.length, reference.length)
  const sum = (f) => rows.reduce((acc, r) => acc + Number(f(r)), 0)
  const run = (strict) => {
    function retain({ inspection: i }) {
      return !(i.residue || i.noWork || i.copied || (strict && i.meta))
    }
    const credit = (r) => (retain(r) ? r.score.substantive : 0)
    const pairs = { wins: 0, losses: 0, ties: 0 }
    for (const [i, r] of rows.entries()) {
      const a = reference[i]
      assert.equal(a.id, r.id)
      const delta = credit(a) - credit(r)
      pairs[delta > 0 ? "wins" : delta < 0 ? "losses" : "ties"]++
    }
    return { retained: sum(retain), credit: sum(credit), pairs }
  }
  return {
    total: rows.length * 8,
    original: sum((r) => r.score.substantive),
    lenient: run(false),
    strict: run(true),
  }
}
export function usability() {
  const tasks = load("test")
  const read = (name) =>
    readFileSync(new URL("./results/test/" + name + ".jsonl", import.meta.url), "utf8")
      .trimEnd()
      .split("\n")
      .map(JSON.parse)
  const one = (name) => {
    const result = verify(tasks, read(name))
    assert.equal(result.full[0].calls[0].model, name + "-local")
    if (name !== "nine") {
      const before = verify(tasks, read("wunsampled-" + name), ["briefcase"]).briefcase
      before.forEach((r, i) => sameInputs(r, result.briefcase[i]))
      result.before = before
    }
    return result
  }
  const [qwen, granite, nine] = ["qwen", "granite", "nine"].map(one)
  matchModels(qwen, granite)
  matchModels(qwen, nine)
  const pooled = Object.fromEntries([...arms, "before"].map((k) => [k, [...qwen[k], ...granite[k]]]))
  const out = {}
  for (const [name, desk] of Object.entries({ pooled, qwen, granite, nine }))
    out[name] = Object.fromEntries(
      Object.entries(desk).map(([k, rows]) => [k, profile(rows, desk.briefcase)]),
    )
  return out
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(usability(), null, 2))
