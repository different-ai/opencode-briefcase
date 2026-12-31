// Secondary, descriptive audit only. Never put raw messages or private
// runtime identifiers in this export. Tie each observation to the published
// summary digest and unchanged saved document.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { digest } from "../reports/protocol.mjs"
import { letters, current, get } from "./assignments.mjs"
import { verify } from "./score.mjs"

const arms = ["opencode", "improved", "prune", "before", "briefcase"]
const numbers = (text) =>
  (text.match(/[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?/g) ?? []).map((n) => n.replaceAll(",", ""))
export function conflicts(t, summary, saved) {
  const target = String(current(t).recreation)
  const old = new Set(
    [2022, 2023].flatMap((y) => {
      const row = get(t.unit, t.month, y)
      return [String(row.total), String(row.recreation)]
    }),
  )
  assert.ok(!old.has(target))
  const shown = numbers(summary),
    written = numbers(saved)
  const first = shown.indexOf(target)
  const past = shown.findIndex((v) => old.has(v))
  return {
    current: first >= 0,
    prior: past >= 0,
    otherMeasure: shown.includes(String(current(t).total)),
    sequence: first < 0 || past < 0 ? "single-or-none" : first < past ? "current-first" : "prior-first",
    savedPrior: written.some((v) => old.has(v) && shown.includes(v)),
    savedCurrent: written.includes(target),
  }
}
export function extract(path, dir) {
  const records = verify(readFileSync(path, "utf8").trim().split("\n").map(JSON.parse))
  return records.flatMap((r, i) =>
    arms.map((arm) => {
      const item = r.outcomes[arm],
        t = letters()[i],
        before = arm === "before"
      const raw = JSON.parse(
        readFileSync(
          join(dir, before ? "before" : "latest", r.id + "-" + (before ? "briefcase" : arm) + ".json"),
          "utf8",
        ),
      )
      const summary = raw.checkpoints.at(-1).summary
      const checksum = digest(summary)
      assert.equal(checksum, item.checkpoints.at(-1).summaryDigest)
      assert.equal(raw.answer, item.answer)
      assert.deepEqual(raw.reads, item.reads)
      return {
        task: r.id,
        writer: r.model,
        arm,
        checksum,
        reads: item.reads.length,
        ...conflicts(t, summary, item.answer),
      }
    }),
  )
}
export function counts(rows) {
  return Object.fromEntries(
    arms.map((arm) => {
      const data = rows.filter((r) => r.arm === arm)
      const n = (predicate) => data.filter(predicate).length
      return [
        arm,
        {
          total: data.length,
          current: n((r) => r.current),
          prior: n((r) => r.prior),
          both: n((r) => r.current && r.prior),
          currentFirst: n((r) => r.sequence === "current-first"),
          oldDespiteCurrent: n((r) => r.current && r.savedPrior && !r.savedCurrent),
          oldWithoutReread: n((r) => r.current && r.savedPrior && !r.savedCurrent && !r.reads),
          currentWithoutPrior: n((r) => r.current && !r.prior && r.savedCurrent),
          savedBoth: n((r) => r.savedPrior && r.savedCurrent),
          otherMeasure: n((r) => r.otherMeasure),
        },
      ]
    }),
  )
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [file, dir] = process.argv.slice(2)
  if (dir) console.log(JSON.stringify(extract(file, dir)))
  else console.log(JSON.stringify(counts(JSON.parse(readFileSync(file, "utf8"))), null, 2))
}
