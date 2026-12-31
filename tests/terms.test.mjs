import { test } from "node:test"
import assert from "node:assert/strict"
import { Focus } from "../dist/core/evidence.js"

// Use the original all-token path as a differential oracle. The direct matcher
// has to preserve the order, word boundaries and first eight distinct matches.
function original(keys, lines) {
  const score = new Float64Array(lines.length)
  const terms = new Map()
  lines.forEach((line, i) => {
    const selected = [...new Set(line.toLowerCase().match(/[\p{L}\d_-]{3,}/gu) ?? [])]
      .filter((w) => keys.has(w))
      .slice(0, 8)
    for (const t of selected) {
      if (!terms.has(t)) terms.set(t, [])
      terms.get(t).push(i)
    }
  })
  for (const indices of terms.values()) {
    const weight = Math.min(46, 1 + 6 * Math.log((lines.length + 1) / (indices.length + 0.5)))
    for (const i of indices) score[i] += weight
  }
  return score
}

test("direct term matching has exact Unicode boundaries and preserves the eight-term cap", () => {
  const keys = new Set()
  const focus = new Focus()
  const rows = [
    "fin Fin ✽ FIN",
    "fIN-abc fin_abc fin1",
    "éfin finé x_fin",
    "north-pier cat猫猫 猫猫猫",
    "299 north-pier jean COÛT κόσμος счет 2025 東京湾 値段表 费用表 aaa aaa",
    "---- 122 —-- ‘Übel’ İstanbul",
    "123 ABC 123 abcd ABC",
  ]
  for (const input of [
    "fin",
    "north-pier coût 猫猫猫 κόσμος счет 2025 東京湾 値段表 费用表 jean 299 aaa ---- übel 123 ABC abcd",
    Array.from({ length: 34 }, (_, i) => "line" + i).join(" "),
  ]) {
    for (const k of input.toLowerCase().split(" ")) keys.add(k)
    focus.learn({ role: "user", status: "active", kind: "prompt", text: input })
    assert.deepEqual(focus.scores(rows), original(keys, rows))
    assert.deepEqual(focus.scores(rows.map((text) => ({ text }))), original(keys, rows))
  }
})
