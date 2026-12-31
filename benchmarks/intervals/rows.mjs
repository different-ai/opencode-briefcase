// Offline row-level scoring. Only the source files in the given directory are read.
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import assert from "node:assert/strict"
import { digest } from "../reports/protocol.mjs"
import { compact } from "opencode-briefcase/core"

const settings = {
  hourly: ["hourly.csv", 336, 11, "98160a15a152bd27527d1e439376e220d073dcf672d4a3025c1543bb06635d9b"],
  interval: ["interval.csv", 720, 11, "20a1baeaff87c0e414cd6412cbeb236218abb50cea13cfd92068fead5688568b"],
  carbon: ["carbon.json", 672, 7, "ce7f6d025d3dd177ce127cacdb49a89f5937301888880a0cfc26032a287657a6"],
}
export function carbon(text) {
  const { data } = JSON.parse(text)
  const start = Date.parse("2025-08-01T00:00Z")
  const half = 1800000
  const stamp = (n) => new Date(start + half * n).toISOString().slice(0, 16) + "Z"
  const rows = data.filter((r) => r.from >= stamp(0) && r.from < stamp(672))
  assert.equal(rows.length, 672)
  // The publisher omitted forecast fields in 17 intervals. Bind these to
  // their source offsets, preserve every row and leave only those cells blank.
  assert.deepEqual(
    rows.flatMap((r, n) => (Object.hasOwn(r.intensity, "forecast") ? [] : [n])),
    Array.from({ length: 17 }, (_, i) => 478 + i),
  )
  assert.ok(rows.every((r) => Number.isFinite(r.intensity.actual)))
  return [
    "Start date,Start UTC,End date,End UTC,Forecast gCO2/kWh,Actual gCO2/kWh",
    ...rows.map(({ from, to, intensity: { actual, forecast = null } }, n) => {
      assert.equal(from, stamp(n))
      assert.equal(to, stamp(n + 1))
      for (const v of [actual, forecast]) assert.ok(v === null || Number.isFinite(v))
      return [
        from.slice(0, 10),
        from.slice(11, 16),
        to.slice(0, 10),
        to.slice(11, 16),
        forecast,
        actual,
      ].join(",")
    }),
  ]
}
export function scenario(rows, index, energy = false) {
  const header = "Read file observations.csv, lines 1-" + rows.length
  const content = [header, ...rows.map((r, i) => i + 1 + ": " + r)]
  const row = rows[index]
  const at = energy ? row.split(",").slice(0, 2).join(" ") : row.split(",")[0]
  const query = energy
    ? "Use the actual intensity for the interval starting at " + at + " UTC."
    : "Use the water level at " + at + " GMT."
  const brief = "Prepare the quarterly comparison. Keep the note private for review."
  const finish = " Keep the reported units and precision."
  const user = (id, text) => ({ id, role: "user", text })
  const tool = (id) => ({ id, role: "tool", text: content.join("\n") })
  const initial = [user("m", brief), tool("d")]
  const late = user("n", query + finish)
  return {
    known: [[user("m", brief + " " + query + finish), tool("d")]],
    later: [initial, [late]],
    reread: [initial, [late, tool("e")]],
    proof: [
      header,
      content[1].trimEnd(),
      content[index + 1].trimEnd(),
      "Keep the note private for review.",
      query,
    ],
  }
}

function measure(fn, rows, stride, energy, targetTokens) {
  const counts = {}
  const trials = ["known", "later", "reread"]
  for (const name of trials) counts[name] = { n: 0, grounded: 0, omitted: 0, toolItems: 0, misses: [] }
  for (let i = 1; i < rows.length; i += stride) {
    const s = scenario(rows, i, energy)
    for (const name of trials) {
      let result
      for (const turns of s[name]) {
        result = fn(turns, { targetTokens, previous: result?.state })
        assert.equal(result.ok, true)
        assert.equal(result.diagnostics.activeUserItems, result.diagnostics.preservedUserItems)
        assert.ok(result.diagnostics.activeUserItems > 0)
      }
      const r = counts[name]
      r.n++
      r.toolItems += result.state.items.filter((x) => x.role === "tool").length
      if (s.proof.every((p) => result.state.items.some((x) => x.text === p) && result.summary.includes(p)))
        r.grounded++
      else r.misses.push(i)
      if (!result.state.items.some((x) => x.text === s.proof[2])) r.omitted++
    }
  }
  return counts
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [stage, dir, other] = process.argv.slice(2)
  assert.ok(["development", "transfer"].includes(stage))
  const fn = other ? (await import(pathToFileURL(resolve(other)).href)).compact : compact
  const results = {}
  for (const key of stage === "development" ? ["hourly", "interval"] : ["carbon"]) {
    const [name, count, stride, pin] = settings[key]
    const input = readFileSync(join(dir, name), "utf8")
    if (pin) assert.equal(digest(input), pin)
    const energy = key === "carbon"
    const rows = energy ? carbon(input) : input.trimEnd().split(/\r?\n/)
    assert.equal(rows.length, count + 1)
    results[key] = { inputDigest: digest(input), tableDigest: digest(rows.join("\n")), budgets: {} }
    for (const target of [640, 1200, 2400])
      results[key].budgets[target] = measure(fn, rows, stride, energy, target)
  }
  console.log(JSON.stringify(results))
}
