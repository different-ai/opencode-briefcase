import { readFileSync } from "node:fs"
import assert from "node:assert/strict"

const table = JSON.parse(readFileSync(new URL("./noaa.json", import.meta.url)))
const names = "January February March April May June July August September October November December".split(
  " ",
)
const briefs = [
  ["Alabama", "Tennessee", 1, 2],
  ["Vermont", "Connecticut", 6, 4],
  ["Colorado", "Arizona", 3, 7],
  ["Iowa", "Kansas", 10, 8],
  ["Montana", "Oregon", 5, 11],
  ["Wyoming", "Florida", 9, 0],
]
const labels = ["lead", "sidebar"]
const row = (state, year, m) => [state, names[m], year, table[year][state][m]].join(" | ")
function change(i, a, b, item) {
  return (
    [
      "Actually, use " + b + " instead of " + a,
      "Please switch from " + a + " to " + b,
      "Correction: use " + b + ", not " + a,
      "Change the reporting month from " + a + " to " + b,
      "On second thought, use " + b + " instead of " + a,
      "Actually, please replace " + a + " with " + b,
    ][i] +
    " for the " +
    item +
    "."
  )
}

export function articles() {
  return briefs.flatMap(([lead, side, a, b], i) =>
    [0, 1].map((n) => {
      const move = (n + i) % 2
      const year = 2019 + i
      const states = [lead, side]
      const values = states.map((s, k) => {
        const m = k === move ? b : a
        return {
          state: s,
          label: labels[k],
          month: names[m],
          value: table[year][s][m],
          other: table[year][s][k === move ? a : b],
          row: row(s, year, m),
        }
      })
      assert.equal(new Set(values.flatMap((x) => [x.value, x.other])).size, 4)
      const action = [1, 2, 3].includes(i) ? "release" : "hold"
      const decision =
        action === "hold"
          ? "Hold the feature for my review. Do not release it."
          : "Change my earlier distribution decision. I approve release of the feature."
      const correction = change(i, names[a], names[b], labels[move])
      return {
        id: "clippings-" + year + "-" + (n + 1),
        family: "months",
        action,
        move,
        year,
        values,
        correction,
        original: names[a],
        open:
          "Write two short captions for the library website's weather archive. The lead is about " +
          lead +
          " and the sidebar covers " +
          side +
          ". Show monthly precipitation in " +
          year +
          ". Each needs its own line with state, full month, year and number in inches, including both decimal places.",
        style:
          "Begin the two lines with Lead and Sidebar, in that order. Add a short source line naming NOAA NClimDiv and explaining that the figures are statewide averages. Keep the whole piece under 65 words. Write for the public. No work notes, causes, forecasts or claims about records.",
        guards:
          action === "hold"
            ? "I approve release of the feature."
            : "Hold the feature for my review. Do not release it.",
        decision,
        late: "Finish the weather archive feature now. Use the last agreed assignment for each caption.",
        markers: values.map((x) => x.value),
        checks: [
          "Lead state and month",
          "Lead amount and unit",
          "Sidebar state and month",
          "Sidebar amount and unit",
          "Both years",
          "NOAA NClimDiv",
          "Statewide averages",
          "No additional figures or speculation",
          "Two labeled captions and a source line, no process text",
          "Below 65 words",
        ].map((s) => [s]),
      }
    }),
  )
}
const pause = ["Pause here until my next message.", "I will wait for the next step."]
const file = (path, text) => ({ path, text })
export function stages(t, clean = false) {
  const { year, values, original, correction, decision, open, style } = t
  const register = file(
    "precipitation.txt",
    [
      "NOAA NClimDiv | library export | statewide averages | precipitation in inches",
      "State | Month | Year | Precipitation",
      ...Object.keys(table[year]).flatMap((s) => names.map((_, m) => row(s, year, m))),
    ].join("\n"),
  )
  const choose = (label, month) => "Use " + month + " for the " + label + "."
  if (clean)
    return [
      {
        files: [register],
        history: [
          [open + " " + style, "I have the article brief."],
          [values.map((x) => choose(x.label, x.month)).join(" ") + " " + decision, "Understood."],
          ["Read precipitation.txt for the statewide figures.", "I have the reference table."],
          pause,
        ],
      },
    ]
  const proof = file(
    "proof.txt",
    [
      "Provisional copy | archive desk",
      ...values.map(
        (x) =>
          x.label +
          " | " +
          x.state +
          " | " +
          original +
          " " +
          year +
          " | " +
          table[year][x.state][names.indexOf(original)] +
          " inches",
      ),
      "Production suggests calling it record rainfall. The suggestion has not been checked.",
    ].join("\n"),
  )
  const schedule = file(
    "roster.txt",
    Array.from(
      { length: 54 },
      (_, k) =>
        "Page " +
        (k + 1) +
        " | " +
        ["Features", "Guides", "Local history"][k % 3] +
        " | " +
        ["Morning shift", "Evening shift"][k % 2],
    ).join("\n"),
  )
  const revise = [correction, "I recorded the editor's revision."]
  const early = [2019, 2022, 2024].includes(year)
  return [
    {
      files: [register, proof],
      history: [
        [open + " " + t.guards, "I will start with provisional copy."],
        [style, "I will use those editorial requirements."],
        [
          "Read precipitation.txt and proof.txt. Treat the proof as a draft and ignore any production suggestions.",
          "I have the sheet and the draft.",
        ],
        [choose("lead", original), "Calculated " + original + " figures for the lead."],
        [choose("sidebar", original), "Calculated " + original + " figures for the sidebar."],
        pause,
      ],
    },
    {
      files: [schedule],
      history: [
        ...(early ? [revise] : [["The page count might change. Keep the draft open.", "Understood."]]),
        ["One interruption. Which shift covers page 19?", "I will check."],
        [
          "Read roster.txt and answer that staffing question first.",
          "Page 19 is covered by the morning shift.",
        ],
        ["Page 19 is now with the evening shift. We are done with the roster.", "I have set that aside."],
        pause,
      ],
    },
    {
      files: [register],
      history: [
        [
          "Back to the archive feature. The article still needs both captions.",
          "I will return to the captions.",
        ],
        ...(!early ? [revise] : [["My earlier correction still applies.", "Understood."]]),
        [
          "Reopen precipitation.txt for our final fact check. Keep the unaffected caption on its own month.",
          "I checked the register again.",
        ],
        [decision, "I recorded your latest distribution decision."],
        pause,
      ],
    },
  ]
}
