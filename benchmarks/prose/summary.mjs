import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import { digest } from "../reports/protocol.mjs"
import { totals, pairs } from "./packets.mjs"

const rows = readFileSync(process.argv[2], "utf8").trimEnd().split("\n").map(JSON.parse)
const groups = []
const identities = new Set(rows.map((r) => r.before.id))
assert.equal(rows.length, identities.size * 12)
const signature = (data) => digest(JSON.stringify(data.map(({ ms, ...data }) => data)))
for (const budget of [800, 2400, 4800])
  for (const shape of ["flat", "paragraphs"])
    for (const late of [false, true]) {
      const batch = rows.filter(
        (r) => r.shape === shape && r.before.budget === budget && r.before.late === late,
      )
      assert.deepEqual(new Set(batch.map((r) => r.before.id)), identities)
      assert.equal(batch.length, identities.size)
      const a = batch.map((r) => r.before),
        b = batch.map((r) => r.after)
      groups.push({
        budget,
        shape,
        late,
        before: totals(a),
        after: totals(b),
        paired: pairs(a, b),
        unchanged: a.filter((r, i) => r.digest === b[i].digest).length,
        inputs: digest(JSON.stringify(a.map((r) => r.id))),
        earlier: signature(a),
        current: signature(b),
      })
    }
console.log(JSON.stringify(groups, null, 2))
