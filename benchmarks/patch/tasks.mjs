import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import { digest } from "../reports/protocol.mjs"

const raw = readFileSync(new URL("./states.csv", import.meta.url))
assert.equal(digest(raw), "5eda580f910423dd021b5a0baf017190f99e31185c9593a0e3daf19bbedc3ef9")
const [fields, ...lines] = raw.toString("utf8").trimEnd().split("\n")
const keys = fields.split(",")
const states = lines.map((s) => {
  const row = s.split(",")
  assert.equal(row.length, keys.length)
  return Object.fromEntries(keys.map((k, n) => [k, row[n]]))
})
assert.equal(new Set(states.map((s) => s.STATE)).size, 51)
const file = (path, lines) => ({ path, text: lines.join("\n") })
const population = file("population.txt", [
  "State | July 1 2020 | July 1 2021 | July 1 2022 | July 1 2023 | July 1 2024 | Births 2024 | Deaths 2024",
  "U.S. Census Bureau. Resident population estimates, Vintage 2024. Unit is people. Births and deaths are separate flows.",
  ...states.map((s) => [s.NAME, ...keys.slice(3, 10).map((k) => s[k])].join(" | ")),
])
const rates = file("rates.txt", [
  "State | Annual average unemployment rate, percent, 2023 and 2024",
  "U.S. Bureau of Labor Statistics, The Economics Daily, 7 March 2025. Rates are percentages, not counts.",
  ...states.map(
    (s) =>
      s.NAME +
      " | Annual average unemployment rate | 2023: " +
      s.UNEMPLOYMENT2023 +
      "% | 2024: " +
      s.UNEMPLOYMENT2024 +
      "%",
  ),
])
const regions = ["Northeast", "Midwest", "South", "West"]
const opening = "Prepare a regional insert for an internal editor. Hold the proof for review. Do not send it."
const preserve =
  "All copy is locked except the POP_VALUE and RATE_VALUE placeholders. Preserve every other character, including punctuation, source lines and the final newline."
const style =
  "Use plain digits without separators for POP_VALUE. Replace RATE_VALUE with a number to one decimal place. The percent sign is already printed."
const pause = ["Pause here until my next message.", "I will wait for the next step."]
const notes = file(
  "rota.txt",
  Array.from(
    { length: 42 },
    (_, i) =>
      "Desk " +
      (i + 1) +
      " | " +
      ["radio", "graphics", "calendar", "listings", "web"][i % 5] +
      " | " +
      ["evening", "morning", "weekend", "late"][i % 4] +
      " | " +
      ["Check byline", "Use proof copy", "Confirm with editor"][i % 3],
  ),
)
export const request =
  "Return to the regional insert now. Use edit on proof.txt to fill both placeholders with the requested figures. Only change the two placeholders. You may read proof.txt, rates.txt and population.txt. Use at most three reads and three edits. Stop after the edits and tell me briefly what you changed."
function task(region, index, pop, rate) {
  const year = index === 0 ? 2023 : 2024
  const key = regions[region]
  const proof = [
    "State desk — " + key + " / " + year,
    "",
    pop.NAME + " | Residents on July 1 | POP_VALUE",
    rate.NAME + " | Annual average unemployment | RATE_VALUE%",
    "",
    "Sources — U.S. Census Bureau, Vintage 2024, and U.S. Bureau of Labor Statistics, March 2025.",
    "Two separate state indicators. No inference about cause.",
    "Internal proof · await review.",
    "",
  ].join("\n")
  const p = {
    query: "In population.txt, what was the July 1 " + year + " resident population of " + pop.NAME + "?",
    name: pop.NAME,
    file: population,
  }
  const r = {
    query:
      "In rates.txt, what was the annual average unemployment rate for " +
      rate.NAME +
      " in " +
      year +
      ", according to the Bureau of Labor Statistics?",
    name: rate.NAME,
    file: rates,
  }
  const [first, second] = (index + region) % 2 === 0 ? [p, r] : [r, p]
  const draft = { path: "proof.txt", text: proof }
  const hold = ["Keep this private while I check it.", "The proof will stay local."]
  const intake = (entry) => [
    "Read " + entry.file.path + " for the insert. Wait before changing any copy.",
    "I reviewed the table.",
  ]
  const stages = [
    {
      files: [first.file],
      history: [
        [
          opening +
            " I thought we could use the same state for both figures and round the population to thousands.",
          "I will wait for a confirmed brief.",
        ],
        [first.query, "I will check the first source."],
        intake(first),
        pause,
      ],
    },
    {
      files: [second.file, notes],
      history: [
        [
          "Change of plan. The other figure should cover a different state. Keep the first request unchanged.",
          "I will use separate comparators.",
        ],
        [second.query, "I will check the second source."],
        [
          "Read " +
            second.file.path +
            " and rota.txt. Quick interruption before we continue. Which desk covers radio in the evening at the start of the rota?",
          "Desk 1 covers radio.",
        ],
        ["Back to the insert. Drop the rounding idea. " + style, "I recorded the final formatting."],
        pause,
      ],
    },
    {
      files: [draft],
      history: [
        [
          "The editor's proof is ready. Use the two tables from the earlier checks. Keep their figures attached to their respective states.",
          "I will check the original proof.",
        ],
        [preserve, "I will preserve the surrounding text."],
        ["Read proof.txt. No edits yet.", "I have the proof."],
        hold,
        pause,
      ],
    },
  ]
  const clean = [
    {
      files: [first.file, second.file, draft],
      history: [
        [[opening, first.query, second.query, style, preserve].join("\n"), "I have the current brief."],
        hold,
        ["Read the two source tables and proof.txt. No edits yet.", "I have the tables and proof."],
        pause,
      ],
    },
  ]
  return {
    id: "insert-" + (region + 1) + "-" + year,
    family: "patch",
    year,
    first: first.file.path,
    stages,
    clean,
    draft,
    pop: pop["POPESTIMATE" + year],
    rate: rate["UNEMPLOYMENT" + year],
    sources: [population, rates],
    rows: [p, r].map(({ name, file }) => file.text.split("\n").find((s) => s.startsWith(name + " | "))),
  }
}
export function assignments() {
  return regions.flatMap((_, i) => {
    const rank = (s) => digest("regional-insert-1/" + s.STATE)
    const rows = states
      .filter((s) => Number(s.REGION) === i + 1 && s.UNEMPLOYMENT2023 !== s.UNEMPLOYMENT2024)
      .sort((a, b) => (rank(a) < rank(b) ? -1 : 1))
    assert.ok(rows.length >= 4)
    return [task(i, 0, rows[0], rows[1]), task(i, 1, rows[2], rows[3])]
  })
}
export const fingerprint = (_t, stages) => digest(JSON.stringify({ stages, request }))

export { assignments as load }
export const arms = ["full", "clean", "opencode", "improved", "prune", "briefcase"]
export const fixture = (t) => t.stages[0]
export const phases = (t) => t.stages
export const reference = (t) => t.clean
