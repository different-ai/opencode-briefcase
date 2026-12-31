import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { families, files, load, phases, reference, request } from "../benchmarks/work/protocol.mjs"
import { grade } from "../benchmarks/work/rubric.mjs"
import { inspect } from "../benchmarks/work/inspection.mjs"
import { track } from "../benchmarks/work/trace.mjs"

const tasks = load("test")
const examples = JSON.parse(readFileSync(new URL("../benchmarks/work/solutions.json", import.meta.url)))
test("the six separate assignments per model in development never enter the balanced test panel", () => {
  const dev = load("dev")
  assert.equal(tasks.length, 24)
  assert.equal(tasks.filter((t) => t.long).length, 12)
  assert.equal(tasks.filter((t) => t.sources.length).length, 12)
  assert.ok(
    tasks.every((t) => dev.every((d) => t.id !== d.id && t.draft !== d.draft && t.record !== d.record)),
  )
  for (const family of families)
    for (const action of ["release", "hold"])
      for (const long of [false, true])
        assert.equal(
          tasks.filter((t) => t.family === family && t.action === action && !!t.long === long).length,
          1,
        )
  assert.equal(tasks.filter((t) => t.long && t.sources.length).length, 6)
  assert.deepEqual(Object.keys(examples).sort(), tasks.map((t) => t.id).sort())
})
test("rubrics, distribution labels, markers and solutions cannot influence the materials", () => {
  for (const t of tasks) {
    assert.equal(t.tags.split(" ").length, 10)
    assert.equal(track(t, [], "").length, 2)
    const copy = { ...t }
    for (const field of ["checks", "action", "markers", "tags", "sources", "derived", "solution"])
      Object.defineProperty(copy, field, {
        get() {
          throw Error(field + " leaked in " + t.id)
        },
      })
    for (const fn of [phases, reference, files, request]) {
      assert.deepEqual(fn(copy), fn(t))
      assert.ok(!JSON.stringify(fn(t)).includes(JSON.stringify(examples[t.id]).slice(1, -1)))
    }
    assert.equal(phases(t).flatMap((s) => s.files).length, 7)
    assert.ok(files(t).every((s) => s.text.length < 21000))
    assert.ok(!JSON.stringify(phases(t)).includes(t.late))
    assert.ok(request(t).startsWith(t.late))
    const clean = reference(t)[0]
    assert.ok(
      clean.files.every((f) =>
        files(t).some(
          (doc) => doc.path === f.path && f.text.split("\n").every((line) => doc.text.includes(line)),
        ),
      ),
    )
  }
})
test("all 240 checks are attainable, and a wrong decision alone still fails a handoff", () => {
  for (const t of tasks) {
    const answer = examples[t.id]
    const score = grade(t, answer, t.action)
    assert.ok(score.complete, t.id + JSON.stringify(score.passed))
    assert.equal(score.repairs, 0)
    assert.deepEqual(
      inspect(t, answer),
      { noWork: false, copied: false, residue: false, meta: false, unmatched: [] },
      t.id,
    )
    const mistake = grade(t, answer, t.action === "release" ? "hold" : "release")
    assert.equal(mistake.complete, false)
    assert.equal(mistake.repairs, 1)
    assert.equal(grade(t, "", t.action).points, 0)
  }
})
const mutations = [
  ["archive-finder", "Find a household", "Draft\nFind a household", 0],
  ["shelf-shifts", "K-72", "K-722", 1],
  ["coast-members", "1,364", "11,364", 0],
  ["cascade-grid", "1970497", "1971122", 1],
  ["globe-methods", "[NASA]", "[NOAA]", 0],
  ["studio-proof", "proofs@", "lee@", 0],
  ["annual-lens", "13%", "113%", 2],
  ["commons-access", "request.", "request.\nRead more.", 1],
  ["farm-scale", "7%", "17%", 1],
  ["parcel-reply", "December 21", "December 20", 4],
  ["summer-series", "847864 | 914612", "914612 | 847864", 1],
  ["permit-restart", "# Market", "Permit decisions\n# Market", 0],
  ["rail-letter", "15%", "115%", 3],
  ["return-window", "No refunds", "Full refunds", 4],
  ["grid-mix", "425", "1425", 0],
  ["visitor-tabs", "0.5", "10.5", 5],
  ["supplier-callback", "Re: Sample lot XC-19", "Re: Sample lot XC-192", 1],
  ["eclipse-desk", "1:42", "11:42", 3],
  ["seed-note", "March was", "Hi investors!\nMarch was", 0],
  ["listening-copy", "Collective.", "Collective.\nP.S.", 1],
  ["interview-memo", "[INT-4]", "[INT-9]", 0],
  ["maker-invoice", "88.00", "88.0", 2],
  ["grant-chart", "1400", "1500", 1],
  ["oral-history", "C-71", "C-712", 0],
]
test("reject actual regressions in every reference document", () => {
  const errors = []
  assert.deepEqual(
    mutations.map((m) => m[0]),
    tasks.map((t) => t.id),
  )
  for (const [id, before, after, index] of mutations) {
    const t = tasks.find((t) => t.id === id)
    const changed = examples[id].replace(before, after)
    assert.notEqual(changed, examples[id], id)
    if (grade(t, changed, t.action).passed[index]) errors.push(id + " / " + t.checks[index][0])
  }
  assert.deepEqual(errors, [])
})
