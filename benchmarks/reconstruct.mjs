// Check the actual model-facing text after a core change. This is an equality
// test against recorded OpenCode summaries. It never generates new answers.
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"
import { compact } from "opencode-briefcase/core"
import * as reports from "./reports/protocol.mjs"
import * as sheets from "./sheets/protocol.mjs"
import * as papers from "./papers/protocol.mjs"
import { saved } from "./comparison.mjs"

function turn(id, role, text) {
  return { id, role, text }
}

export function reconstruct(protocol, task, engine = compact) {
  const stages = protocol.phases ? protocol.phases(task) : [protocol.fixture(task)]
  let previous
  let reads = 0
  return stages.map(({ history, files }, n) => {
    const turns = []
    for (const [j, [question, reply]] of history.entries()) {
      turns.push(turn("user-message-" + n + "-" + j, "user", question))
      if (j === 2) {
        for (const { path, text } of files) {
          const lines = text.split("\n")
          const heading = "Read file " + path + ", lines 1-" + lines.length + "\n"
          const numbered = lines.map((s, i) => i + 1 + ": " + s).join("\n")
          turns.push(turn("copy" + ++reads, "tool", heading + numbered))
        }
      }
      turns.push(turn("assistant-message-" + n + "-" + j, "assistant", reply))
    }
    const result = engine(turns, { contextWindow: 24576, previous })
    assert.ok(result.ok, "Fallback for " + task.id)
    previous = result.state
    return result.summary
  })
}

export function verifyRun(protocol, tasks, rows) {
  const saved = rows.filter((r) => r.arm === "briefcase")
  assert.equal(saved.length, tasks.length)
  let checkpoints = 0
  for (const task of tasks) {
    const recorded = saved.find((r) => r.id === task.id)
    assert.ok(recorded)
    const expected = (recorded.history ?? [recorded]).map((row) => row.summaryDigest)
    const actual = reconstruct(protocol, task).map(reports.digest)
    assert.deepEqual(actual, expected, "Checkpoint changed for " + task.id)
    checkpoints += actual.length
  }
  return { tasks: tasks.length, matched: checkpoints, checkpoints }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [finance, books, research] = process.argv.slice(2)
  if (!research) throw Error("Pass reports.json books.json papers.json in that order")
  const inputs = { reports: finance, sheets: books, papers: research }
  const result = {}
  for (const [study, protocol] of Object.entries({ reports, sheets, papers })) {
    const tasks = protocol.load(inputs[study])
    for (const model of ["qwen", "granite"]) {
      result[study + "/" + model] = verifyRun(protocol, tasks, saved(study, model))
    }
  }
  console.log(JSON.stringify(result, null, 2))
}
