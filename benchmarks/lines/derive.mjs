// Adapted from National Energy System Operator data, CC BY 4.0. See README.md.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { digest } from "../reports/protocol.mjs"
const raw = readFileSync(process.argv[2], "utf8")
assert.equal(digest(raw), "ce411d8eddad273904ccee6807537a3f06cb55e5ec12c15daf9dcfd4b7a88ee9")
const time = (n) => new Date(Date.UTC(2025, 8, 1, 0, n * 30)).toISOString().slice(0, 16) + "Z"
const data = JSON.parse(raw).data.filter(({ from }) => from >= time(0) && from < time(288))
assert.equal(data.length, 288)
const rows = data.map(({ from, to, intensity: { forecast, actual } }, i) => {
  assert.equal(from, time(i))
  assert.equal(to, time(i + 1))
  assert.ok(Number.isInteger(forecast) && Number.isInteger(actual))
  return [from.slice(0, 10), from.slice(11, 16), forecast, actual].join(",")
})
console.log(["Date,Start UTC,Forecast gCO2/kWh,Estimated actual gCO2/kWh", ...rows].join("\n"))
