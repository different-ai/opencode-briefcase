import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import test from "node:test"
import { book, render, blind, openVotes } from "../benchmarks/work/reviewer.mjs"
import { load, arms } from "../benchmarks/work/protocol.mjs"

const tasks = load("dev")
const inputs = ["qwen", "granite"].map((name) =>
  readFileSync(new URL("../benchmarks/work/results/dev/w0-" + name + ".jsonl", import.meta.url), "utf8")
    .trimEnd()
    .split("\n")
    .map((s) => JSON.parse(s)),
)
const data = () => book(tasks, inputs)
test("review starts with actual validated documents, including failures and source material", () => {
  const set = data()
  assert.equal(set.length, 12)
  for (const [i, item] of set.entries()) {
    const source = tasks[i % 6]
    assert.equal(item.id, source.id)
    assert.ok(item.brief.includes(source.late))
    assert.equal(item.sources.find((f) => f.path === "record.txt").text, source.record)
    assert.deepEqual(Object.keys(item.copies), arms)
    for (const arm of arms) {
      const row = inputs[Math.floor(i / 6)].find((r) => r.id === item.id && r.arm === arm)
      assert.equal(item.copies[arm].body, row.answer)
      assert.equal(item.copies[arm].repairs, row.score.repairs)
    }
  }
  const changed = structuredClone(inputs)
  changed[0][0].answer += "post-processed"
  assert.throws(() => book(tasks, changed))
  assert.throws(() => book(tasks, [inputs[0], inputs[0]]))
})
test("blinding removes the identifiers, scoring key, queue and method metadata with balanced sides", () => {
  const set = data()
  const { sheet, key } = blind(set)
  assert.equal(sheet.items.length, 12)
  for (const writer of ["qwen-local", "granite-local"]) {
    const cases = key.pairs.filter((p) => p.writer === writer)
    assert.equal(cases.length, 6)
    assert.equal(cases.filter((p) => p.left === "briefcase").length, 3)
  }
  for (const [i, item] of sheet.items.entries()) {
    assert.deepEqual(Object.keys(item).sort(), ["a", "b", "brief", "sources", "title"])
    const { id, writer, left } = key.pairs[i]
    const original = set.find((r) => r.id === id && r.writer === writer)
    assert.equal(item.a, original.copies[left].body)
    assert.equal(item.b, original.copies[left === "briefcase" ? "opencode" : "briefcase"].body)
  }
  assert.ok(!render(sheet).includes('"pairs":'))
})
test("review exports fail closed on partial results, unexpected values, mismatched or duplicate packets", () => {
  const set = data()
  const { sheet, key } = blind(set)
  const ballots = sheet.items.map(() => ({ a: "light", b: "revise", pick: "a" }))
  const votes = { stamp: sheet.stamp, ballots }
  const r = openVotes(set, key, votes)
  assert.deepEqual(r.preference, { briefcase: 6, opencode: 6, tie: 0 })
  assert.equal(r.bothNeedRevisions, 0)
  assert.equal(r.ratings.briefcase.light, 6)
  assert.equal(r.ratings.opencode.revise, 6)
  assert.throws(() => openVotes(set, key, { ...votes, stamp: "invalid" }))
  assert.throws(() => openVotes(set, key, { ...votes, ballots: ballots.slice(1) }))
  const flipped = structuredClone(key)
  flipped.pairs[0].left = key.pairs[0].left === "opencode" ? "briefcase" : "opencode"
  assert.throws(() => openVotes(set, flipped, votes))
  const repeated = structuredClone(key)
  repeated.pairs[1] = repeated.pairs[0]
  assert.throws(() => openVotes(set, repeated, votes))
  votes.ballots[5].pick = "invalid"
  assert.throws(() => openVotes(set, key, votes))
})
test("document text stays literal and can never close the data element", () => {
  const unusual = "</script><img src=x onerror=alert(1)>\u2028"
  const sheet = { items: [{ a: unusual, b: "**Two** & three" }] }
  const html = render(sheet)
  assert.ok(!html.includes(unusual))
  const raw = html.match(/<script type="application\/json" id="packet">([\s\S]+?)<\/script>/)[1]
  assert.deepEqual(JSON.parse(raw), sheet)
  assert.ok(!/innerHTML|\bfetch\(|localStorage/.test(html))
})
