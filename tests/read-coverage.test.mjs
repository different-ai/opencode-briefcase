import assert from "node:assert/strict"
import { test } from "node:test"
import { compact, readCoverage, render } from "opencode-briefcase/core"

const first = {
  role: "user",
  id: "user",
  text: "Prepare the chart from the approved file. Keep the earlier rates separate.",
}
const tool = (id, text) => ({ role: "tool", id, text })
const packet = (...turns) => {
  const result = compact([first, ...turns])
  assert.ok(result.ok)
  return result.state
}
const prior = tool(
  "secretOne",
  "Read file confidential.csv, lines 1-12\n1: code,rate\n4: A,1.8\n8: Y,1.4\n14: Z,1.1",
)
const next = tool("secretTwo", "Read file confidential.csv, lines 4-9\n4: A,1.5\n8: Y,1.4")

test("show exact numbering gaps and overlapping differences without relabeling either read", () => {
  const state = packet(prior, next)
  const initial = render(state)
  const result = readCoverage(state)
  assert.deepEqual(result, {
    version: 1,
    status: "ok",
    reads: [
      {
        index: 2,
        range: [1, 12],
        retained: [
          [1, 1],
          [4, 4],
          [8, 8],
        ],
        missing: [
          [2, 3],
          [5, 7],
          [9, 12],
        ],
        differing: [4],
        unplaced: 1,
      },
      {
        index: 7,
        range: [4, 9],
        retained: [
          [4, 4],
          [8, 8],
        ],
        missing: [
          [5, 7],
          [9, 9],
        ],
        differing: [4],
        unplaced: 0,
      },
    ],
  })
  assert.doesNotMatch(JSON.stringify(result), /confidential|secret|A,|Y,|csv|approved/)
  for (const read of result.reads) assert.equal(state.items[read.index].status, "active")
  assert.equal(render(state), initial)
})
test("independent paths, unnumbered text and a malformed range do not become row matches", () => {
  const state = packet(
    prior,
    tool("different", next.text.replace("confidential.csv", "backup/confidential.csv")),
    tool("backup", "Read file Y.txt, lines 2-1\n2: x"),
    tool("other", "4: fake"),
    { role: "assistant", id: "claim", text: next.text },
  )
  const r = readCoverage(state)
  assert.equal(r.reads.length, 3)
  assert.ok(r.reads.every((x) => x.differing.length === 0))
  assert.equal(r.reads[2].range, null)
  assert.equal(r.reads[2].unplaced, 1)
  assert.deepEqual(readCoverage({ ...state, items: [] }), { version: 1, status: "invalid" })
  assert.deepEqual(readCoverage(undefined), { version: 1, status: "invalid" })
  assert.deepEqual(readCoverage(packet(tool("a", "Not a numbered response"))).reads, [])
})
test("a large declared range costs space proportional to the excerpts, even across checkpoints", () => {
  const x = packet(
    tool("s", "Read file packet.csv, lines 1-9000000000000\n1: Rate\n2: A,1.5\n9000000000000: end"),
  )
  assert.deepEqual(readCoverage(x).reads[0].missing, [[3, 8999999999999]])
  const y = compact([tool("other", "Read file packet.csv, lines 1-2\n1: Rate\n2: A,1.4")], { previous: x })
  assert.ok(y.ok)
  const report = readCoverage(y.state)
  assert.deepEqual(
    report.reads.map((r) => r.differing),
    [[2], [2]],
  )
  assert.deepEqual(report.reads[1].retained, [[1, 2]])
  assert.deepEqual(report.reads[1].missing, [])
})
