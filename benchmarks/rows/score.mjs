import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { same, summarize } from "../patch/score.mjs"
import { review, key, read, count } from "../progress/score.mjs"
import { digest } from "../reports/protocol.mjs"

export function pair(a, b) {
  same(a, b)
  assert.equal(a.firstRequest, b.firstRequest, a.id)
  assert.deepEqual(a.selections, b.selections, a.id)
}

export function advance(tests) {
  const gain = (k) => count(tests, (t) => t.rows[k] - t.ordinary[k])
  return (
    tests.every(
      ({ ordinary: a, rows: b }) => a.bothRows === a.n && b.bothRows === b.n && b.exact >= a.exact,
    ) &&
    gain("exact") > 0 &&
    gain("pop") + gain("rate") > 0 &&
    gain("pop") >= 0 &&
    gain("rate") >= 0 &&
    gain("unchanged") <= 0 &&
    gain("claims") <= 0 &&
    gain("preserved") >= 0 &&
    gain("rejected") <= 0 &&
    gain("input") < 0
  )
}

function compare(a, b, prior, claims) {
  const totals = (items) => ({
    ...summarize(items),
    claims: count(items, (r) => claims.has(key(r))),
    tablesFocused: count(items, (r) => r.focused.at(-1)),
    failedEdits: count(items, (r) => r.tools.filter((t) => t.name === "edit" && !t.ok).length),
  })
  for (const [i, r] of a.entries()) {
    pair(r, b[i])
    same(r, prior[i])
  }
  const where = (f) => a.flatMap((r, i) => (f(r, b[i], prior[i]) ? [r.id] : []))
  const paired = (k) => ({
    wins: where((r, s) => !r.score[k] && s.score[k]),
    losses: where((r, s) => r.score[k] && !s.score[k]),
    both: where((r, s) => r.score[k] && s.score[k]),
    neither: where((r, s) => !r.score[k] && !s.score[k]),
  })
  return {
    ordinary: totals(a),
    rows: totals(b),
    exact: paired("exact"),
    numbers: paired("both"),
    originalCheckpointChanges: where((x, y, z) =>
      x.checkpoints.some((c, i) => c.summaryDigest !== z.checkpoints[i].summaryDigest),
    ),
    originalFileChanges: where((x, y, z) => x.answer !== z.answer),
    newClaim: where((x, y) => !claims.has(key(x)) && claims.has(key(y))),
    avoidedClaim: where((x, y) => claims.has(key(x)) && !claims.has(key(y))),
  }
}
function panel(dir) {
  const get = (w) =>
    Object.fromEntries(["ordinary", "rows"].map((label) => [label, read(dir, w, label).briefcase]))
  const data = { qwen: get("qwen"), granite: get("granite") }
  for (const [i, r] of data.qwen.ordinary.entries()) same(r, data.granite.ordinary[i])
  return data
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [cmd, dir, prior] = process.argv.slice(2)
  const data = panel(dir)
  const rows = Object.values(data).flatMap((w) => Object.values(w).flat())
  if (cmd === "inspect") {
    for (const r of rows)
      console.log(
        JSON.stringify({
          file: key(r),
          changed: !r.score.unchanged,
          exact: r.score.exact,
          chat: digest(r.chat),
          text: r.chat,
        }),
      )
  } else {
    assert.equal(cmd, "report")
    const claims = review(rows, JSON.parse(readFileSync(join(dir, "review.json"))))
    const reports = Object.fromEntries(
      Object.entries(data).map(([w, m]) => [
        w,
        compare(m.ordinary, m.rows, read(prior, w, "current").briefcase, claims),
      ]),
    )
    console.log(JSON.stringify({ ...reports, advance: advance(Object.values(reports)) }, null, 2))
  }
}
