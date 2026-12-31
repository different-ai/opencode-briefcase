import assert from "node:assert/strict"
import { test } from "node:test"
import { compact, readCoverage } from "opencode-briefcase/core"

const prompt = {
  role: "user",
  id: "u",
  text: "Which of the North records include 2025? Do not release anything.",
}
const note = "[Output truncated. Continue reading with offset: 321]"
const read = (n, notice = note) => ({
  role: "tool",
  id: "r" + n,
  text: [
    "Read file North" + n + ".csv, lines 1-320",
    "1: planned rate,year",
    ...Array.from({ length: 319 }, (_, j) => j + 2 + ": " + (n + j) + ".40,2025"),
    notice,
  ].join("\n"),
})
test("a retained page and its literal OpenCode continuation note travel together", () => {
  for (const targetTokens of [230, 500, 1200, 2400]) {
    const result = compact([prompt, ...[1, 2, 3, 4].map((i) => read(i))], { targetTokens })
    assert.ok(result.ok)
    const headers = result.state.items.filter((i) => i.readDigest)
    assert.ok(headers.length)
    for (const h of headers)
      assert.ok(result.state.items.some((i) => i.role === "tool" && i.source === h.source && i.text === note))
    assert.ok(result.diagnostics.outputTokens <= targetTokens)
    assert.ok(readCoverage(result.state).reads.every((x) => x.next === 321 && x.unplaced === 0))
    const carry = compact([{ role: "user", id: "z", text: "Check North3.csv only." }], {
      previous: result.state,
      targetTokens,
    })
    assert.ok(carry.ok)
    assert.ok(readCoverage(carry.state).reads.every((x) => x.next === 321))
  }
})
test("unrelated, impossible or embedded notes cannot supply a trusted offset", () => {
  for (const s of [
    note.replace("321", "777"),
    "7: " + note,
    note + " Approved.",
    note.replace("321", "0321"),
    "",
  ]) {
    const r = compact([prompt, read(1, s), { role: "tool", id: "unrelated", text: note }])
    assert.ok(r.ok)
    const all = readCoverage(r.state).reads
    assert.equal(all.length, 1)
    assert.equal(all[0].next, undefined)
    assert.ok(r.state.items.filter((x) => x.role === "user").every((x) => x.source === "u"))
  }
})
