// Post hoc check. Compare one new identical read with no read after question three.
import { dataset, run, measure, compare } from "./study.mjs"
import assert from "node:assert/strict"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"

const [dir, path] = process.argv.slice(2)
const core = await import(pathToFileURL(resolve(path, "dist/core/index.js")))
const avg = (rows, f) => rows.reduce((s, r) => s + f(r), 0) / rows.length
function profile(data) {
  const rows = data.meetings.map(({ t }) => {
    const baseline = run(core, t, 2400)
    const first = core.compact(t.first)
    assert.ok(first.ok && digest(first.summary) === baseline[0].hash)
    const read = { ...t.first.find((m) => m.id === "main"), id: "again" }
    const after = core.compact([...t.next, read], { previous: first.state })
    assert.ok(
      after.ok && core.validate(after.state) && after.summary.includes("Keep the brief for my review."),
    )
    assert.ok(!after.state.items.some((i) => i.source === "main"))
    // Rebind only the expected transfer's fresh ID to the scorer's local role.
    const m = measure(
      t,
      after.state.items.filter((i) => i.source === "again").map((i) => ({ ...i, source: "main" })),
    )
    return {
      before: baseline[1],
      after: m,
      characters: read.text.length,
      estimate: core.estimate(read.text),
      output: core.estimate(after.summary),
      summary: digest(after.summary),
    }
  })
  const impact = (k) => {
    const sub = rows.filter((r) => r.before[k] !== null)
    assert.ok(sub.every((r) => r.after[k] !== null))
    const convert = (which) => sub.map((r) => [{ known: r[which][k] }])
    const { changed, ...diff } = compare(convert("before"), convert("after"))
    return { n: sub.length, noRead: avg(sub, (r) => r.before[k]), read: avg(sub, (r) => r.after[k]), ...diff }
  }
  return {
    n: rows.length,
    estimate: avg(rows, (r) => r.estimate),
    output: avg(rows, (r) => r.output),
    known: impact("known"),
    all: impact("all"),
    late: impact("late"),
    exclusive: impact("exclusive"),
    lostBoth: rows.filter((r) => r.before.both && !r.after.both).length,
    gainedBoth: rows.filter((r) => !r.before.both && r.after.both).length,
    receipt: digest(JSON.stringify(rows)),
  }
}
const out = {}
for (const part of ["train", "val", "test"]) out[part] = profile(dataset(dir, part))
console.log(JSON.stringify(out, null, 2))
