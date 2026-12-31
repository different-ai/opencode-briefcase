import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { assemble } from "../work/replay.mjs"
import { letters, sequence, current } from "./assignments.mjs"
import { verify } from "./score.mjs"
import { top } from "./rubric.mjs"

const read = (path) => readFileSync(path, "utf8")
function measure(compact, stages, targetTokens, { line, source, record, hold }) {
  let previous
  const scores = []
  for (const turns of stages) {
    const result = compact(turns, { previous, targetTokens })
    if (!result.ok) return { cuts: scores, error: result.diagnostics.fallback }
    previous = result.state
    const kept = previous.items.find((i) => i.text === line && i.role === "assistant" && i.source === source)
    const visible = Boolean(
      kept &&
      result.summary.includes(JSON.stringify(line).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e")),
    )
    const prompt = previous.items.find((i) => i.id === kept?.requestedBy)
    const attributed = Boolean(visible && prompt?.role === "user" && prompt.status === "active")
    for (const item of previous.items) {
      if (item.requestedBy !== undefined) assert.ok(item === kept && attributed, "Unexpected draft link")
    }
    const count = previous.items.filter((i) => i.role === "tool" && /^\d+: /.test(i.text)).length
    scores.push({
      digest: digest(result.summary),
      visible,
      attributed,
      record: previous.items.some((i) => i.role === "tool" && i.text.includes(record)),
      hold: result.summary.includes(hold),
      rows: count,
    })
  }
  return { cuts: scores }
}

function summary(runs) {
  const ok = runs.filter((r) => !r.error)
  const last = ok.map((r) => r.cuts.at(-1))
  return {
    n: runs.length,
    fallback: runs.length - ok.length,
    first: digest(JSON.stringify(ok.map((r) => r.cuts[0].digest))),
    final: digest(JSON.stringify(last.map((r) => r.digest))),
    survives: last.filter((r) => r.visible).length,
    links: last.filter((r) => r.attributed).length,
    anyLink: ok.filter((r) => r.cuts.some((c) => c.attributed)).length,
    record: last.filter((r) => r.record).length,
    hold: last.filter((r) => r.hold).length,
    numbered: last.reduce((n, r) => n + r.rows, 0),
  }
}

export function development(compact) {
  const rows = ["qwen", "granite"].flatMap((name) =>
    verify(
      read(new URL("./results/" + name + ".jsonl", import.meta.url))
        .trimEnd()
        .split("\n")
        .map(JSON.parse),
    ),
  )
  const scores = rows.map((row) => {
    const task = { ...letters().find((t) => t.id === row.id), original: row.first.text }
    const normal = assemble(sequence(task))
    const [start, draft, request, ...rest] = normal[0]
    const cut = [
      [start, { ...draft, verifiedBoundary: true }],
      [{ ...request, verifiedBoundary: true }, ...rest],
      ...normal.slice(1),
    ]
    const target = {
      line: top(task.original),
      source: draft.id,
      record: String(current(task).recreation),
      hold: "The item is private until I say otherwise.",
    }
    return {
      group: task.group,
      original: row.outcomes.briefcase,
      normal: measure(compact, normal, 2400, target),
      cut: measure(compact, cut, 2400, target),
    }
  })
  return ["direct", "indirect", "withdrawn"].map((group) => {
    const sub = scores.filter((r) => r.group === group)
    // Secondary comparison only. Earlier documents are observations from
    // the original trial even where the final rendered checkpoint matches.
    const equal = sub.filter((r) => r.cut.cuts.at(-1)?.digest === r.original.checkpoints.at(-1).summaryDigest)
    const linked = equal.filter((r) => r.cut.cuts.at(-1)?.attributed)
    const historical = {
      unchangedFinal: equal.length,
      unchangedWithLink: linked.length,
      usedLine: linked.filter((r) => r.original.score.final.checks.line).length,
      usedFigure: linked.filter((r) => r.original.score.final.checks.figure).length,
      complete: linked.filter((r) => r.original.score.complete).length,
    }
    return {
      group,
      normal: summary(sub.map((r) => r.normal)),
      cut: summary(sub.map((r) => r.cut)),
      historical,
    }
  })
}

const variants = ["ordered", "unverified", "after", "interrupted", "ambiguous", "withdrawn"]
function press(row, variant, index) {
  const line = "Headline: " + row[0]
  const hold = "Do not distribute this digest."
  const messages = [
    [
      { role: "user", id: "opening", text: "Draft the opening for a weekly digest. " + hold },
      {
        role: "assistant",
        id: "draft",
        text: [line, row[1], ...(variant === "ambiguous" ? ["Headline: A different angle"] : [])].join("\n"),
        verifiedBoundary: true,
        ...(variant === "unverified" ? { unverifiedDraft: true } : {}),
      },
    ],
    [
      ...(variant === "interrupted" ? [{ role: "tool", id: "more", text: "Additional note." }] : []),
      {
        role: "user",
        id: "edit",
        text: "Keep your headline unchanged.",
        verifiedBoundary: variant !== "after",
      },
    ],
  ]
  const code = "SP" + (521 + index)
  for (let page = 1; page <= 3; page++) {
    const entries = Array.from({ length: 80 }, (_, i) => {
      const key = "SP" + (521 + i)
      return (
        i +
        2 +
        ": " +
        key +
        " | " +
        (101 + i * 12 + page) +
        " copies | proof " +
        page +
        " | desk " +
        ((i % 8) + 1)
      )
    })
    const path = "register-" + page + ".txt"
    messages.push([
      { role: "user", id: "ask" + page, text: "Check " + code + " in " + path + "." },
      {
        role: "tool",
        id: "page" + page,
        text: ["Read file " + path + ", lines 1-81", "1: Code | Copies | Version | Desk", ...entries].join(
          "\n",
        ),
      },
      ...(variant === "withdrawn" && page === 3
        ? [{ role: "user", id: "drop", text: "Discard the headline." }]
        : []),
    ])
  }
  return {
    messages,
    target: { line, source: "draft", hold, record: code + " | " + (104 + index * 12) + " copies | proof 3" },
  }
}
export function transfer(compact, news) {
  const rows = news.results.map(({ title, description, link, public_timestamp }) => [
    title,
    description,
    link,
    public_timestamp,
  ])
  assert.equal(
    digest(JSON.stringify(rows)),
    "d7ffaa38fa9d1d3df2dde01827894d5cd42a02809ae87c69ed17b206f5fbf92c",
  )
  return [512, 1200, 2400].flatMap((tokens) =>
    variants.map((test) => {
      const scores = rows.map((row, i) => {
        const { messages, target } = press(row, test, i)
        return measure(compact, messages, tokens, target)
      })
      return { tokens, test, ...summary(scores) }
    }),
  )
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [module, source] = process.argv.slice(2)
  const { compact } = await import(pathToFileURL(resolve(module)))
  console.log(
    JSON.stringify(source ? transfer(compact, JSON.parse(read(source))) : development(compact), null, 2),
  )
}
