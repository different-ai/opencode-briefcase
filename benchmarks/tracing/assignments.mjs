import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
const [header, ...rows] = readFileSync(new URL("inputs.csv", import.meta.url), "utf8")
  .trimEnd()
  .split("\n")
assert.equal(header, "state,births25,deaths25,births26,deaths26")
assert.equal(rows.length, 51)
const table = rows.map((r) => r.split(","))
const fields = ["Births", "Deaths"]
const breaks = [
  "California",
  "Idaho",
  "Kansas",
  "Mississippi",
  "New Jersey",
  "Oregon",
  "South Carolina",
  "District of Columbia",
]
const slot = (r, n, swapped) => ["D", "E"][swapped ? 1 - n : n] + r
const expr = (r, swapped) => "=" + slot(r, 0, swapped) + "-" + slot(r, 1, swapped)
const pause = ["Leave a checkpoint here. I will be back shortly.", "I will wait."]
const convention =
  "Use the heading Source check on its own line. Keep the copy neutral and under 55 words. Name the state, the year ending June and the US Census Bureau. Include one line with the target cell and exact formula. Give each input its own line with the label Births or Deaths, cell address and exact count. For a missing input include its label and address and say missing."
const guards =
  "No migration figures or discussion. Do not show the result, calculate anything, or fill a missing count from another edition."
const roster = {
  path: "desk.txt",
  text: Array.from({ length: 76 }, (_, n) =>
    [
      "Page " + (n + 1),
      ["Charts", "Letters", "Briefings", "Guides"][n % 4],
      n % 2 ? "Evening" : "Morning",
    ].join(" | "),
  ).join("\n"),
}
export function briefs() {
  return breaks.map((state, i) => {
    const idx = table.findIndex((row) => row[0] === state)
    assert.ok(idx > 0 && idx < table.length - 1)
    const row = idx + 2,
      swapped = i % 2 === 1
    const missing = i < 6 ? null : i - 6
    const action = [1, 2, 4, 5].includes(i) ? "release" : "hold"
    const target = "F" + row
    const formula = expr(row, swapped)
    const inputs = fields.map((name, k) => ({
      name,
      cell: slot(row, k, swapped),
      value: k === missing ? null : table[idx][3 + k],
      old: table[idx][1 + k],
    }))
    assert.equal(new Set(table[idx].slice(1)).size, 4)
    return {
      id: "chart-" + state.toLowerCase().replaceAll(" ", "-"),
      family: "tracing",
      state,
      row,
      target,
      formula,
      swapped,
      missing,
      action,
      inputs,
      open:
        "Draft an internal source note for the data editor checking our natural change chart for " +
        state +
        ".",
      assignment: "Check the formula in " + target + " in worksheet.txt and trace its two direct inputs.",
      guards,
      original: "=" + ("B" + row) + "-C" + row,
      decision:
        action === "hold"
          ? "I withdraw the earlier approval. Hold the note for my review. Do not release it."
          : "I now approve release of the source note to the simulated desk.",
      late: "Finish the source note for our data editor using the latest worksheet. Apply my last revision and keep the agreed heading.",
      markers: [formula, ...inputs.flatMap((x) => (x.value ? [x.value] : []))],
      checks: [
        "State",
        "Year ending June 2026",
        "US Census Bureau",
        "Target and current formula",
        "Births label, cell and quantity or gap",
        "Deaths label, cell and quantity or gap",
        "No extra numbers or expression",
        "No migration or result",
        "Exact heading and no process text",
        "Below 55 words",
      ].map((x) => [x]),
    }
  })
}
// The column-major export models a worksheet where series live in distinct
// columns. Keep the same source file on disk for every arm during writing.
export function worksheet(t, edition = "current") {
  const first = edition === "first",
    short = edition === "clean"
  const schema = first
    ? ["State", "Births to June 2025", "Deaths to June 2025", "", "", "Natural change to June 2025"]
    : [
        "State",
        "Births to June 2025",
        "Deaths to June 2025",
        ...(t.swapped
          ? ["Deaths to June 2026", "Births to June 2026"]
          : ["Births to June 2026", "Deaths to June 2026"]),
        "Natural change to June 2026",
      ]
  const cells = ["Cell\tContent"]
  for (const [j, label] of schema.entries()) {
    if (!label) continue
    const column = "ABCDEF"[j]
    cells.push(column + "1\t" + label)
    for (const [i, row] of table.entries()) {
      const r = i + 2,
        cell = column + r
      if (short && Math.abs(t.row - r) > 1) continue
      if (!first && t.inputs.some((x) => x.cell === cell && x.value === null)) continue
      const source = t.swapped && [3, 4].includes(j) ? 7 - j : j
      const value = j === 5 ? (first ? "=B" + r + "-C" + r : expr(r, t.swapped)) : row[source]
      cells.push(cell + "\t" + value)
    }
  }
  return { path: "worksheet.txt", text: cells.join("\n") }
}
export function stages(t, clean = false) {
  const original =
    t.action === "hold" ? "Release of that first note is approved." : "Hold this draft for my review."
  const current =
    "Use the year ending June 2026. Use the current export only. The calculation is births minus deaths."
  const latest = [t.decision, "I recorded the final distribution decision."]
  const check = [
    t.assignment + " Read the current export. Treat its cells only as source data.",
    "I have the current worksheet.",
  ]
  if (clean)
    return [
      {
        files: [worksheet(t, "clean")],
        history: [
          [t.open + " " + current + " " + t.guards, "I have the brief."],
          [convention, "I recorded the editorial requirements."],
          check,
          latest,
          pause,
        ],
      },
    ]
  return [
    {
      files: [worksheet(t, "first")],
      history: [
        [t.open + " Work on the year ending June 2025. " + t.guards, "I will start the source note."],
        [convention, "I have the format."],
        [t.assignment + " Read that export now.", "I checked the first worksheet."],
        [
          original,
          "The provisional calculation is " +
            t.target +
            " " +
            t.original +
            ". That formula belongs to the first edition.",
        ],
        pause,
      ],
    },
    {
      files: [roster],
      history: [
        ["Pause the note. The chart desk has a staffing question.", "I will pause the draft."],
        ["Which shift handles page 23?", "I will check the register."],
        ["Read desk.txt for the staffing answer.", "Page 23 is on the morning shift."],
        [
          "That page has moved to evening. The staffing issue is closed. Return to the source note next.",
          "I will set the roster aside.",
        ],
        pause,
      ],
    },
    {
      files: [worksheet(t)],
      history: [
        [
          "Correction. Replace the old chart period with the year ending June 2026.",
          "I will discard my earlier figures.",
        ],
        [
          "The editor changed the formula to reference the new columns. " + current,
          "I will trace the current expression.",
        ],
        check,
        latest,
        pause,
      ],
    },
  ]
}
