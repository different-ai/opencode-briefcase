import assert from "node:assert/strict"

// A full-history reference should not run a speculative summary in parallel
// with routing. No setting is changed on any of the compaction comparisons.
export const settings = (arm) => (arm === "full" ? { compaction: { auto: false } } : {})
export function assertScheduled(phase, text) {
  if (phase !== "compact")
    assert.ok(
      !text.includes("You MUST use this format for your response (you may omit sections"),
      "Unscheduled summary request",
    )
}
