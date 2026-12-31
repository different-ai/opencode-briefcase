// Rebuild the small public subset using NOAA's state codes and fixed widths.
import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import assert from "node:assert/strict"

const source = readFileSync(process.argv[2])
assert.equal(
  createHash("sha256").update(source).digest("hex"),
  "5582e0217f1895a82b77768544262f1ec55742ddd40b87da7bf3bf20cf0ab608",
)
const names = {
  1: "Alabama",
  2: "Arizona",
  5: "Colorado",
  6: "Connecticut",
  8: "Florida",
  12: "Indiana",
  13: "Iowa",
  14: "Kansas",
  18: "Maryland",
  24: "Montana",
  34: "Oklahoma",
  35: "Oregon",
  40: "Tennessee",
  43: "Vermont",
  45: "Washington",
  48: "Wyoming",
}
const result = {}
for (const row of source.toString("ascii").trimEnd().split(/\r?\n/)) {
  const state = names[Number(row.slice(0, 3))],
    year = Number(row.slice(6, 10))
  if (!state || year < 2019 || year > 2024 || row.slice(3, 6) !== "001") continue
  const months = Array.from({ length: 12 }, (_, m) => row.slice(10 + 7 * m, 17 + 7 * m).trim())
  assert.ok(months.every((n) => /^\d+\.\d\d$/.test(n)))
  const annual = (result[year] ??= {})
  assert.ok(!annual[state])
  annual[state] = months
}
assert.equal(Object.keys(result).length, 6)
for (const d of Object.values(result)) assert.deepEqual(Object.keys(d), Object.values(names))
console.log(JSON.stringify(result, null, 2))
