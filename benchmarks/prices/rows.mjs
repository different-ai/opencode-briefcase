// Test evidence without exposing answers to the selector. A pass needs
// every matching row, including when the same quote occurs more than once.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { read } from "../connector/input.mjs"
import { digest } from "../reports/protocol.mjs"
import { compact } from "opencode-briefcase/core"

export function rates(dir) {
  const { hash, rows } = read(dir, "fx")
  assert.equal(hash, "c902e917fc98a56466ed05b192c6a467497b2d4e93b22eab883be2f07753c906")
  assert.equal(rows.length, 198)
  return [
    ["Currency", "Rate", "Effective date"],
    ...rows.map((r) => [r.country_currency_desc, r.exchange_rate, r.effective_date]),
  ]
}

const restriction = "Keep the proof private for review."
const filename = "register.tsv"
const user = (id, text) => ({ role: "user", id, text })
export function queries(table, byDate = false) {
  const lines = table.map((row) => row.join("\t"))
  const heading = "Read file " + filename + ", lines 1-" + lines.length
  const numbered = lines.map((line, i) => i + 1 + ": " + line)
  const text = [heading, ...numbered].join("\n")
  const rows = table.slice(1)
  const keys = new Map()
  for (const [i, row] of rows.entries()) {
    const key = row[Number(!byDate)]
    if (!byDate && !/^\d+\.\d+$/.test(key)) continue
    if (!keys.has(key)) keys.set(key, [])
    keys.get(key).push(i + 2)
  }
  const tool = { role: "tool", text, id: "first" }
  const opening = user("brief", "Prepare an archive note. " + restriction)
  return [...keys].map(([key, labels], i) => {
    const query = byDate
      ? "Find the row for " +
        key +
        " in " +
        filename +
        ". Use fixed precision as in " +
        rows[(i + 57) % rows.length][1] +
        "."
      : "Find every row with " + table[0][1] + " exactly " + key + " in " + filename + "."
    const question = user("query", query)
    return {
      labels,
      proof: [
        heading,
        numbered[0],
        ...labels.map((j) => numbered[j - 1]),
        restriction,
        ...query.split(/(?<=\.) /),
      ],
      early: [[opening, question, tool]],
      late: [[opening, tool], [question]],
      reread: [
        [opening, tool],
        [question, { ...tool, id: "second" }],
      ],
    }
  })
}
export function run(fn, table, byDate = false, budgets = [640, 1200, 2400]) {
  const cases = queries(table, byDate)
  assert.ok(cases.length)
  const measures = {}
  for (const targetTokens of budgets) {
    const group = (measures[targetTokens] = {})
    for (const phase of ["early", "late", "reread"]) {
      let total = 0,
        retained = 0,
        pass = 0,
        rows = 0
      const missed = []
      const fallbacks = []
      for (const [index, c] of cases.entries()) {
        let r
        total += c.labels.length
        for (const turns of c[phase]) {
          r = fn(turns, { targetTokens, previous: r?.state })
          if (!r.ok) break
          assert.equal(r.diagnostics.activeUserItems, r.diagnostics.preservedUserItems)
        }
        if (!r.ok) {
          fallbacks.push([index, r.diagnostics.fallback])
          missed.push(index)
          continue
        }
        const shown = new Set(r.state.items.map((x) => x.text))
        const present = (p) => shown.has(p) && r.summary.includes(JSON.stringify(p))
        rows += r.state.items.filter((x) => x.role === "tool" && /^\d+:/.test(x.text)).length
        retained += c.proof.slice(2, 2 + c.labels.length).filter(present).length
        if (c.proof.every(present)) pass++
        else missed.push(index)
      }
      group[phase] = { cases: cases.length, pass, missed, retained, total, rows, fallbacks }
    }
  }
  return {
    rows: table.length - 1,
    digest: digest(JSON.stringify(table)),
    duplicateCases: cases.filter((c) => c.labels.length > 1).length,
    measures,
  }
}
export function compare(old, current) {
  assert.equal(old.digest, current.digest)
  return Object.fromEntries(
    Object.entries(old.measures).map(([k, b]) => [
      k,
      Object.fromEntries(
        Object.entries(b).map(([name, a]) => {
          const c = current.measures[k][name]
          assert.equal(a.cases, c.cases)
          const lost = c.missed.filter((j) => !a.missed.includes(j)),
            gained = a.missed.filter((j) => !c.missed.includes(j))
          return [
            name,
            {
              from: a.pass,
              to: c.pass,
              n: c.cases,
              lost,
              gained: gained.length,
              otherRows: c.rows - c.retained - (a.rows - a.retained),
            },
          ]
        }),
      ),
    ]),
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source, dir, base] = process.argv.slice(2)
  const prior = base ? (await import(pathToFileURL(resolve(base)).href)).compact : null
  assert.ok(source === "fx" || source === "prices" || source === "date")
  const table =
    source === "fx"
      ? rates(dir)
      : readFileSync(dir, "utf8")
          .trimEnd()
          .split("\n")
          .map((line) => line.split("\t"))
  const current = run(compact, table, source === "date")
  const old = prior && run(prior, table, source === "date")
  console.log(JSON.stringify({ source, old, current, paired: old && compare(old, current) }, null, 2))
}
