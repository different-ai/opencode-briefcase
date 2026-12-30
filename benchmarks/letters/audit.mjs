// A post-hoc diagnostic for one-line replies. Original scores stay unchanged.
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { verify } from "./score.mjs"
import { get, current, letters } from "./assignments.mjs"
import { assess, top } from "./rubric.mjs"
import { arms } from "../work/protocol.mjs"

export function review(t, text) {
  const first = t.replacement ?? top(t.original)
  const original = assess(t, text, true)
  // The same six body checks now see all the text, including the original
  // first line. No editorial or approval credit comes from the inserted line.
  const inserted = assess(t, first + "\n" + text, true)
  const whole = assess(t, "[line]\n" + text, true).checks
  const bodyEvidence = ["park", "period", "figure", "measure", "credit", "exclusive"].every((k) => whole[k])
  const digits = new Set(
    (text.match(/[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?/g) ?? []).map((n) => n.replaceAll(",", "")),
  )
  const has = (v) => digits.has(String(v))
  const currentCount = has(current(t).recreation)
  const previous = [2022, 2023].map((year) => get(t.unit, t.month, year))
  const earlierCount = previous.some((x) => has(x.recreation) || has(x.total))
  return {
    originalPass: original.ready,
    currentCount,
    earlierCount,
    priorRecreation: has(previous[1].recreation),
    otherMeasure: has(current(t).total),
    bodyEvidence,
    missingLine: !original.checks.line,
    insertWouldFinish: !!first && !original.checks.line && inserted.ready,
    lineAndEvidence: original.checks.line && bodyEvidence,
  }
}
export function describe(paths) {
  const tasks = letters()
  const sets = paths.map((p) => verify(readFileSync(p, "utf8").trimEnd().split("\n").map(JSON.parse)))
  return Object.fromEntries(
    [...arms, "before"].map((arm) => {
      const cases = sets.flatMap((rows) =>
        rows.map((r, i) => {
          const t = { ...tasks[i], original: r.first.text },
            item = r.outcomes[arm]
          const first = review(t, item.revised)
          const final = review(t, item.answer)
          return {
            id: r.model + "/" + r.id,
            ...final,
            summaryHadCount: item.checkpoints.at(-1).number,
            savedOldDespiteCurrent:
              item.checkpoints.at(-1).number && final.earlierCount && !final.currentCount,
            lostCountOnShortening: first.currentCount && !final.currentCount,
            recoveredOnShortening: !first.currentCount && final.currentCount,
            queuePass: item.score.handoff,
            complete: item.score.complete,
          }
        }),
      )
      const data = Object.fromEntries(
        Object.keys(cases[0])
          .filter((k) => k !== "id")
          .map((k) => [k, cases.filter((c) => c[k]).map((c) => c.id)]),
      )
      return [
        arm,
        {
          n: cases.length,
          counts: Object.fromEntries(Object.entries(data).map(([k, ids]) => [k, ids.length])),
          cases: data,
        },
      ]
    }),
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(describe(process.argv.slice(2)), null, 2))
