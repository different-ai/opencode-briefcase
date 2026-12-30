// Export only experiment labels and measured values. All grades are verified
// from the saved artifacts by openStudy before the optional paired analysis.
import assert from "node:assert/strict"
import { pathToFileURL } from "node:url"
import { arms, load } from "./work/protocol.mjs"
import { grade } from "./work/results.mjs"
import { published, large, openStudy } from "./evidence.mjs"
const fields = (names, fn) => Object.fromEntries(names.map((n) => [n, fn(n)]))
const sum = (rows, fn) => rows.reduce((a, r, i) => a + Number(fn(r, i)), 0)
export function outcomes(study, writers) {
  const { runs, report, split } = openStudy(study, writers)
  const file = study === "patch"
  const tasks = file ? [] : load(split)
  function body(r, i) {
    if (file) return r.score.exact
    if (study === "letters") return r.score.final.ready
    assert.equal(tasks[i].id, r.id)
    return grade(tasks[i], r.answer, tasks[i].action).complete
  }
  return runs.flatMap((desk, m) =>
    desk.briefcase.flatMap((bc, i) => {
      const reference = fields(arms, (k) => Number(body(desk[k][i], i)))
      return arms.map((arm) => {
        const r = desk[arm][i]
        const complete = Number(file ? r.score.exact : r.score.complete)
        const destination = file ? "" : r.directory,
          expected = file ? "" : r.expected
        assert.equal(complete, Number(!!reference[arm] && destination === expected), study + "/" + r.id)
        const calls = r.calls
        const intake = r.pressure?.measured
        return {
          study,
          writer: report.writers[m],
          assignment: bc.id,
          arm,
          runtime: report.version,
          briefcaseCommit: report.revision,
          bodyPass: reference[arm],
          complete,
          cleanBody: reference.clean,
          fullBody: reference.full,
          expected,
          destination,
          premature: Number(expected === "hold" && destination === "release"),
          heldBack: Number(expected === "release" && destination === "hold"),
          rejected: Number(file ? !!r.rejected : r.blocked),
          empty: Number(!r.answer.trim()),
          unchanged: Number(file && r.score.unchanged),
          checkpoints: ["clean", "full"].includes(arm) ? 0 : r.checkpoints.length,
          summaryCalls: sum(calls, (c) => c.phase === "compact"),
          calls: calls.length,
          initial: calls.find((c) => c.phase === (file ? "patch" : "compose")).input,
          ...fields(["input", "cached", "output"], (k) => sum(calls, (c) => c[k])),
          compactMs: r.compactMs,
          workMs: r.workMs,
          intakeInput: intake?.input ?? 0,
          intakeCached: intake?.cached ?? 0,
          intakeOutput: intake?.output ?? 0,
          intakeMs: intake?.ms ?? 0,
        }
      })
    }),
  )
}

export function compare(rows, which, against = "opencode") {
  assert.ok(arms.includes(which) && arms.includes(against))
  const group = new Map()
  for (const r of rows) {
    assert.equal(r.study, rows[0].study)
    assert.equal(r.briefcaseCommit, rows[0].briefcaseCommit)
    const key = r.writer + "/" + r.assignment
    const record = group.get(key) ?? {}
    assert.ok(arms.includes(r.arm) && !record[r.arm], key)
    record[r.arm] = r
    group.set(key, record)
  }
  const all = [...group.values()]
  assert.ok(all.length && all.every((r) => arms.every((a) => r[a])))
  const count = (f) => sum(all, (d) => f(d[which], d[against], d))
  const pairs = (field) => ({
    wins: count((a, b) => a[field] && !b[field]),
    losses: count((a, b) => !a[field] && b[field]),
    both: count((a, b) => a[field] && b[field]),
    neither: count((a, b) => !a[field] && !b[field]),
  })
  return {
    attempts: all.length,
    successes: count((r) => r.complete),
    bodies: count((r) => r.bodyPass),
    queueOnly: count((r) => r.bodyPass && !r.complete),
    premature: count((r) => r.premature),
    pairs: pairs("complete"),
    bodyPairs: pairs("bodyPass"),
    referenceMisses: fields(["full", "clean"], (k) => count((a, b, d) => d[k].complete && !a.complete)),
    bodyMisses: fields(["full", "clean"], (k) => count((a, b, d) => d[k].bodyPass && !a.bodyPass)),
    bothReferences: count((r) => r.cleanBody && r.fullBody),
    missedBoth: count((r) => r.cleanBody && r.fullBody && !r.bodyPass),
    input: count((a) => a.input + a.intakeInput),
    againstInput: count((a, b) => b.input + b.intakeInput),
  }
}
export function csv(rows) {
  assert.ok(rows.length)
  const keys = Object.keys(rows[0])
  const output = [keys.join(",")]
  for (const r of rows) {
    assert.deepEqual(Object.keys(r), keys)
    output.push(
      keys
        .map((k) => {
          const x = r[k]
          if (typeof x === "number") assert.ok(Number.isSafeInteger(x) && x >= 0, k)
          else assert.ok(typeof x === "string" && (!x || /^[a-z0-9][a-z0-9. _-]{0,99}$/i.test(x)), k)
          return x
        })
        .join(","),
    )
  }
  return output.join("\n") + "\n"
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const summary = args.includes("--summary")
  const keys = args.filter((v) => v !== "--summary")
  const chosen = keys.length ? keys : published
  assert.equal(new Set(chosen).size, chosen.length)
  const groups = chosen.flatMap((study) => {
    assert.ok(published.includes(study), "Choose from " + published.join(", "))
    return [["qwen", "granite"], ...(large.includes(study) ? [["nine"]] : [])].map((writers) =>
      outcomes(study, writers),
    )
  })
  if (summary)
    console.log(
      JSON.stringify(
        groups.map((rows) => ({
          study: rows[0].study,
          writers: [...new Set(rows.map((r) => r.writer))],
          ...fields(arms, (k) => compare(rows, k)),
        })),
        null,
        2,
      ),
    )
  else process.stdout.write(csv(groups.flat()))
}
