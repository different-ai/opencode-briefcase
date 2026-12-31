// Reconstruct the public turns for comparing pure engine changes. Never score synthetic
// turns as runtime evidence. Read IDs and long prompt aliases mirror the test driver.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { phases, load } from "./protocol.mjs"

export function history(task) {
  return assemble(phases(task))
}
export function assemble(stages) {
  let sequence = 0
  let reads = 0
  const turn = (role, text) => ({ id: "message-reference-" + ++sequence, role, text })
  return stages.map(({ history, files }) =>
    history.flatMap(([question, reply], n) => {
      const turns = [turn("user", question)]
      if (n === 2)
        for (const file of files) {
          const lines = file.text.split("\n")
          turns.push({
            role: "tool",
            id: "copy" + ++reads,
            text: file.connector
              ? file.text
              : [
                  "Read file " + file.path + ", lines 1-" + lines.length,
                  ...lines.map((s, j) => j + 1 + ": " + s),
                ].join("\n"),
          })
        }
      return [...turns, turn("assistant", reply)]
    }),
  )
}
export function replay(task, compact, options) {
  let previous
  return history(task).map((turns) => {
    const result = compact(turns, { ...options, previous, contextWindow: 40960 })
    assert.ok(result.ok, task.id + " " + result.diagnostics.fallback)
    previous = result.state
    return result.summary
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , split, ...roots] = process.argv
  const { compact } = await import("opencode-briefcase/core")
  const tasks = load(split)
  const counters = { tasks: tasks.length, checkpoints: 0, compared: 0, bytes: 0 }
  for (const t of tasks) {
    const summaries = replay(t, compact)
    counters.checkpoints += summaries.length
    for (const s of summaries) counters.bytes += Buffer.byteLength(s)
    for (const root of roots) {
      const file = resolve(root, t.id + "-briefcase.json")
      const row = JSON.parse(readFileSync(file))
      assert.equal(row.arm, "briefcase")
      assert.equal(row.id, t.id)
      assert.deepEqual(
        summaries,
        row.checkpoints.map((p) => p.summary),
      )
      counters.compared += row.checkpoints.length
    }
  }
  console.log(counters)
}
