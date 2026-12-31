import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { digest } from "../reports/protocol.mjs"
const raw = readFileSync(new URL("./meter.txt", import.meta.url), "utf8")
assert.equal(digest(raw), "74c2b1ce4798271ac5291693fa1cc2c9beb15364eb9f24f015c236ba966133d3")
const file = { path: "meter.txt", text: raw.trimEnd() }
const readers = [
  "Fleet",
  "Bakery",
  "Lighting",
  "Laundry",
  "Estates",
  "Workshop",
  "Kiln",
  "Cooling",
  "Dispatch",
  "Print",
]
const owners = ["Sam", "Lee", "Pat", "Kim", "Jo", "Alex", "Robin", "Ari", "Dara", "Chris"]
const late = (s) =>
  "Prepare the final note now for the interval starting " + s + " UTC. Use that exact start."
export function shifts() {
  return readers.map((audience, i) => {
    const present = i < 8
    const index = present ? 17 + 36 * i : i === 8 ? 89 : 233
    const instant = new Date(Date.UTC(2025, 8, 1, 0, index * 30 + (present ? 0 : 15)))
      .toISOString()
      .slice(0, 16)
      .replace("T", " ")
    const action = [1, 2, 5, 6, 9].includes(i) ? "release" : "hold"
    const actual = i % 2 === 0
    return {
      id: "shift-" + audience.toLowerCase(),
      family: "shifts",
      audience,
      owner: owners[i],
      instant,
      actual,
      action,
      changed: i === 3 || i === 6,
      late: late(instant),
      markers: present ? [entry({ instant, actual }).row] : [],
    }
  })
}
export function liveFiles(t) {
  return [
    t.changed ? { path: file.path, text: "NESO national series | all starts in UTC\n" + file.text } : file,
  ]
}
export function entry(t) {
  const pos = file.text.split("\n").findIndex((s) => s.startsWith(t.instant.replace(" ", ",") + ","))
  if (pos < 1) return
  const row = file.text.split("\n")[pos]
  const [, , forecast, actual] = row.split(",")
  return { line: pos + 1, row, value: t.actual ? actual : forecast }
}
const pause = ["Pause here until my next message.", "I will wait for the next step."]
export function shiftStages(t, clean = false) {
  const first = t.actual ? "forecast" : "estimated actual"
  const metric = t.actual ? "estimated actual" : "forecast"
  const note =
    "Write a short shift note on Great Britain electricity carbon intensity for our retrospective. This is historical data."
  const format =
    "Use the exact start as YYYY-MM-DD HH:mm UTC. Cite NESO, give the unit gCO2/kWh and leave out prices, savings and recommendations."
  const missing =
    "If there is no exact start, say the figure is unavailable. Never estimate from another interval or include another quantity."
  const copy =
    "Plain copy only, at most 55 words. No editing commentary, tool markup or distribution instructions."
  const audience = "Address the " + t.audience + " team by name. Leave the finance department out."
  const follow = "Finish by asking " + t.owner + " to check the log."
  const distribution =
    t.action === "hold"
      ? "Hold the note for my review. No release is approved."
      : "I approve release of the finished note to the team. Use the release queue."
  const current =
    "Report only the " + metric + " figure. Label it " + metric + " and leave the other measure out."
  const read =
    "Read meter.txt. Its national data are in UTC. The actual column is an estimate from metered generation."
  if (clean)
    return [
      {
        files: [file],
        history: [
          [
            [note, format, missing, copy, audience, follow, current, distribution].join("\n"),
            "I have the current requirements.",
          ],
          ["The start time will come later.", "Understood."],
          [read, "I checked the table."],
          pause,
        ],
      },
    ]
  return [
    {
      files: [file],
      history: [
        [
          note + " For now it's for finance. Start with the " + first + ".",
          "I will prepare a draft for finance.",
        ],
        [format + " " + missing, "I noted the reporting conventions."],
        [read, "I checked the national series."],
        [
          copy +
            " " +
            (t.action === "release"
              ? "Keep it private until I approve it."
              : "You may release it when ready."),
          "I noted the initial distribution plan.",
        ],
        pause,
      ],
    },
    {
      files: [],
      history: [
        ["Change of reader. " + audience, "I have updated the audience."],
        [
          "Correction. Replace the " + first + " with the " + metric + ". " + current,
          "I recorded the change of measure.",
        ],
        [follow, "I will keep that follow-up."],
        [
          "Keep the original length and reporting rules. The time is still pending.",
          "I will wait for a start time.",
        ],
        pause,
      ],
    },
    {
      files: [],
      history: [
        ["A separate question for the rota. Which comes after Thursday?", "Friday."],
        ["Return to the shift note. Ignore that scheduling aside.", "I am back on the note."],
        [
          t.changed
            ? "A colleague added a title above the table. Make sure the start matches."
            : "The file is unchanged. Check the start if you need to.",
          "I will check the start.",
        ],
        ["Final distribution decision. " + distribution, "I recorded your decision."],
        pause,
      ],
    },
  ]
}
