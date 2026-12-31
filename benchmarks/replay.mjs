// Regenerate just the displayed text from the public inputs and the
// installed core. Never treat a replay as a fresh session or writer result.
import assert from "node:assert/strict"
import { compact } from "opencode-briefcase/core"
import { digest } from "./reports/protocol.mjs"
import { load } from "./work/protocol.mjs"
import { replay, history } from "./work/replay.mjs"
import { limits } from "./pressure/session.mjs"
import { summaries } from "./patch/replay.mjs"
import { assignments } from "./patch/tasks.mjs"

function texts(split, t, opening) {
  if (split === "patch") return summaries(t, compact)
  if (split === "pressure") {
    const input = history(t)[0].slice(0, -3)
    const result = compact(input, { contextWindow: limits.context })
    assert.ok(result.ok)
    return [result.summary]
  }
  if (split === "letters") {
    assert.equal(typeof opening, "string")
    return replay({ ...t, original: opening }, compact)
  }
  return replay(t, compact)
}

export function compareBuild(split, trials) {
  const tasks = split === "patch" ? assignments() : load(split)
  const changed = []
  let n = 0
  const cache = new Map()
  for (const { writer, rows, openings } of trials) {
    assert.equal(rows.length, tasks.length)
    for (const [i, t] of tasks.entries()) {
      const row = rows[i]
      assert.equal(row.id, t.id)
      const key = split === "letters" ? writer + "/" + t.id : t.id
      if (!cache.has(key)) cache.set(key, texts(split, t, openings?.[i]).map(digest))
      const saved = row.checkpoints
      const now = cache.get(key)
      assert.equal(saved.length, now.length)
      for (const [j, hash] of now.entries()) {
        n++
        if (hash !== saved[j].summaryDigest) changed.push({ writer, id: t.id, cut: j + 1 })
      }
    }
  }
  return { n, matched: n - changed.length, changed }
}
