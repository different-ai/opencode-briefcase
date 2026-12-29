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

const experimental = (turns, options) => compact(turns, { ...options, grouped: true })
test("group nearby clauses by their real message and preserve validation and exact bytes", () => {
  const history = [
    user("intro", "Draft the alert. Keep the title. Do not name the client."),
    read("a", "anterior.txt", ["Earlier plan."]),
    read("b", "bulletin.txt", ["Proposed arrival."]),
    read("c", "current.txt", ["Arrive at 15:30."]),
    user("revision", "Use the revised bulletin. Retain the signatory. Cite C-1."),
    user("decision", "Hold the alert for my review. Do not release it."),
  ]
  const result = experimental(history)
  assert.equal(result.state.grouped, true)
  assert.equal(result.summary.split("\n").filter((line) => line.includes("[intro")).length, 1)
  assert.ok(result.summary.indexOf("Keep the title.") < result.summary.indexOf("Cite C-1."))
  assert.ok(result.summary.includes("Do not release it."))
  assert.equal(estimate(result.summary), result.diagnostics.outputTokens)
  assert.ok(!validate({ ...result.state, grouped: undefined }))
  const retry = experimental([user("end", "Add a contact name.")], { previous: result.state })
  assert.ok(retry.ok && validate(retry.state))
  for (const budget of [100, 160, 190, 230, 307, 400]) {
    const x = experimental(history, { targetTokens: budget })
    if (x.ok) {
      assert.ok(x.diagnostics.outputTokens <= budget)
      assert.equal(x.diagnostics.outputTokens, estimate(x.summary))
      assert.ok(x.summary.includes("Hold the alert for my review."))
    } else assert.equal(x.diagnostics.fallback, "overflow")
  }
})
test("recognize affirmative file supersession, including the prior checkpoint, without dropping old details", () => {
  const before = experimental([
    user("from", "Prepare an update."),
    read("d", "memo.txt", ["Title to retain", "Obsolete count 129"]),
    read("e", "unrelated.txt", ["Same count 129"]),
  ])
  const r = experimental(
    [user("new", "signed.pdf supersedes memo.txt for counts."), read("f", "signed.pdf", ["Count 130"])],
    { previous: before.state },
  )
  assert.ok(r.state.items.filter((i) => i.source === "d").every((i) => i.status === "review"))
  assert.ok(r.state.items.filter((i) => i.source === "e").every((i) => i.status === "active"))
  assert.ok(r.summary.includes("Title to retain") && r.summary.includes("Count 130"))
  assert.ok(before.state.items.every((i) => i.status === "active"))
})
test("a hypothetical, negative or third-party supersession never changes file authority", () => {
  for (const [role, text] of [
    ["user", "If the invoice supersedes cost.csv, call me."],
    ["user", "It supersedes cost.csv only if signed."],
    ["user", "The new issue does not replace cost.csv."],
    ["tool", "It supersedes cost.csv."],
    ["assistant", "It supersedes cost.csv for figures."],
  ]) {
    const r = experimental([
      user("q", "Check the invoice."),
      read("one", "cost.csv", ["USD 1.55"]),
      { role, id: "comment", text },
    ])
    assert.ok(r.state.items.every((i) => i.status === "active"))
  }
})
test("an ambiguous basename does not retire one of two different sources", () => {
  const r = experimental([
    user("q", "Draft a letter."),
    read("a", "north/old.txt", ["A"]),
    read("b", "south/old.txt", ["B"]),
    user("update", "It supersedes old.txt for figures."),
  ])
  assert.ok(r.state.items.every((i) => i.status === "active"))
})

test("the selected multi-file default keeps the kind of each clause on its own line", () => {
  const history = [
    user("start", "Prepare the bulletin. Never include trial figures."),
    read("old", "source.txt", ["Retain the public title", "Forecast 12.5"]),
    read("extra", "constraints.txt", ["Separate memo"]),
    user("change", "signed.txt supersedes source.txt for figures."),
    read("new", "signed.txt", ["Forecast 17.5"]),
  ]
  const result = compact(history)
  assert.ok(result.ok)
  assert.equal(result.state.grouped, undefined)
  assert.equal(result.summary.split("\n").filter((line) => line.startsWith("- [start · ")).length, 2)
  assert.match(result.summary, /start · prohibition\] "Never include trial figures\."/)
  assert.ok(result.state.items.filter((i) => i.source === "old").every((i) => i.status === "active"))
  assert.deepEqual(compact(history, { grouped: false }).state, result.state)
  const preview = compact(history, { grouped: true })
  assert.ok(preview.state.grouped)
  assert.ok(preview.state.items.some((i) => i.source === "old" && i.status === "review"))
  const restored = compact([user("next", "Add a line about delivery.")], { previous: preview.state })
  assert.ok(restored.ok && validate(restored.state))
  assert.equal(restored.state.grouped, undefined)
  assert.match(restored.summary, /Retain the public title/)
})
