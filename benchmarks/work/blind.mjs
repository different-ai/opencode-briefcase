// Run or replay a blinded editorial review. No provider keys or proxy URLs.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import assert from "node:assert/strict"
import { load } from "./protocol.mjs"
import { verify, matchModels } from "./results.mjs"
import { anchors, editor, prepare, evaluate, order, fingerprint, labels, makePrompt } from "./editor.mjs"

const [action, split, file, batch, ...inputs] = process.argv.slice(2)
const parse = (path) =>
  readFileSync(path, "utf8")
    .trimEnd()
    .split("\n")
    .map((s) => JSON.parse(s))
function work() {
  if (split === "anchors") return anchors()
  const tasks = load(split)
  const desks = inputs.map((path) => verify(tasks, parse(path)))
  assert.equal(desks.length, 2)
  matchModels(...desks)
  return prepare(tasks, desks)
}
const todo = order(work())
const name = (i) => join(file, String(i).padStart(4, "0") + ".json")
function validate(r, t, i) {
  assert.equal(r.index, i)
  assert.equal(r.prompt, fingerprint(t))
  assert.equal(r.model, editor)
  assert.ok(r.build && r.input > 0 && r.output > 0 && r.ms >= 0 && r.cached >= 0 && r.cached <= r.input)
  assert.ok(labels[t.mode].includes(r.answer))
  return r.answer
}
async function ask(t, i) {
  const start = performance.now()
  const response = await fetch("http://127.0.0.1:48651/v1/chat/completions", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(180000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: editor,
      temperature: 0,
      seed: 17,
      max_tokens: 12,
      stream: false,
      grammar: "root ::= " + labels[t.mode].map((l) => JSON.stringify(l)).join(" | "),
      messages: makePrompt(t),
    }),
  })
  assert.ok(response.ok, "Local editor returned HTTP " + response.status)
  const data = await response.json()
  const { usage } = data
  return {
    index: i,
    prompt: fingerprint(t),
    model: data.model,
    build: data.system_fingerprint,
    input: usage.prompt_tokens,
    cached: usage.prompt_tokens_details.cached_tokens,
    output: usage.completion_tokens,
    ms: Math.round(performance.now() - start),
    answer: data.choices[0].message.content.trim(),
  }
}
if (action === "run") {
  const [start, end] = batch === "all" ? [0, todo.length] : batch.split(":").map(Number)
  assert.ok(
    Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= todo.length,
  )
  mkdirSync(file, { recursive: true, mode: 0o700 })
  for (let index = start; index < end; index++) {
    const t = todo[index]
    const path = name(index)
    const done = existsSync(path)
    const row = done ? JSON.parse(readFileSync(path, "utf8")) : await ask(t, index)
    validate(row, t, index)
    if (!done) writeFileSync(path, JSON.stringify(row), { flag: "wx" })
    if (index === end - 1 || index % 10 === 0) console.log(new Date().toISOString(), index + 1, end)
  }
} else if (action === "collect") {
  for (const [i, t] of todo.entries()) {
    const row = JSON.parse(readFileSync(name(i), "utf8"))
    validate(row, t, i)
    console.log(JSON.stringify(row))
  }
} else if (action === "report") {
  const rows = parse(file)
  assert.equal(rows.length, todo.length)
  assert.equal(new Set(rows.map((r) => r.build)).size, 1)
  const verdicts = rows.map((r, i) => validate(r, todo[i], i))
  const overall = evaluate(todo, verdicts)
  const models = [...new Set(todo.map((t) => t.model))]
  const each =
    split === "anchors"
      ? {}
      : Object.fromEntries(
          models.map((m) => [
            m,
            evaluate(
              todo.filter((t) => t.model === m),
              verdicts.filter((_, i) => todo[i].model === m),
            ),
          ]),
        )
  const total = (field) => rows.reduce((n, r) => n + r[field], 0)
  console.log(
    JSON.stringify(
      {
        ...overall,
        ...each,
        usage: { calls: rows.length, ms: total("ms"), prompt: total("input"), output: total("output") },
      },
      null,
      2,
    ),
  )
} else if (action === "packet") {
  // For a separate reviewer. Keep the method key private until ratings return.
  todo.forEach((task, i) => console.log(JSON.stringify({ index: i, prompt: makePrompt(task) })))
} else throw Error("Choose run, collect, report or packet")
