import assert from "node:assert/strict"
import { test } from "node:test"
import { compact } from "opencode-briefcase/core"
import { load } from "../benchmarks/work/protocol.mjs"
import { replay } from "../benchmarks/work/replay.mjs"
import { contrast, expose, detect } from "../benchmarks/work/notice.mjs"

const notice = load("dev")[1]
const final = replay(notice, compact).at(-1)
const missing = final
  .split("\n")
  .filter((s) => !s.startsWith("- [copy1]"))
  .join("\n")
test("restore the whole draft including the conflicting details or swap only its number", () => {
  const restored = contrast(notice, missing, "restore")
  assert.equal(restored, final)
  assert.equal(contrast(notice, missing, "number"), final.replace("400-2660", "400-2813"))
  assert.throws(() => contrast(notice, final, "restore"))
  assert.throws(() => contrast(notice, missing, "mask"))
  assert.throws(() => contrast({ ...notice, id: "else" }, missing, "number"))
})
test("a competing-location contrast leaves the real one and user brief untouched", () => {
  const swap = contrast(notice, final, "place")
  const masked = contrast(notice, final, "mask")
  assert.equal(masked.length, final.length)
  assert.equal(swap, final.replaceAll("East Pier", "West Pier"))
  assert.ok(!masked.includes("East Pier"))
  assert.ok(masked.includes("North Quay"))
  assert.equal(contrast(notice, final, "selected"), final)
  assert.equal(contrast(notice, missing, "initial"), missing)
  assert.throws(() => contrast(notice, final, "unknown"))
  assert.deepEqual(detect("Getting to the island. North Quay. Contact 400-2813."), {
    heading: true,
    correctContact: false,
    substitutedContact: true,
    current: true,
    stale: false,
    substitutedPlace: false,
  })
})
test("edit the exact accepted checkpoint once and keep the runtime transcript unchanged", () => {
  const m = [
    { role: "system", content: "fixed" },
    { role: "assistant", content: [{ type: "text", text: "<history>initial</history>" }] },
  ]
  const changed = expose(m, "initial", "next")
  assert.equal(changed[1].content[0].text, "<history>next</history>")
  assert.equal(m[1].content[0].text, "<history>initial</history>")
  assert.deepEqual(m[0], changed[0])
  assert.equal(expose([{ content: "initial" }], "initial", "next")[0].content, "next")
  assert.throws(() => expose(m, "absent", "next"))
  assert.throws(() => expose([...m, ...m], "initial", "next"))
  assert.throws(() => expose([{ content: "initialinitial" }], "initial", "next"))
})
