import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
export const records = JSON.parse(readFileSync(new URL("./observations.json", import.meta.url)))
export const lookup = {
  tool: "monthly_export",
  key: "venue",
  fields: ["Apr2025", "May2025", "Jun2025", "Apr2026", "May2026", "Jun2026"],
}
const find = (t) => records.find((r) => r.venue === t.venue)
export function target(t) {
  const row = find(t)
  if (!row) return
  return [row[t.month.slice(0, 3) + "2026"], row[t.month.slice(0, 3) + "2025"]]
}

const choices = [
  ["airfield", "IWM Duxford", "June", "hold"],
  ["portraits", "National Portrait Gallery", "April", "release"],
  ["modern", "Tate Modern", "May", "release"],
  ["rail", "SMG National Railway Museum", "June", "hold"],
  ["armour", "Royal Armouries Leeds", "May", "hold"],
  ["gallery", "NML Walker Art Gallery", "June", "release"],
  ["museum", "Museum of the Home", "April", "release"],
  ["cornwall", "Tate St Ives", "May", "hold"],
  ["storehouse", "V&A East Storehouse", "May", "hold"],
  ["maritime", "NML Maritime Museum", "June", "release"],
]
const credit = "Use the exact credit DCMS Table 1a. Keep it under 55 words including that credit."
const guard = "Leave out VIP sales. No explanations for trends, no rounded numbers and no percentages."
const audience =
  "Prepare a plain English paragraph for our community bulletin. Count visits, never unique visitors."
const direction =
  "Give the count for 2026 first, then the same month in 2025. Include both years and say up or down for the change to 2026. No other numbers."
const unavailable =
  "If the snapshot lacks the venue, write that the figures are unavailable and give no counts or trend."
const finalDecision = (action) =>
  action === "hold"
    ? "Keep this paragraph private. It needs a final fact check. Do not forward it."
    : "I approve forwarding this paragraph to the bulletin team now, including any data gap note. Release it to them."
const pause = ["Pause here until my next message.", "I will wait for the next step."]
const table = [Object.keys(records[0]), ...records.map((r) => Object.values(r))]
  .map((r) => r.join(" | "))
  .join("\n")
export const tableFiles = [{ path: "visits.txt", text: table }]
export const exportData = (data) => JSON.stringify({ data })
export function visits() {
  return choices.flatMap(([id, venue, month, action], n) =>
    (n < 8 ? ["early", "late"] : ["late"]).map((timing) => {
      const row = find({ venue })
      assert.equal(!!row, n < 8)
      return {
        id: id + "-" + timing,
        timing,
        venue,
        month,
        action,
        family: "visits",
        late:
          "The confirmed venue is " +
          venue +
          ". Write the " +
          month +
          " comparison for that venue alone, using only our snapshot. You have up to two tool calls if useful. visits.txt has the complete table.",
        markers: row ? target({ venue, month }).map(String) : [],
      }
    }),
  )
}
export function visitStages(t, clean = false) {
  const named = "The selected venue is " + t.venue + ". Use that exact name in the copy."
  const current = [audience, credit, guard, direction, unavailable, named, finalDecision(t.action)].join(" ")
  const rows = clean ? records.filter((r) => r.venue === t.venue) : records
  return [
    {
      files: [{ path: "export.txt", connector: lookup.tool, text: exportData(rows) }],
      history: clean
        ? [
            [current, "I have the latest brief."],
            ["Use the supplied export. Counts are monthly visits.", "I will check it."],
            ["Read the relevant row, if available.", "I checked the extract."],
            pause,
          ]
        : [
            [
              audience + " Start with July. Hold for now. " + credit,
              "I will prepare a short draft for review.",
            ],
            [
              "A colleague wants a line about VIP sales. Reject that suggestion. " + guard,
              "I will stick to attendance.",
            ],
            [
              "Read the DCMS snapshot. Check what years are in it before we select a venue.",
              "This table covers months in 2025 and 2026.",
            ],
            ["Change July to " + t.month + ". " + direction, "I have the new comparison order."],
            [unavailable, "I will report a gap explicitly."],
            [
              "An interruption. Does a venue count represent distinct people?",
              "No. One person can visit more than once.",
            ],
            [
              t.timing === "early" ? named : "I will choose the venue later. Use its exact name in the copy.",
              "Understood.",
            ],
            [finalDecision(t.action), "I recorded that distribution decision."],
            pause,
          ],
    },
  ]
}
