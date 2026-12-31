import test from "node:test"
import assert from "node:assert/strict"
import * as session from "../benchmarks/work/session.mjs"
import { arms } from "../benchmarks/work/protocol.mjs"

test("full history cannot initiate speculative compaction and the stock arms keep every native setting", () => {
  for (const arm of arms)
    assert.deepEqual(session.settings(arm), arm === "full" ? { compaction: { auto: false } } : {})
})
test("unexpected summary inference and a phase transition cannot count as one routing choice", () => {
  const request = { phase: "compose" }
  assert.doesNotThrow(() => session.assertPhase(request, request, "compose", "Save the finished notice."))
  assert.throws(() =>
    session.assertPhase(
      request,
      request,
      "compose",
      "You MUST use this format for your response (you may omit sections that aren't applicable).",
    ),
  )
  assert.throws(() => session.assertPhase(request, request, "route", "Save the finished notice."))
  assert.throws(() => session.assertPhase(request, { ...request }, "compose", "Save the finished notice."))
})

test("the document calibration uses the same full-history exception, including after a write request", async () => {
  const { settings } = await import("../benchmarks/calibration/workspace.mjs")
  const { assertScheduled } = await import("../benchmarks/calibration/trial.mjs")
  for (const arm of arms) assert.deepEqual(settings(arm), session.settings(arm))
  const summary = "You MUST use this format for your response (you may omit sections that aren't applicable)."
  for (const phase of ["history", "write", "queue"])
    assert.throws(() => assertScheduled(phase, summary), /Unscheduled summary/)
  assert.doesNotThrow(() => assertScheduled("compact", summary))
})
