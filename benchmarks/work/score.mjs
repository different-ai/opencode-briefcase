import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { load, arms } from "./protocol.mjs"
import { collect, matchModels, verify } from "./results.mjs"
import { combine, report } from "./metrics.mjs"
import { breakdown } from "./audit.mjs"
import { table } from "./rubric.mjs"
const [command, split, ...inputs] = process.argv.slice(2)
const tasks = load(split)
const read = (path) =>
  readFileSync(path, "utf8")
    .trimEnd()
    .split("\n")
    .map((s) => JSON.parse(s))
if (command === "collect") {
  const [dir, revision, model, method] = inputs
  assert.ok(dir && revision && model, "Expected output directory, commit and local model alias")
  for (const row of collect(tasks, dir, revision, model, method ? [method] : arms))
    console.log(JSON.stringify(row))
} else if (command === "audit" || command === "report") {
  assert.ok(inputs.length === 1 || (command === "audit" && inputs.length === 2))
  const desks = inputs.map((path) => verify(tasks, read(path)))
  if (desks.length === 2) matchModels(...desks)
  console.log(JSON.stringify(command === "audit" ? breakdown(tasks, desks) : report(desks[0]), null, 2))
} else if (command === "compare") {
  assert.equal(inputs.length, 2, "Supply the two matched JSONL files")
  const [first, second] = inputs.map((path) => verify(tasks, read(path)))
  matchModels(first, second)
  console.log(
    JSON.stringify(
      {
        [first.full[0].calls[0].model]: report(first),
        [second.full[0].calls[0].model]: report(second),
        pooled: combine(first, second),
      },
      null,
      2,
    ),
  )
} else if (command === "grids") {
  for (const path of inputs) {
    const rows = read(path)
    verify(tasks, rows, [...new Set(rows.map((r) => r.arm))])
    for (const r of rows.filter((r) => r.family === "workbook")) {
      const name = [r.calls[0].model, r.id, r.arm].join("-")
      assert.match(name, /^[a-z0-9-]+$/)
      console.log(
        JSON.stringify({ name, answer: r.answer, queue: r.directory, grid: table(r.answer) ?? null }),
      )
    }
  }
} else throw Error("Choose collect, report, compare, audit or grids followed by the split and files")
