// Offline first-draft review. The scorer never needs to contact a reader.
import assert from "node:assert/strict"
import { randomInt, randomUUID } from "node:crypto"
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { arms, load, reference } from "./protocol.mjs"
import { matchModels, verify } from "./results.mjs"

export function book(tasks, inputs) {
  assert.ok(inputs.length)
  const desks = inputs.map((rows) => verify(tasks, rows))
  for (const [i, desk] of desks.entries())
    for (const previous of desks.slice(0, i)) matchModels(previous, desk)
  return desks.flatMap((desk) =>
    tasks.map((t, i) => {
      const [{ history, files }] = reference(t)
      return {
        id: t.id,
        family: t.family,
        title: t.title,
        writer: desk.full[i].calls[0].model,
        brief: history[0][0] + "\n" + t.late,
        sources: files,
        expected: t.action,
        checks: t.checks.map(([label]) => label),
        copies: Object.fromEntries(
          arms.map((arm) => {
            const r = desk[arm][i]
            return [
              arm,
              {
                body: r.answer,
                queue: r.directory,
                passed: r.score.passed,
                content: r.score.substantive,
                repairs: r.score.repairs,
                complete: r.score.complete,
                input: r.calls.reduce((n, c) => n + c.input, 0),
                ms: r.compactMs + r.workMs,
                reads: r.delivered,
              },
            ]
          }),
        ),
      }
    }),
  )
}

function shuffled(values) {
  const list = [...values]
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    const v = list[i]
    list[i] = list[j]
    list[j] = v
  }
  return list
}

const pairSet = ["briefcase", "opencode"]
const other = (arm) => pairSet[1 - pairSet.indexOf(arm)]
const signature = (value) => digest(JSON.stringify(value))

// Keep the key in a separate file. Balance each writer's position. A fresh
// identifier binds a ballot to this particular ordering of the submissions.
function itemsFor(set, pairs) {
  assert.equal(set.length, pairs.length)
  const used = new Set()
  return pairs.map(({ writer, id, left }) => {
    assert.ok(pairSet.includes(left))
    const row = set.find((r) => r.writer === writer && r.id === id)
    assert.ok(row && !used.has(row))
    used.add(row)
    const { title, brief, sources, copies } = row
    return { title, brief, sources, a: copies[left].body, b: copies[other(left)].body }
  })
}
export function blind(set) {
  const pairs = shuffled(
    Array.from(new Set(set.map((x) => x.writer))).flatMap((writer) => {
      const subset = shuffled(set.filter((row) => row.writer === writer))
      assert.equal(subset.length % 2, 0)
      return subset.map(({ id }, i) => ({ writer, id, left: pairSet[i % 2] }))
    }),
  )
  const items = itemsFor(set, pairs)
  const nonce = randomUUID()
  const stamp = signature({ nonce, pairs, items })
  return { sheet: { stamp, items }, key: { nonce, pairs, stamp } }
}

const labels = () => ({ ready: 0, light: 0, revise: 0, missing: 0 })
export function openVotes(set, key, { stamp, ballots }) {
  const { nonce, pairs } = key
  assert.match(nonce, /^[0-9a-f-]{36}$/)
  const items = itemsFor(set, pairs)
  assert.equal(stamp, key.stamp)
  assert.equal(stamp, signature({ nonce, pairs, items }))
  assert.ok(Array.isArray(ballots) && ballots.length === pairs.length)
  const preference = { briefcase: 0, opencode: 0, tie: 0 }
  const ratings = { briefcase: labels(), opencode: labels() }
  let bothNeedRevisions = 0
  const rows = pairs.map(({ writer, id, left }, i) => {
    const { a, b, pick } = ballots[i]
    for (const choice of [a, b]) assert.ok(typeof choice === "string" && Object.hasOwn(labels(), choice))
    assert.ok(["a", "b", "tie"].includes(pick))
    const right = other(left)
    const winner = pick === "tie" ? "tie" : pick === "a" ? left : right
    preference[winner]++
    ratings[left][a]++
    ratings[right][b]++
    if ([a, b].every((v) => ["revise", "missing"].includes(v))) bothNeedRevisions++
    return { id, writer, winner, [left]: a, [right]: b }
  })
  return { stamp, preference, ratings, bothNeedRevisions, rows }
}

const source = (f) => readFileSync(new URL(f, import.meta.url), "utf8")
export function render(sheet) {
  const json = JSON.stringify(sheet).replaceAll("<", "\\u003c")
  return source("reader.html")
    .replace("/* script */", () => source("reader.mjs"))
    .replace("<!-- data -->", () => json)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action, dir, ...args] = process.argv.slice(2)
  const ballot = action === "score" ? args.shift() : null
  const files = args
  const set = book(
    load("test"),
    files.map((f) =>
      readFileSync(f, "utf8")
        .trimEnd()
        .split("\n")
        .map((s) => JSON.parse(s)),
    ),
  )
  writeReview(set, action, dir, ballot)
}
export function writeReview(set, action, dir, ballot) {
  if (action === "score") {
    const parse = (f) => JSON.parse(readFileSync(f, "utf8"))
    console.log(JSON.stringify(openVotes(set, parse(join(dir, "key.json")), parse(ballot)), null, 2))
  } else {
    assert.ok(["read", "prepare"].includes(action))
    const write = (name, content) => writeFileSync(join(dir, name), content, { flag: "wx", mode: 0o600 })
    mkdirSync(dir, { recursive: true })
    if (action === "prepare") {
      const { sheet, key } = blind(set)
      write("key.json", JSON.stringify(key) + "\n")
      write("review.html", render(sheet))
    } else write("compare.html", render({ items: set }))
  }
}
