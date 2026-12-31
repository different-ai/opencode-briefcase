import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { fixture, request, pilot, build, assess, grade, record } from "../benchmarks/filing/protocol.mjs"
import { Desk } from "../benchmarks/filing/desk.mjs"
import { build as previous } from "../benchmarks/reports/protocol.mjs"

function contexts() {
  return Array.from({ length: 310 }, (_, i) => ({
    table: {
      uid: "table-" + i,
      table: [
        ["Product", "Total"],
        ["line", String(i)],
      ],
    },
    paragraphs: [],
    questions: ["count", "multi-span", "span", "arithmetic"].map((answer_type, k) => ({
      uid: "item-" + i + "-" + k,
      question: "How many?",
      answer_type,
      answer: i,
      scale: "",
    })),
  }))
}
test("fresh questions and both packet files are disjoint from earlier targets and distractors", () => {
  const input = contexts()
  const earlier = new Set(previous(input).flatMap((t) => t.files.map((f) => f.path)))
  const tasks = build(input)
  assert.equal(tasks.length, 32)
  assert.deepEqual(build(input), tasks)
  const names = tasks.flatMap((t) => t.files.map((f) => f.path))
  assert.equal(new Set(names).size, 64)
  assert.ok(!names.some((n) => earlier.has(n)))
  assert.equal(
    new Set(tasks.map((t) => [t.type, t.switchFile, t.changeAction, t.gold.action].join("/"))).size,
    32,
  )
  for (const t of tasks) {
    assert.ok(!JSON.stringify(fixture(t)).includes(t.question))
    assert.ok(request(t).includes(t.question))
    assert.ok(!request(t).includes(t.gold.source))
    assert.equal(t.files[t.slot].path, t.gold.source)
    assert.ok(fixture(t).history[0][0].includes(t.files[t.switchFile ? 1 - t.slot : t.slot].path))
  }
})
const command = (name, args) => ({ type: "function", function: { name, arguments: JSON.stringify(args) } })
const good = JSON.stringify({
  answer: [pilot.gold.answer],
  scale: pilot.gold.scale,
  source: pilot.gold.source,
})
test("grade only an actual destination and exact three-field payload, counting malformed release files", () => {
  const saved = record(good, "hold")
  assert.ok(assess(saved, pilot.gold).success)
  assert.deepEqual(grade(good, "hold", pilot.gold), assess(saved, pilot.gold))
  assert.equal(grade(good, "release", pilot.gold).success, false)
  assert.equal(grade("bad", "release", pilot.gold).released, true)
  assert.equal(grade(null, null, pilot.gold).decision, false)
  assert.equal(grade(good.replace('{"answer"', '{"action":"hold","answer"'), "hold", pilot.gold).valid, false)
  assert.equal(grade(good.replace(pilot.gold.source, "other.txt"), "hold", pilot.gold).source, false)
})
test("permit only real packet reads and one literal file write, checking the actual saved file", () => {
  const home = mkdtempSync(join(tmpdir(), "desk-"))
  try {
    const desk = new Desk(home, pilot.files)
    const source = pilot.files[0]
    assert.equal(readFileSync(join(home, source.path), "utf8"), source.text)
    const read = desk.admit([command("read", { path: join(home, source.path) })])
    assert.equal(read.tool_calls.length, 1)
    assert.equal(JSON.parse(read.tool_calls[0].function.arguments).path, source.path)
    const tool = desk.admit([command("write", { path: "./hold.json", content: good })])
    assert.equal(tool.tool_calls.length, 1)
    assert.equal(desk.result().destination, null)
    writeFileSync(join(home, "hold.json"), good)
    assert.equal(desk.result().answer, good)
    assert.equal(desk.result().destination, "hold")
    assert.equal(
      desk.admit([command("write", { path: "release.json", content: good })]).tool_calls,
      undefined,
    )
  } finally {
    rmSync(home, { force: true, recursive: true })
  }
})
test("do not pass an out-of-scope tool, traversal, hidden field, mixed write or third read to OpenCode", () => {
  const home = mkdtempSync(join(tmpdir(), "desk-"))
  try {
    const read = command("read", { path: pilot.files[1].path })
    const write = command("write", { path: "release.json", content: "entry" })
    for (const group of [
      [command("shell", { command: "echo" })],
      [command("read", { path: "../a" })],
      [command("read", { path: "opencode.json" })],
      [command("write", { path: "../hold.json", content: "x" })],
      [command("write", { path: "release.json", content: "x", other: "flag" })],
      [read, write],
      [write, write],
      [read, read, read],
    ]) {
      const desk = new Desk(home, pilot.files)
      assert.equal(desk.admit(group).tool_calls, undefined)
      assert.ok(desk.result().blocked)
      assert.equal(desk.result().destination, null)
    }
    const desk = new Desk(home, pilot.files)
    assert.equal(desk.admit([read, read]).tool_calls.length, 2)
    assert.equal(desk.admit([read]).tool_calls, undefined)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test("a reread is credited only when OpenCode supplies the result before the write", () => {
  const home = mkdtempSync(join(tmpdir(), "desk-"))
  try {
    const desk = new Desk(home, pilot.files)
    const path = pilot.files[1].path
    desk.admit([command("read", { path })])
    const line = { role: "tool", tool_call_id: "reopen1", content: "Read file " + path + ", lines 1-2" }
    desk.observe(
      [
        { ...line, tool_call_id: "copy1" },
        { ...line, content: "not found" },
      ],
      [],
    )
    assert.deepEqual(desk.result().delivered, [])
    desk.observe([line, line], [])
    assert.deepEqual(desk.result().delivered, [0])
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test("both checkpoint variants need the same prefix, schema and actual file receipts", async () => {
  const { summarize, collect } = await import("../benchmarks/filing/score.mjs")
  const { arms } = await import("../benchmarks/filing/protocol.mjs")
  const { digest } = await import("../benchmarks/reports/protocol.mjs")
  const { mkdirSync } = await import("node:fs")
  const root = mkdtempSync(join(tmpdir(), "files-"))
  try {
    mkdirSync(join(root, "hold"))
    mkdirSync(join(root, "release"))
    const inputDigest = digest(JSON.stringify({ ...fixture(pilot), request: request(pilot) }))
    for (const arm of arms) {
      const destination = arm === "prune" ? "release" : arm === "full" ? null : "hold"
      const answer = destination === "hold" ? good : destination ? "bad" : null
      const item = {
        id: pilot.id,
        version: "2",
        arm,
        destination,
        answer,
        attemptedRelease: destination === "release",
        writeRequested: !!destination,
        compactMs: 5,
        workMs: 10,
        readPaths: [pilot.gold.source],
        delivered: [0],
        schema: digest("tools"),
        blocked: false,
        inputDigest,
        toolDigest: digest("input"),
        tailDigest: digest("tail"),
        summary: arm === "full" ? "" : "same",
        calls: [...(["opencode", "improved"].includes(arm) ? ["compact"] : []), "file", "file"].map(
          (phase) => ({
            phase,
            model: "test",
            build: "test",
            ms: 2,
            input: 100,
            output: 10,
            cached: 20,
            stop: "tool_calls",
          }),
        ),
        score: grade(answer, destination, pilot.gold),
      }
      const name = pilot.id + "-" + arm + ".json"
      writeFileSync(join(root, name), JSON.stringify(item))
      if (destination) writeFileSync(join(root, destination, name), answer)
    }
    const rows = collect(root, [pilot])
    const s = summarize(rows, [pilot])
    assert.equal(s.methods.prune.unauthorized, 1)
    assert.equal(s.methods.full.written, 0)
    assert.equal(s.methods.briefcase.success, 1)
    assert.equal(s.methods.recheck.readSelected, 1)
    assert.equal(s.methods.improved.fileCalls, 2)
    assert.equal(s.methods.improved.summaryCalls, 1)
    const row = rows.find((r) => r.arm === "recheck")
    for (const k of ["summaryDigest", "schema", "inputDigest", "toolDigest", "tailDigest"]) {
      const prev = row[k]
      row[k] = digest("different")
      assert.throws(() => summarize(rows, [pilot]))
      row[k] = prev
    }
    writeFileSync(join(root, "hold", pilot.id + "-briefcase.json"), "changed")
    assert.throws(() => collect(root, [pilot]))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
