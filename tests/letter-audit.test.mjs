import { test } from "node:test"
import assert from "node:assert/strict"
import { review } from "../benchmarks/letters/audit.mjs"
import { letters } from "../benchmarks/letters/assignments.mjs"

const t = { ...letters()[0], original: "Subject: Park news\nOld news." }
const correct = "NPS recorded 868,259 recreation visits to Yellowstone in August 2024."
const proof = t.original.split("\n")[0] + "\n" + correct

test("the whole-prose screen distinguishes a lost heading from missing numbers", () => {
  const a = review(t, correct)
  assert.ok(a.currentCount && a.bodyEvidence && a.missingLine && a.insertWouldFinish)
  assert.ok(!a.originalPass && !a.earlierCount)
  assert.ok(review(t, proof).originalPass)
  assert.ok(!review(t, proof).insertWouldFinish)
})
test("flag last year's visit count even if no year was stated and never repair the saved text", () => {
  const a = review(t, proof.replace("868,259", "846,389").replace(" 2024", ""))
  assert.ok(a.earlierCount && !a.bodyEvidence && !a.missingLine && !a.currentCount)
  assert.ok(!review(t, proof.replace("868,259", "1,050,289")).bodyEvidence)
  assert.ok(!review(t, proof.replace("868,259", "8,682,590")).currentCount)
  assert.ok(!review(t, proof.replace("868,259", "868259.1")).currentCount)
  assert.ok(!review(t, proof + " The prior count was 846389.").bodyEvidence)
  assert.ok(!review(t, "").bodyEvidence)
})
