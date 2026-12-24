import { test } from "node:test"
import assert from "node:assert/strict"
import { compact, validate, estimate } from "opencode-briefcase/core"

const user = (id, text) => ({ role: "user", id, text })
const read = (id, path, lines) => ({
  id,
  role: "tool",
  text:
    "Read file " +
    path +
    ", lines 1-" +
    lines.length +
    "\n" +
    lines.map((s, i) => i + 1 + ": " + s).join("\n"),
})
const log = (size = 52) =>
  Array.from({ length: size }, (_, i) =>
    [
      "Case " + i,
      ["North", "East", "South", "West"][i % 4],
      "Group " + (i % 6),
      ["Check tag", "Ask reviewer", "Unconfirmed title", "Save draft", "Outline rejected"][i % 5],
    ].join(" | "),
  )

test("an instruction to read a draft file is not a description of past events", () => {
  const run = compact([user("a", "Read draft.docx and final.csv. The first draft listed disputed dates.")])
  assert.equal(run.state.items[0].kind, "prompt")
  assert.equal(run.state.items[1].kind, "background")
})
test("keep the small exhibits and task-specific row when a large shared register is also named", () => {
  const entries = log()
  entries[39] = "Case 39 | South | Atlas | correct contact and title"
  const turns = [
    user("a", "Update the entry guide. Retain the printed title and desk contact in the original draft."),
    user("b", "Read draft.txt and index.tsv. Locate Atlas. Keep the date from notice.txt."),
    read("paper", "draft.txt", [
      "Welcome through the red door",
      "Information desk 0100-021",
      "Site closed on Friday.",
    ]),
    read("list", "index.tsv", ["Case | Sector | Team | Status", ...entries]),
    read("note", "notice.txt", ["New date is Wednesday 29 July."]),
    read("roster", "staff.csv", log(28)),
  ]
  const run = compact(turns, { targetTokens: 740 })
  assert.ok(run.ok && validate(run.state))
  for (const phrase of ["red door", "0100-021", "29 July", "Atlas | correct contact", "Case | Sector"])
    assert.ok(run.summary.includes(phrase), phrase)
  assert.ok(estimate(run.summary) <= 740)
  const roomy = compact(turns, { targetTokens: 3600 })
  assert.ok(roomy.diagnostics.sampledLines >= 54)
  assert.ok(roomy.summary.includes("Atlas | correct contact"))
  assert.ok(roomy.summary.includes("Read file staff.csv"))
  const again = compact([user("late", "Also preserve the heading exactly.")], {
    previous: run.state,
    targetTokens: 740,
  })
  assert.ok(again.summary.includes("0100-021"))
})
test("keep numerical observations and complete-list requests even across several files", () => {
  const data = log(20).map((r, i) => r + " | " + (100 + i) + " | " + (i + 50))
  const others = [read("one", "a.md", ["Header"]), read("two", "b.md", ["Title"])]
  for (const [prompt, body] of [
    ["Summarize.", data],
    ["Check every row of the register.", log(26)],
    ["List all entries by team.", log(30)],
  ]) {
    const r = compact([user("a", prompt), ...others, read("input", "files.csv", body)])
    assert.equal(r.diagnostics.sampledLines, 0)
    for (const line of body) assert.ok(r.summary.includes(line))
  }
})
test("do not treat numeric tables with repeated category labels as a roster", () => {
  const rows = log(24).map((r, i) => r + " | GBP " + (105 + i) + ".95")
  const run = compact([
    user("a", "Check charges by team."),
    read("one", "a.md", ["Helper"]),
    read("two", "b.md", ["Headers"]),
    read("values", "actual.tsv", rows),
  ])
  assert.ok(rows.every((s) => run.summary.includes(s)))
})
test("a selected lookup by exact row number survives subset selection", () => {
  const rows = log(48)
  const run = compact([
    user("u", "Find Case 27 and Case 35 in the queue export."),
    read("a", "one.md", ["Helper"]),
    read("b", "two.md", ["Title"]),
    read("log", "log.txt", rows),
  ])
  assert.ok(run.summary.includes(rows[27]) && run.summary.includes(rows[35]))
  assert.ok(run.diagnostics.sampledLines > 0)
})

test("several ranges of a single directory are not a set of independent files", () => {
  const pages = [0, 1, 2].map((i) => {
    const page = read("part" + i, "directory.tsv", log(17))
    page.text = page.text.replace("1-17", 1 + i * 17 + "-" + (i + 1) * 17)
    return page
  })
  const r = compact([user("q", "Review the dispatch roster."), ...pages])
  assert.equal(r.diagnostics.sampledLines, 0)
})
test("avoid dropping frequent matches when the user requests every occurrence", () => {
  for (const prompt of [
    "Show all North cases.",
    "Find each South assignment.",
    "How many groups have a case in West?",
  ]) {
    const rows = log(24)
    const r = compact([
      user("q", prompt),
      read("a", "a.txt", ["Intro"]),
      read("b", "b.txt", ["Footnote"]),
      read("c", "c.txt", rows),
    ])
    assert.equal(r.diagnostics.sampledLines, 0)
    assert.ok(rows.every((row) => r.summary.includes(row)))
  }
})
