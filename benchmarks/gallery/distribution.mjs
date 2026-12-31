// Secondary audit after reading the files. Exact reproduction of routing
// instructions only. This cannot detect paraphrases or validate writing quality.
import { readFileSync } from "node:fs"
import { load, arms } from "../work/protocol.mjs"
import { verify } from "../work/results.mjs"
const tasks = load("gallery")
const decisions = new Set(tasks.map((t) => t.decision))
const read = (name) =>
  readFileSync(new URL("./results/" + name + ".jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse)
const result = {}

for (const model of ["qwen", "granite"]) {
  const before = verify(tasks, read(model + "-before"), ["briefcase"]).briefcase
  const current = verify(tasks, read(model + "-current"))
  for (const method of [...arms, "before"]) {
    const cases = method === "before" ? before : current[method]
    const audit = (result[method] ??= {
      copied: [],
      alsoPassed: [],
      remaining: [],
      repairs: { fewer: 0, more: 0, equal: 0 },
    })
    for (const [i, r] of cases.entries()) {
      const id = model + "/" + r.id
      const pasted = [...decisions].some((s) => r.answer.includes(s))
      if (pasted) audit.copied.push(id)
      if (r.score.complete) (pasted ? audit.alsoPassed : audit.remaining).push(id)
      const delta = current.briefcase[i].score.repairs - r.score.repairs
      audit.repairs[delta < 0 ? "fewer" : delta > 0 ? "more" : "equal"]++
    }
  }
}
console.log(JSON.stringify(result, null, 2))
