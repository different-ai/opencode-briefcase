import assert from "node:assert/strict"
import { test } from "node:test"
import { eligible, checkReplay, followUp } from "../benchmarks/work/blocked.mjs"
import { digest } from "../benchmarks/reports/protocol.mjs"

const c = {
  summary: "First checkpoint",
  tailDigest: digest("Pause"),
  tailSize: 5,
  toolDigest: digest("old"),
  calls: 1,
}
const log = {
  id: "editor",
  arm: "opencode",
  version: "2.6.7",
  inputDigest: digest("full"),
  blocked: true,
  answer: "",
  reads: [],
  delivered: [],
  directory: "invalid",
  checkpoints: [c, c, c],
  calls: [{ phase: "compact" }, { phase: "compose", stop: "tool_calls" }, { phase: "route" }],
}
test("follow-up cannot retry a submitted, unblocked or partly delivered assignment", () => {
  assert.ok(eligible(log))
  for (const change of [
    { blocked: false },
    { answer: " " },
    { reads: ["a.txt"] },
    { delivered: [0] },
    { directory: "hold" },
    { calls: [{ phase: "compose" }, { phase: "compose" }] },
    { calls: [{ phase: "route" }] },
  ])
    assert.equal(eligible({ ...log, ...change }), false)
  assert.match(followUp, /No more tools are available/)
})
test("replayed proof requires the same prior checkpoints, files, tail, and writer input", () => {
  const restored = {
    ...log,
    checkpoints: log.checkpoints.map(({ summary, ...r }) => ({
      ...r,
      summaryDigest: digest(summary),
      calls: 0,
    })),
  }
  const original = {
    ...log,
    checkpoints: log.checkpoints.map(({ summary, ...r }) => ({ ...r, summaryDigest: digest(summary) })),
  }
  checkReplay(original, restored)
  const clean = (r) => ({ ...r, arm: "clean", checkpoints: r.checkpoints.slice(0, 1) })
  checkReplay(clean(original), clean(restored))
  assert.throws(() => checkReplay(clean(original), { ...restored, arm: "clean" }))
  assert.throws(() => checkReplay(original, { ...clean(restored), arm: "opencode" }))
  for (const property of ["summaryDigest", "tailDigest", "toolDigest", "tailSize", "calls"]) {
    const bad = structuredClone(restored)
    bad.checkpoints[1][property] = "different"
    assert.throws(() => checkReplay(original, bad))
  }
  for (const property of ["version", "id", "arm", "inputDigest"])
    assert.throws(() => checkReplay(original, { ...restored, [property]: "other" }))
})
