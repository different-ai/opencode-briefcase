// A supplementary literal diagnostic. The scored inference driver and ranking
// algorithm never import this file or receive the human evidence annotations.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { wrap, digest } from "./reports/protocol.mjs"

export function reportUnits(context, maps) {
  const result = new Map()
  for (const map of maps) {
    const [[kind, position]] = Object.entries(map)
    assert.equal(Object.keys(map).length, 1)
    if (kind === "table") {
      const [row, col] = position
      const values = context.table.table[row]
      assert.ok(values && col >= 0 && col < values.length)
      result.set("row" + row, values.join(" | "))
    } else {
      const paragraph = context.paragraphs.find((p) => "paragraph_" + p.order === kind)
      assert.ok(paragraph, kind)
      result.set(kind, paragraph.text)
    }
  }
  return [...result.values()].map((text) =>
    wrap(text)
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
  )
}

const present = (text, part) => {
  // The same string can be literal, JSON-quoted, or escaped for embedding.
  const quoted = JSON.stringify(part).slice(1, -1)
  return [part, quoted, quoted.replaceAll("<", "\\u003c").replaceAll(">", "\\u003e")].some((s) => {
    for (let index = text.indexOf(s); index !== -1; index = text.indexOf(s, index + 1)) {
      if (!/[\p{L}\p{N}]/u.test(text[index - 1] ?? "") && !/[\p{L}\p{N}]/u.test(text[index + s.length] ?? ""))
        return true
    }
    return false
  })
}
export function measuredSupport(study, t, summary, units) {
  if (study === "sheets") units = t.sheet.split("\n").map((s) => [s])
  if (study === "papers") {
    const lines = t.file.split("\n")
    units = t.gold.paragraphs.map((id) => lines.filter((s) => s.startsWith(id + " ")))
  }
  if (!units.length) return null
  assert.ok(units.every((block) => block.length > 0 && block.every((s) => s.trim())))
  const n = units.filter((block) => block.every((s) => present(summary, s))).length
  return { required: units.length, present: n, covered: study === "papers" ? n > 0 : n === units.length }
}

export function withCoverage(rows, tasks, source, dir) {
  const selected = new Map(tasks.map((t) => [t.id, t]))
  const units = new Map()
  if (rows[0].study === "reports") {
    for (const context of JSON.parse(readFileSync(source, "utf8")))
      for (const q of context.questions)
        if (selected.has(q.uid)) units.set(q.uid, reportUnits(context, q.mappings))
  }
  return rows.map((r) => {
    const { summary } = JSON.parse(readFileSync(join(dir, r.id + "-" + r.arm + ".json"), "utf8"))
    assert.equal(digest(summary), r.summaryDigest ?? r.history.at(-1).summaryDigest)
    return {
      ...r,
      support:
        r.arm === "full" ? null : measuredSupport(r.study, selected.get(r.id), summary, units.get(r.id)),
    }
  })
}
