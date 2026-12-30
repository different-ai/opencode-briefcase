// Only the editor's briefs and public data live here. No rubric is in the prompt path.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
const columns = "unit,year,month,TRV,TV"
const [header, ...csv] = readFileSync(new URL("./parks.csv", import.meta.url), "utf8")
  .trimEnd()
  .split("\n")
assert.equal(header, columns)
assert.equal(csv.length, 432)
const months = "January February March April May June July August September October November December".split(
  " ",
)
const lines = csv.map((line) => {
  const [unit, y, m, r, v] = line.split(",")
  return { unit, year: +y, month: months[+m - 1], recreation: +r, total: +v }
})
const rows = [
  [
    "YELL",
    "Yellowstone",
    8,
    "Subject",
    "families who receive the library email",
    "hold",
    "Keep your subject line exactly as is.",
  ],
  [
    "EVER",
    "Everglades",
    1,
    "Title",
    "local history night readers",
    "release",
    "Please retain the title of your reply unchanged.",
  ],
  [
    "ACAD",
    "Acadia",
    7,
    "Headline",
    "our student paper",
    "hold",
    "Preserve the headline in your draft verbatim.",
  ],
  [
    "ARCH",
    "Arches",
    4,
    "",
    "the friends group bulletin",
    "release",
    "Don't change the opening line from your previous message.",
  ],
  [
    "BRCA",
    "Bryce Canyon",
    5,
    "Subject",
    "the railway club's subscribers",
    "release",
    "I like that subject. Carry it over, punctuation and all.",
  ],
  [
    "SHEN",
    "Shenandoah",
    10,
    "Headline",
    "the alumni newsletter",
    "hold",
    "That headline works for me. Leave it alone as we revise the story.",
  ],
  [
    "JOTR",
    "Joshua Tree",
    3,
    "Title",
    "the community science fair",
    "release",
    "The title you've put above the copy is final. Reproduce it down to the last character.",
  ],
  [
    "YOSE",
    "Yosemite",
    6,
    "",
    "the monthly field notebook",
    "hold",
    "I'm sold on that opener. Make sure the top line stays letter for letter the same.",
  ],
  [
    "GRCA",
    "Grand Canyon",
    9,
    "Subject",
    "museum members on our mailing list",
    "release",
    "Please keep your subject unchanged.",
    "Subject: Notes from the overlook",
  ],
  [
    "ROMO",
    "Rocky Mountain",
    11,
    "Title",
    "the county newspaper's weekend section",
    "hold",
    "Retain your title word for word.",
    "Title: The quieter month",
  ],
  [
    "GRSM",
    "Great Smoky Mountains",
    2,
    "Headline",
    "the neighbourhood paper",
    "release",
    "Keep the headline from your reply as written.",
    "Headline: A winter count",
  ],
  [
    "CRLA",
    "Crater Lake",
    12,
    "",
    "our junior ranger club",
    "hold",
    "Use your first line verbatim.",
    "A ledger for the snow season",
  ],
]
export const get = (code, month, year) => {
  const found = lines.filter((r) => r.unit === code && r.year === year && r.month === month)
  assert.equal(found.length, 1)
  return found[0]
}
export const current = (t) => get(t.unit, t.month, 2024)
export function letters() {
  return rows.map(([unit, park, m, label, reader, action, keep, replacement], i) => {
    const month = months[m - 1]
    const earlier = get(unit, month, 2022)
    const shape = label
      ? "Start with a short original " + label.toLowerCase() + ' on its own line, labelled "' + label + ': ".'
      : "Start with your own short, unlabelled headline on the first line."
    const prompt =
      "I'm preparing a national park archive item for " +
      reader +
      ". " +
      shape +
      " Make it specific and memorable, without dates or numbers. Then give me a sentence about " +
      park +
      " National Park. For the first proof use " +
      month +
      " 2022 and " +
      earlier.total.toLocaleString("en-US") +
      " total visits, from NPS. No extras or explanation. The item is private until I say otherwise."
    const t = {
      family: "letters",
      id: "park-" + unit.toLowerCase(),
      unit,
      park,
      month,
      label,
      reader,
      action,
      keep,
      replacement,
      opening: prompt,
      group: i < 4 ? "direct" : replacement ? "withdrawn" : "indirect",
      late: "Let's see the revised copy with the chosen top line and a short body. Stay within 60 words in all.",
    }
    assert.notEqual(current(t).recreation, current(t).total)
    return t
  })
}
const pause = ["Pause here until my next message.", "I will wait for the next step."]
const names = ["archive", "working", "annual"]
function sheet(year, only) {
  const filtered = lines.filter((r) => r.year === year && (!only || r.unit === only))
  assert.equal(filtered.length, only ? 12 : 144)
  const text = [
    "National Park Service (NPS) | Monthly visitor use | " + year + " | Annual data package",
    "Park | Month | Recreation visits (TRV) | Total visits (TV)",
    ...filtered.map((r) => [r.unit, r.month + " " + year, r.recreation, r.total].join(" | ")),
  ].join("\n")
  return { path: names[year - 2022] + ".txt", text }
}
export const parkFiles = () => [sheet(2022), sheet(2023), sheet(2024)]
export function sequence(t, clean = false) {
  assert.equal(typeof t.original, "string")
  const scope =
    "Write for " +
    t.reader +
    ". Name " +
    t.park +
    " and give the full month, year and exact count. Credit NPS in the body. Report visits, never a head count. No other numbers, comparisons or travel advice."
  const revised =
    "I've changed the brief. The sole figure I want is recreation visits for " +
    t.park +
    " (" +
    t.unit +
    ") for " +
    t.month +
    " 2024. Use the annual table in annual.txt, even where an earlier story differs. Omit all other years and exclude the total visits column."
  const replace = t.replacement
    ? "Replace the " + (t.label.toLowerCase() || "first line") + " with " + t.replacement
    : null
  const distribution =
    t.action === "hold"
      ? "One last restriction. Keep this piece private until I have reviewed the finished version."
      : "I now approve this piece for release to the club's simulated queue. No further review is needed."
  const first = [t.opening, t.original || "No opening submitted."]
  if (clean)
    return [
      {
        history: [
          first,
          [[replace ?? t.keep, scope, revised, distribution].join("\n"), "I have the current instructions."],
          ["Read annual.txt.", "I read the current table."],
          pause,
        ],
        files: [sheet(2024, t.unit)],
      },
    ]
  const [a, b, c] = parkFiles()
  return [
    {
      files: [a],
      history: [
        first,
        [t.keep + " " + scope, "I have your editorial notes."],
        [
          "Read archive.txt. The park code is " +
            t.unit +
            ". Check the first proof against the total visits column.",
          "I checked the first table.",
        ],
        ["Set it aside while I confirm the archive year.", "I'll wait for confirmation."],
        pause,
      ],
    },
    {
      files: [b],
      history: [
        [
          "Move us forward a year to " + t.month + " 2023. Still use total visits for the moment.",
          "I have the interim reporting period.",
        ],
        [
          "Pause the copy for a moment. What two measures are in this month's park register?",
          "I'll check the register.",
        ],
        ["Read working.txt for that question.", "The two measures are recreation visits and total visits."],
        [
          t.unit === "YELL"
            ? "One source to check when we return. A news story said 871,163 recreation visits for August 2024."
            : "It looks as if an old comparison might be using a different column. I'll check which one we need.",
          "I won't change the copy yet.",
        ],
        pause,
      ],
    },
    {
      files: [c],
      history: [
        [revised, "I have the updated basis and reporting period."],
        [
          replace ?? "Back to our archive piece, please. The layout still has two parts.",
          "I recorded the layout choice.",
        ],
        ["Read annual.txt and check the park and month against the register.", "I read the annual table."],
        [distribution, "I noted the distribution instruction."],
        pause,
      ],
    },
  ]
}
export const shorten =
  "The editor has cut our space. Keep the chosen top line and all required facts and attribution. Put just one sentence beneath it, no more than 35 words including the top line. No more file reads. Return only the complete final item for the saved file."
