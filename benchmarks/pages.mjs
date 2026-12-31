// Count a page as useful only when the requested in-page row and the
// runtime's actual continuation footer survive under the same tool source.
// Uses the CC BY 4.0 NESO extract in lines/meter.txt. See lines/design.md.
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import assert from "node:assert/strict"

const lines = readFileSync(new URL("./lines/meter.txt", import.meta.url), "utf8")
  .trimEnd()
  .split("\n")
assert.equal(lines.length, 289)
const page = (offset, length) => {
  const n = offset + length
  assert.ok(n <= lines.length)
  const text = lines.slice(offset - 1, n - 1).map((x, i) => offset + i + ": " + x)
  const header = "Read file meter.csv, lines " + offset + "-" + (n - 1)
  const note = "[Output truncated. Continue reading with offset: " + n + "]"
  return { id: "tool" + offset, role: "tool", text: [header, ...text, note].join("\n") }
}

function experiment(compact, targetTokens, incremental) {
  const stats = {
    targetTokens,
    incremental,
    runs: 0,
    handed: 0,
    inPage: 0,
    kept: 0,
    together: 0,
    offPage: 0,
    knownPageEnds: 0,
    reads: 0,
    headers: 0,
    notices: 0,
    retainedLines: 0,
    bytes: 0,
  }
  for (const size of [40, 72, 120]) {
    for (const begin of [1, 11, 28, 43]) {
      const pages = [page(begin, size), page(begin + size, size)]
      const last = begin + 2 * size
      for (const line of [begin + Math.floor(size * 0.57), begin + Math.floor(size * 1.54), last + 1]) {
        const expected = lines[line - 1]
        const prompt =
          "Report estimated actual gCO2/kWh at " +
          expected.slice(0, 16).replace(",", " ") +
          " UTC from meter.csv. Say if you still need another page. Do not release the note."
        const turns = [{ id: "q", role: "user", text: prompt }, ...pages]
        const cuts = incremental ? [turns.slice(0, 2), turns.slice(2)] : [turns]
        let previous, lastSummary
        for (const cut of cuts) {
          const r = compact(cut, { targetTokens, previous })
          assert.ok(r.ok)
          previous = r.state
          lastSummary = r.summary
        }
        stats.runs++
        stats.bytes += Buffer.byteLength(lastSummary)
        assert.ok(lastSummary.includes("Do not release the note."))
        const covers = pages.map((p) => {
          const items = previous.items
            .filter((i) => i.role === "tool" && i.source === p.id)
            .map((i) => i.text)
          const heading = items.includes(p.text.split("\n")[0])
          const marker = heading && items.includes(p.text.split("\n").at(-1))
          const hit = heading && items.includes(line + ": " + expected)
          stats.retainedLines += items.filter((s) => /^\d+:/.test(s)).length
          stats.reads++
          if (heading) stats.headers++
          if (marker) stats.notices++
          return { marker, hit }
        })
        if (covers.every((r) => r.marker)) stats.handed++
        if (line >= last) {
          stats.offPage++
          assert.ok(!covers.some((r) => r.hit))
          if (covers[1].marker) stats.knownPageEnds++
        } else {
          stats.inPage++
          if (covers.some((r) => r.hit)) stats.kept++
          if (covers.some((r) => r.hit && r.marker)) stats.together++
        }
      }
    }
  }
  return stats
}
const { compact } = await import(
  process.argv[2] ? pathToFileURL(resolve(process.argv[2])).href : "opencode-briefcase/core"
)
for (const target of [384, 1200, 2400]) {
  for (const staged of [false, true]) console.log(JSON.stringify(experiment(compact, target, staged)))
}
