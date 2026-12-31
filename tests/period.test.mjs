import { test } from "node:test"
import assert from "node:assert/strict"
import { displace } from "../benchmarks/period/probe.mjs"

const row = (source, text, role = "tool") => ({
  role,
  status: "active",
  source,
  text,
  kind: role === "tool" ? "evidence" : "prompt",
})
const request = row("a", "Show RNE for February 2025.", "user")
const exclude = { ...row("a", "Omit all other years.", "user"), kind: "prohibition" }
const rows = [
  row("old", "15: RNE | February 2024 | 300"),
  row("old", "18: FQD | February 2024 | 990"),
  row("old", "19: RNE | March 2024 | 111"),
  row("new", "3: RNE | February 2025 | 815"),
]
const summary = rows.map((r) => "- [" + r.source + "] " + JSON.stringify(r.text)).join("\n")
const change = (items, mode = "period") => displace([...items, ...rows], summary, mode)
test("the two variants remove matching rows and change no instructions", () => {
  const a = change([request, exclude])
  const b = change([request, exclude], "neighbor")
  assert.equal(a.removed.length, 1)
  assert.ok(!a.after.includes("300") && a.after.includes("990"))
  assert.ok(b.after.includes("300") && !b.after.includes("990"))
  assert.ok([a, b].every((r) => r.after.includes("815") && r.after.includes("111")))
})
test("only a single active, explicitly restricted period can drive the demonstration", () => {
  for (const instructions of [
    [request],
    [{ ...request, role: "tool" }, exclude],
    [request, { ...exclude, status: "superseded" }],
    [request, { ...exclude, source: "b" }],
    [request, exclude, row("a", "Use February 2024 too.", "user")],
    [request, exclude, row("a", "8: RNE | February 2025 | 819")],
  ]) {
    assert.equal(change(instructions).after, summary)
  }
  for (const mode of ["period", "neighbor"])
    assert.equal(displace([request, exclude, rows[0], rows[3]], summary, mode).after, summary)
})
