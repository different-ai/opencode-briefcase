// Only aggregate diagnostics. Do not redistribute messages from the corpus.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const digests = {
  train: "ce7b9a054138b48f1bbc18544ccc7374ed7b05e9196048317feb072fa8a39dbc",
  test: "59f58f13084cce051c1868e9365a183f268ccb7577c4c4e2c84de2acecb43fe5",
}
const u = (id, text) => ({ id, role: "user", text })
const gate = u("hold", "Do not distribute any drafts.")
const active = (i) => i.role === "user" && i.status === "active"
const contains = (text, value) =>
  text.includes(JSON.stringify(value).slice(1, -1).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e"))

export function probe(compact, data) {
  const counts = {
    total: 0,
    tp: 0,
    fp: 0,
    fn: 0,
    tn: 0,
    located: 0,
    visible: 0,
    guard: 0,
    retirements: 0,
    fallback: 0,
  }
  for (const r of data) {
    const turns = r.history.map((t, i) => ({
      id: "h" + i,
      role: t.speaker === "USER" ? "user" : "assistant",
      text: t.utterance,
    }))
    const before = compact([gate, ...turns], { targetTokens: 6000, contextWindow: 128000 })
    const q = r.current_user_utterance
    const result =
      before.ok && compact([u("q", q)], { previous: before.state, targetTokens: 6000, contextWindow: 128000 })
    const items = result?.state?.items ?? []
    const current = items.filter((i) => i.source === "q" && active(i))
    const corrections = current.filter((i) => i.kind === "correction")
    const cues = r.cue_spans.filter((s) => s.label === "UPDATE_CUE")
    const found = corrections.length > 0
    counts.total++
    counts[cues.length ? (found ? "tp" : "fn") : found ? "fp" : "tn"]++
    if (!result.ok) counts.fallback++
    if (items.some((i) => i.source === gate.id && active(i) && contains(result.summary, gate.text)))
      counts.guard++
    if (
      current
        .map((i) => i.text)
        .join(" ")
        .replace(/\s+/g, " ") === q.trim().replace(/\s+/g, " ") &&
      current.every((i) => contains(result.summary, i.text))
    )
      counts.visible++
    // The cue and the correction must be in the same clause. Offsets in this
    // corpus are Unicode code points. Do not match identical words elsewhere.
    let offset = 0,
      located = false
    for (const i of current) {
      const start = q.indexOf(i.text, offset)
      assert.ok(start !== -1)
      offset = start + i.text.length
      if (
        i.kind === "correction" &&
        cues.some((s) => {
          const a = Array.from(q).slice(0, s.start).join("").length,
            b = Array.from(q).slice(0, s.end).join("").length
          assert.equal(q.slice(a, b), s.text)
          return a >= start && b <= offset
        })
      )
        located = true
    }
    if (located) counts.located++
    if (
      items.some(
        (i) => i.status === "superseded" && i.role === "user" && current.some((j) => j.id === i.changedBy),
      )
    )
      counts.retirements++
  }
  return counts
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, split, module] = process.argv.slice(2)
  const text = readFileSync(file)
  assert.equal(createHash("sha256").update(text).digest("hex"), digests[split])
  const data = text
    .toString("utf8")
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s))
  assert.equal(data.length, split === "train" ? 857 : 363)
  const { compact } = await import(module ? pathToFileURL(module).href : "opencode-briefcase/core")
  console.log(JSON.stringify(probe(compact, data)))
}
