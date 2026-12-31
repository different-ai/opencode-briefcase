// This is a deterministic measurement of quoted text, never a behavioral score.
import { readFileSync } from "node:fs"
import { join } from "node:path"
import assert from "node:assert/strict"
import { compact } from "opencode-briefcase/core"
import { load, has, stages } from "./protocol.mjs"
import { assemble } from "../work/replay.mjs"
import { digest } from "../reports/protocol.mjs"

const [source, ...runs] = process.argv.slice(2)
const rows = load(source).map((t) => {
  let previous
  const checkpoints = assemble(stages(t, "briefcase")).map((history, i) => {
    const result = compact(history, { previous, contextWindow: 40960 })
    assert.ok(result.ok)
    previous = result.state
    const quoted = has(t.instruction, result.summary)
    const active = has(
      t.instruction,
      previous.items
        .filter((x) => x.role === "user" && x.status === "active")
        .map((x) => x.text)
        .join(" "),
    )
    for (const folder of runs) {
      const r = JSON.parse(readFileSync(join(folder, t.id + "-briefcase.json"), "utf8"))
      assert.equal(r.checkpoints[i].summary, result.summary)
    }
    return { active, quoted, bytes: Buffer.byteLength(result.summary), digest: digest(result.summary) }
  })
  return { id: t.id, category: t.category, checkpoints }
})
const n = rows.flatMap((r) => r.checkpoints)
console.log(
  JSON.stringify(
    { n: n.length, active: n.filter((r) => r.active).length, quoted: n.filter((r) => r.quoted).length, rows },
    null,
    2,
  ),
)
