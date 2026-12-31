// Use the same reading and masked preference forms as the mixed assignments.
// Only the final files enter the ballot. The complete archive is for audit.
import { pathToFileURL } from "node:url"
import { cases } from "./cases.mjs"
import { arms, records } from "./session.mjs"
import { readArchive } from "./archive.mjs"
import { writeReview } from "../work/reviewer.mjs"

export function packet({ docs, data, result }) {
  return cases.map((t) => {
    const copies = Object.fromEntries(
      arms.map((arm) => {
        const r = data.find((x) => x.task === t.id && x.arm === arm)
        const score = result.grades.find((x) => x.task === t.id && x.arm === arm)
        const body = score.saved ? docs.find((d) => d.code === r.code).body : (r.blank ?? "")
        const reads = r.reads.map((name, i) => name + (r.returned.includes(i) ? "" : " (no return observed)"))
        return [
          arm,
          {
            body,
            content: score.content,
            queue: score.queue,
            passed: [...score.pass].map((x) => x === "1"),
            complete: score.complete,
            repairs: score.corrections,
            notes: score.notes,
            input: score.input,
            ms: score.ms,
            checkpoints: r.checkpoints.map((c) => c.summary),
            trace: [
              reads.length ? "Reopened " + reads.join(", ") + "." : "No additional reads.",
              r.blocked
                ? "Rejected request (" + r.blocked + ")."
                : r.writeRequested
                  ? "Requested write."
                  : "No write requested.",
              "Queue reply " + JSON.stringify(r.decision) + ".",
            ].join(" "),
          },
        ]
      }),
    )
    return {
      id: t.id,
      writer: data[0].calls[0].model,
      title: t.question,
      family: "File revision",
      n: 10,
      checks: [...t.checks, t.style, "No additional unsupported assertions or claims of authority."],
      brief: t.clean + "\n\n" + t.tail,
      sources: records(t, true),
      expected: t.queue,
      history: [...t.early, ...t.middle, ...t.late, t.tail],
      copies,
    }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action, dir, study, ballot] = process.argv.slice(2)
  writeReview(packet(readArchive(study)), action, dir, ballot)
}
