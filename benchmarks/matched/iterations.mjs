// Re-score each development variant on all 36 placements using the same stored
// pruning and first release candidate runs. Blocks of three share one assignment.
import { fileURLToPath } from "node:url"
import { readFileSync } from "node:fs"
import { loadRuns, matched } from "./score.mjs"
import { grade, placement, tasks } from "./protocol.mjs"
import baseline from "./placement.json" with { type: "json" }
import assert from "node:assert/strict"

export function compareRevisions(runs) {
  const controls = baseline.map((r) => ({ ...r, arm: r.arm === "briefcase" ? "rc1" : r.arm }))
  const labels = Object.keys(runs)
  const arms = ["prune", "rc1", ...labels]
  assert.equal(new Set(arms).size, arms.length)
  const rows = controls.concat(
    labels.flatMap((arm) =>
      runs[arm].map((r) => {
        assert.equal(r.arm, "briefcase")
        return { ...r, arm }
      }),
    ),
  )
  const { strict } = matched(rows, { arms, tasks: placement.tasks })
  for (const arm of arms) {
    const block = rows.filter((r) => r.arm === arm)
    const counts = {}
    for (const t of tasks) {
      const items = block.filter((r) => r.id.startsWith(t.id + "-line-"))
      assert.equal(items.length, 3)
      counts[t.id] = items.filter((r) => grade(r.answer, t.gold).success).length
    }
    const positions = [2, 41, 85].map(
      (n) =>
        placement.tasks.filter(
          (t) =>
            t.id.endsWith("-line-" + n) && grade(block.find((r) => r.id === t.id).answer, t.gold).success,
        ).length,
    )
    Object.assign(strict[arm], {
      positions,
      counts,
      allThree: Object.values(counts).filter((n) => n === 3).length,
    })
  }
  return strict
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = process.argv[2]
  if (path) {
    const rows = loadRuns(path, { ...placement, arms: ["briefcase"] })
    compareRevisions({ candidate: rows })
    console.log(rows.map((r) => JSON.stringify(r)).join("\n"))
  } else {
    const labels = JSON.parse(readFileSync(new URL("./iterations/index.json", import.meta.url), "utf8"))
    const read = (name) =>
      readFileSync(new URL("./iterations/" + name + ".jsonl", import.meta.url), "utf8")
        .trim()
        .split("\n")
        .map((s) => JSON.parse(s))
    const runs = Object.fromEntries(Object.keys(labels).map((label) => [label, read(label)]))
    console.log(JSON.stringify(compareRevisions(runs), null, 2))
  }
}
