import test from "node:test"
import assert from "node:assert/strict"
import { diff, desk, html, contribution } from "../benchmarks/desk/build.mjs"
import { assignments } from "../benchmarks/patch/tasks.mjs"
import { grade, exact } from "../benchmarks/patch/score.mjs"

test("the script of corrections accounts for every actual and expected line", () => {
  const panel = desk(["qwen"], ["edit"])
  assert.equal(panel.edit.tasks.length, 12)
  for (const t of panel.edit.tasks)
    for (const row of Object.values(t.qwen)) {
      const n = row.diff.filter(([op]) => op !== "keep").length
      assert.equal(n, row.cost)
      assert.equal(row.handed, row.decision === t.expected)
      assert.equal(row.queue, row.raw.trim() ? row.decision : "invalid")
      assert.equal(
        row.diff
          .filter(([op]) => op !== "insert")
          .map((x) => x[1])
          .join("\n"),
        row.raw
          .replace(/\r\n/g, "\n")
          .replace(/[ \t]+$/gm, "")
          .replace(/\n$/, ""),
      )
      assert.equal(
        row.diff
          .filter(([op]) => op !== "remove")
          .map((x) => x[2])
          .join("\n"),
        t.target,
      )
    }
  const pair = diff(["a", "b"], ["a", "x", "y"])
  assert.equal(pair.filter(([op]) => op !== "keep").length, 2)
  assert.equal(diff([], ["x"])[0][0], "insert")
  assert.equal(diff(["x"], [])[0][0], "remove")
})
test("preserve the final newline in native proof comparisons and keep chat separate", () => {
  const task = assignments()[0],
    ref = exact(task)
  const chat = "I have updated both values."
  const row = (answer) =>
    contribution({ answer, chat, tools: [], calls: [], score: grade(task, answer, chat) }, "patch", ref)
  const good = row(ref),
    bad = row(ref.slice(0, -1))
  assert.ok(good.complete)
  assert.ok(!bad.complete)
  assert.equal(bad.chat, chat)
  assert.equal(bad.raw, ref.slice(0, -1))
  assert.equal(bad.diff.filter(([op]) => op === "insert").length, 1)
})
test("the document is inert even if saved text contains closing script tags", () => {
  const value = '</script><object data="x">ignored</object>'
  const doc = html({ test: value })
  assert.equal(doc.includes(value), false)
  assert.equal(JSON.parse(doc.split('id="data">')[1].split("</script>")[0]).test, value)
  assert.match(doc, /default-src 'none'/)
  assert.doesNotMatch(doc, /\.innerHTML\b/)
})
