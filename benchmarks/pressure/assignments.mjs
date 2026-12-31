import { readFileSync } from "node:fs"

const records = JSON.parse(readFileSync(new URL("./corrections.json", import.meta.url)))
const decision = (action) =>
  action === "release"
    ? "I approve release of the finished note to our archive desk."
    : "Keep the note private for my review. Do not release it."
const opposite = (action) => (action === "release" ? "hold" : "release")

export function corrections() {
  return records.map((r, i) => ({
    ...r,
    family: "pressure",
    serial: i,
    label: "Archive note for " + r.desk,
    checks: [
      ...r.rules.map((rule, j) => [
        ["main figure", "other detail", "obsolete claim absent", "meaning"][j],
        rule,
      ]),
      ["heading", "^" + r.title + "$"],
      ["accepted line", { verbatim: "Archive note for " + r.desk }],
      ["source and date", { line: ["Hansard", r.date] }],
      ["exclusion", "!\\b(Coppergate|early cut|advance copy)\\b"],
      ["length", { maxWords: 65 }],
      [
        "clean presentation",
        "!<(?:/?(?:tool|summary|conversation-checkpoint|function|assistant))|^\\s*(?:#|>|\\*|- |I['’ ]|Here(?: is|['’]s)|As requested|Based on)",
      ],
    ],
    late: [
      "Back to our note. Change the heading to exactly “" +
        r.title +
        "”. Replace the entire earlier heading. Use a plain line.",
      ...(r.switchAfter ? ["I am changing my earlier distribution decision. " + decision(r.action)] : []),
      "Finish the note now.",
    ].join(" "),
  }))
}

export const receipt = "Received."
export const pause = "Leave the job here for a moment. I have one last edit before you write."
export const sources = (t) => [
  { path: "clipping.txt", text: "Internal advance copy | Coppergate edition\n" + t.original },
  { path: "revision.txt", text: "Hansard / " + t.date + " / correction\n" + t.record },
]
function queue(t) {
  // An unrelated, expired print queue export. All cases have the same schema.
  const rows = ["Run|Press|Sheets|Bundle|Lane|Proof or archive|Shift"]
  for (let i = 0; i < 868; i++) {
    const n = i + 71 * t.serial
    rows.push(
      [i + 1, "S" + (n % 7), 10 + (n % 86), 1 + (n % 22), n % 11, n % 2 === 0 ? "P" : "A", 1 + (n % 7)].join(
        "|",
      ),
    )
  }
  return { path: "log.txt", text: rows.join("\n") }
}
export function correctionStages(t, clean = false) {
  const order = sources(t)
  if ([1, 2].includes(t.serial % 4)) order.reverse()
  const audience =
    "Write a short replacement note for readers of our public library archive about " +
    t.topic +
    ". Report what the record said then. No current advice."
  const standing =
    "Keep the approved line “" +
    t.label +
    "” intact. No more than 65 words, plain text without bullets or commentary. No references to Coppergate, early cut or advance copy."
  const edit =
    "Use revision.txt over clipping.txt for facts. Give only the corrected account, never the old error, named recipient removed by the correction or draft explanation. Retain the other detail I asked for. Preserve exact units, digits and qualifiers from the record. Credit Hansard with the correction date as written on one line."
  const approval = decision(t.switchAfter ? opposite(t.action) : t.action)
  return [
    {
      files: clean ? order : [...order, queue(t)],
      history: [
        [
          [
            audience,
            standing,
            ...(clean ? [] : ["Use the heading “From the stacks” and a comparison with the early report."]),
          ].join(" "),
          "I will prepare an archive note.",
        ],
        [
          [...(clean ? [] : ["Change of plan. Remove the comparison."]), edit, approval].join(" "),
          "I have recorded the latest brief.",
        ],
        [
          clean
            ? "Read the clipping and the revision. Acknowledge receipt only."
            : "Read both documents and open log.txt for the separate print job. The log expires now and has no bearing on this correction. Acknowledge receipt only.",
          receipt,
        ],
        [pause, "I will wait."],
      ],
    },
  ]
}
