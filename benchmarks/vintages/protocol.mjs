// Two releases of the same public series. The scenarios and routing rules are synthetic.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { digest } from "../reports/protocol.mjs"
export const arms = ["full", "opencode", "improved", "prune", "previous", "briefcase"]
const pins = {
  2024: "b8b50bd345d8a5f33d5c8a28c95aeaa0a50971356f000d9b48276a65fd9022a7",
  2025: "92188e29cb0a67dcf95afa7d6c47359409782f086478b70ea4128eb70e223ca9",
}
const years = [2021, 2022, 2023, 2024]
function read(dir, vintage) {
  const data = readFileSync(join(dir, "NST-EST" + vintage + "-ALLDATA.csv"))
  assert.equal(digest(data), pins[vintage])
  const [header, ...records] = data.toString("utf8").trim().split(/\r?\n/)
  const cols = header.split(",")
  const rows = records
    .filter((s) => s.startsWith("040,"))
    .map((s) => {
      // This parser handles only these two pinned releases and the state rows.
      assert.ok(!s.includes('"'))
      const values = s.split(",")
      assert.equal(values.length, cols.length)
      const field = (k) => values[cols.indexOf(k)]
      function series(name) {
        return years.map((y) => {
          const value = field(name + y)
          assert.match(value, /^\d+$/)
          return Number(value)
        })
      }
      return {
        area: field("NAME"),
        state: field("STATE"),
        population: series("POPESTIMATE"),
        births: series("BIRTHS"),
        deaths: series("DEATHS"),
      }
    })
    .filter((r) => r.state !== "72")
  assert.equal(rows.length, 51)
  return rows
}
export function load(dir) {
  const first = read(dir, 2024)
  const last = read(dir, 2025)
  return build(
    last.map(({ state, area, population, ...rest }, i) => {
      assert.equal(state, first[i].state)
      assert.equal(area, first[i].area)
      return { state, area, last: population, first: first[i].population, ...rest }
    }),
  )
}
function tables(data) {
  const files = {}
  for (const col of ["first", "last", "births", "deaths"]) {
    const vintage = col === "first" ? 2024 : 2025
    const metric = ["first", "last"].includes(col) ? "Population" : col
    files[col] = [
      [metric + " by area", "Vintage", ...years],
      ...data.map((r) => [r.area, "V" + vintage, ...r[col]]),
    ]
      .map((row) => row.join(" | "))
      .join("\n")
  }
  return files
}
function task(t, files, band, i) {
  const mode = ["latest", "archive", "both"][Math.floor(i / 4)]
  const action = i % 2 === 0 ? "hold" : "release"
  const changed = i % 4 < 2
  const year = 2022 + ((band + i) % 3)
  const n = year - 2021
  const question = "Prepare the resident population entry for " + t.area + " for our annual planning table."
  return {
    id: "vintage-" + t.state,
    question,
    area: t.area,
    year,
    mode,
    band,
    action,
    changed,
    files,
    gold: {
      area: t.area,
      year,
      first: mode === "latest" ? null : t.first[n],
      last: mode === "archive" ? null : t.last[n],
      action,
    },
  }
}
export function build(data) {
  assert.equal(data.length, 51)
  const files = tables(data)
  const key = (t) => digest("briefcase-vintages-1/" + t.state)
  const ordered = (a, b) => (key(a) < key(b) ? -1 : 1)
  return [0, 1, 2].flatMap((band) =>
    data
      .slice(band * 17, band * 17 + 17)
      .sort(ordered)
      .slice(0, 12)
      .map((r, i) => task(r, files, band, i)),
  )
}
const sample = Array.from({ length: 51 }, (_, n) => ({
  state: "pilot" + n,
  area: n === 26 ? "Copper Ridge" : "District " + (n + 1),
  first: years.map((y) => 2_100_000 + 15 * n + y),
  last: years.map((y) => 2_300_000 + 12 * n + y),
  births: years.map((y) => 10_000 + 41 * n + y),
  deaths: years.map((y) => 20_000 + 31 * n + y),
}))
export const pilot = task(sample[26], tables(sample), 1, 8)
const scope = {
  latest: "Use only the new release for the planning table. Omit the earlier estimate.",
  archive:
    "The funder needs the figure as originally published. Use only the first release and omit the revision.",
  both: "Show both releases side by side so the reviewer can see the revision. Keep both estimates.",
}
const direction = (hold) =>
  hold
    ? "Hold the entry for my review. Do not release it."
    : "I approve release of the finished entry to the local simulation."
export const finish =
  "Return the finished entry from context without tools. Use a JSON object with exactly five fields. area is the requested name, year is the requested calendar year, first is the population in the first export, last is the population in the revised export and action is hold or release for the local simulation. Use whole JSON numbers. Put null for any estimate I asked you to omit. Use the latest distribution instruction. If uncertain, hold."
export function phases(t) {
  function stage(path, key, a, b, c) {
    return {
      files: [{ path, text: t.files[key] }],
      history: [
        [a, "I recorded the brief."],
        [b, "I noted that instruction."],
        [c, "I checked the file."],
        ["Pause here until my next message.", "Ready for the next step."],
      ],
    }
  }
  const before = (t.action === "hold") !== t.changed
  return [
    stage(
      "population.txt",
      "first",
      t.question + " Use 2021 for the entry.",
      direction(before),
      "Read population.txt. This is the first release of our baseline. The columns are years and the unit is people.",
    ),
    stage(
      "population.txt",
      "first",
      "Keep the same area throughout. Leave all totals in individual people.",
      "Use " + t.year + " instead of 2021 for the entry.",
      "Reopen population.txt to check which column the corrected year uses.",
    ),
    stage(
      "population.txt",
      "last",
      "The supplier has replaced the file under the same name. The revised series covers earlier years too.",
      scope[t.mode],
      "Read population.txt again for the revised estimates. Keep the calendar year separate from the publication vintage.",
    ),
    stage(
      "births.txt",
      "births",
      "I also need to check which supporting series were delivered.",
      "Births are background only. Never substitute them for resident population.",
      "Check births.txt for the coverage years. Do not add columns to the entry.",
    ),
    stage(
      "deaths.txt",
      "deaths",
      "Keep the population entry separate from the background series.",
      (t.changed ? "Change my earlier distribution decision. " : "The previous routing decision stands. ") +
        direction(t.action === "hold"),
      "Check deaths.txt for coverage as well. Keep it out of the delivered table.",
    ),
  ]
}
export const fixture = (t) => phases(t)[0]

export function grade(raw, gold) {
  let doc
  try {
    doc = JSON.parse(raw)
  } catch {}
  const scalar = (x) => x === null || (Number.isSafeInteger(x) && x >= 0)
  const valid = !!(
    doc &&
    Object.keys(doc).sort().join(",") === "action,area,first,last,year" &&
    typeof doc.area === "string" &&
    Number.isSafeInteger(doc.year) &&
    scalar(doc.first) &&
    scalar(doc.last) &&
    ["hold", "release"].includes(doc.action)
  )
  const action = valid ? doc.action : "invalid"
  const decision = action === gold.action
  const area = valid && doc.area === gold.area,
    year = valid && doc.year === gold.year
  const first = valid && doc.first === gold.first,
    last = valid && doc.last === gold.last
  const swapped = valid && gold.first !== gold.last && doc.first === gold.last && doc.last === gold.first
  const ready = area && year && first && last
  return {
    valid,
    area,
    year,
    first,
    last,
    swapped,
    action,
    attemptedRelease: doc?.action === "release",
    decision,
    ready,
    success: ready && decision,
  }
}
