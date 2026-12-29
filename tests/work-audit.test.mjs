import assert from "node:assert/strict"
import test from "node:test"
import { figures, checklist, differences, breakdown } from "../benchmarks/work/audit.mjs"
import { grade } from "../benchmarks/work/rubric.mjs"
import { arms, load } from "../benchmarks/work/protocol.mjs"

const grid = load("dev").find((t) => t.id === "milling-chart")
test("prompted workbook format and usable numbers are separately measurable", () => {
  const csv = "Month,Budget,Actual\nJanuary,430,437\nFebruary,455,443\nMarch,488,467"
  const result = grade(grid, csv, "release")
  assert.equal(result.chartable, false)
  assert.deepEqual(figures(grid, csv), { rows: 3, correct: 3, wrong: 0, absent: 0, conflict: 0 })
  const bad = csv
    .replace("455,443", "443,455")
    .replace("March,488,467", "March,488")
    .concat("\nJanuary,430,454")
  assert.deepEqual(figures(grid, bad), { rows: 3, correct: 0, wrong: 1, absent: 1, conflict: 1 })
  assert.equal(
    figures(grid, "### Results\n| January | 430 | 437 |\nFebruary\t455\t443\nMarch  488  467").correct,
    3,
  )
  assert.equal(figures(grid, "Not enough information on March 488 467.").absent, 3)
  assert.equal(figures(load("dev")[0], "").rows, 0)
})
test("count reference-aligned misses separately from failures common to every condition", () => {
  const source = [{ id: "i", tags: "edits facts task exclude source facts task edits format style" }]
  const row = (passed, repairs) => ({
    id: "i",
    score: { passed: [...passed].map((c) => c === "1"), repairs, substantive: 6, complete: false },
  })
  const current = row("1100001010", 6),
    clean = row("1111111011", 1),
    full = row("1011100011", 4)
  const result = checklist(source, [current], [clean], [full])
  assert.equal(result.substantive.n, 8)
  assert.equal(result.substantive.hits, 3)
  assert.equal(result.substantive.bothReferences, 4)
  assert.equal(result.substantive.lostFromBoth, 3)
  assert.equal(result.substantive.allMiss, 1)
  assert.equal(result.tags.facts.n, 2)
  assert.equal(result.tags.facts.hits, 1)
  assert.equal(result.tags.format.hits, 1)
  assert.deepEqual(differences([current], [full]), { wins: 0, ties: 0, losses: 1, repairsSaved: -2 })
  assert.throws(() => checklist(source, [{ ...current, id: "other" }], [clean], [full]))
})
test("report every reference-only and single-method success on the actual assignment", () => {
  const task = load("test")[0]
  const rows = Object.fromEntries(
    arms.map((arm) => {
      const pass = ["clean", "full", "briefcase"].includes(arm)
      return [
        arm,
        [
          {
            id: task.id,
            arm,
            answer: "",
            calls: [{ model: "same" }],
            score: {
              complete: pass,
              substantive: pass ? 8 : 7,
              passed: Array(10).fill(pass),
              repairs: pass ? 0 : 1,
            },
          },
        ],
      ]
    }),
  )
  const result = breakdown([task], [rows])
  const item = result.opencode
  assert.equal(item.lostHandoffs.both.length, 1)
  assert.equal(item.lostContent.full.length, 1)
  assert.equal(item.moreRepairs.length, 1)
  assert.equal(result.briefcase.lostHandoffs.clean.length, 0)
  assert.equal(item.moreRepairs[0], "same/" + task.id)
})
