import test from "node:test"
import assert from "node:assert/strict"
import { digest } from "../benchmarks/reports/protocol.mjs"
import { load } from "../benchmarks/work/protocol.mjs"
import { inspect } from "../benchmarks/work/inspection.mjs"
import { grade } from "../benchmarks/work/rubric.mjs"
import { protect } from "../benchmarks/work/redaction.mjs"

const task = load("dev")[0]
const draft = (answer) => ({
  answer,
  bodyDigest: digest(answer),
  id: task.id,
  decision: "hold",
  inspection: inspect(task, answer),
  score: grade(task, answer, "hold"),
})
test("public draft masks a local sandbox without changing a score or filename", () => {
  const raw = draft("Numbers 2015\n<path>/private/var/folders/ab/abc123/T/project-x099/draft.txt</path>")
  const clean = protect(raw, task)
  assert.equal(clean.answer, "Numbers 2015\n<path>[workspace]/draft.txt</path>")
  assert.deepEqual(clean.score, raw.score)
  assert.deepEqual(clean.inspection.unmatched, ["2015"])
  assert.equal(clean.unmaskedDigest, raw.bodyDigest)
  assert.equal(clean.bodyDigest, digest(clean.answer))
  assert.deepEqual(protect(clean, task), clean)
})
test("redaction stops on a scoring change, an unknown path or a damaged submission", () => {
  assert.throws(() => protect(draft("x /Users/test-user/other"), task))
  assert.throws(() => protect({ ...draft("uncorrected"), answer: "replaced" }, task))
  const raw = draft("/private/var/folders/aa/bb/T/abc/draft.txt")
  assert.throws(() => protect({ ...raw, score: { ...raw.score, complete: true } }, task))
  assert.throws(() => protect({ ...raw, comment: "/private/example" }, task))
  assert.deepEqual(protect(draft("Approve the revised draft"), task), draft("Approve the revised draft"))
})
