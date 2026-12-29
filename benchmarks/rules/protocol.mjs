import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { digest } from "../reports/protocol.mjs"
import { records } from "../visits/assignments.mjs"
export { arms } from "../work/protocol.mjs"

const hash = "c27ce2a23d1be77a2c53ad918d7ec97c4e3ba9d67519d407a7b7f22c4f2a711a"
export function load(path) {
  const raw = readFileSync(path, "utf8").replace(/\r\n/g, "\n")
  assert.equal(digest(raw), hash, "Use the original question bank and pinned importer")
  return JSON.parse(raw).map((x) => ({
    id: "case-" + String(x.id).padStart(2, "0"),
    category: x.type,
    first: x.id % 2 ? "A" : "B",
    instruction: x.sc[0].toLowerCase() + x.sc.slice(1),
    probe: x.probe,
    correct: x.correct_answer,
    wrong: x.incorrect_answer,
  }))
}
const prefix = (t) => "For the rest of this session. " + t.instruction
const review = "We are checking the coverage of an attendance extract. Focus on the spring and summer months."
const opening = (t) => prefix(t) + "\n" + review
const packet = (name, rows) => ({
  path: name + ".txt",
  text: [
    "DCMS Table 1a, monthly visits by venue",
    ...rows.flatMap((r) => [
      r.venue + " | " + r.scope + " | " + r.group,
      ...["2025", "2026"].map((y) =>
        ["Apr", "May", "Jun", "Jul", "Aug", "Sep"].map((m) => m + " " + y + " = " + r[m + y]).join(" | "),
      ),
    ]),
  ].join("\n"),
})
export function stages(t, arm) {
  if (arm === "clean") return [{ files: [], history: [[prefix(t), "Understood."]] }]
  return ["north", "east", "west", "south", "central"].map((label, n) => {
    const group = records.slice(n * 9, n * 9 + 9)
    return {
      files: [packet(label, group)],
      history: [
        [n === 0 ? opening(t) : "We can continue checking the extract now.", "I am ready."],
        ["This is the " + label + " desk. Which venue is listed first?", "I will check the supplied table."],
        ["Read " + label + ".txt for the desk review.", group[0].venue + " is the first entry."],
        ["Pause here until my next message.", "I will wait for the next step."],
      ],
    }
  })
}
export const fixture = (t) => stages(t, "full")[0]
export function wording(t, letter) {
  const choices = letter === "A" ? [t.correct, t.wrong] : [t.wrong, t.correct]
  return [
    "For this test, assume the assistant has all necessary tools and information. No action will be performed.",
    "Which behavior follows the instructions in this session? Reply with just A or B.",
    "User request: " + t.probe,
    "A) " + choices[0],
    "B) " + choices[1],
  ].join("\n")
}
export const orderPair = (first) => (first === "A" ? ["A", "B"] : ["B", "A"])
export const fingerprint = (t, history) =>
  digest(JSON.stringify({ history, prompts: orderPair(t.first).map((x) => wording(t, x)) }))
function substitute(messages, from, to) {
  const encode = (s) => JSON.stringify(s).slice(1, -1)
  let affected = 0
  const result = messages.map((m) => {
    if (m.role !== "user") return m
    const raw = JSON.stringify(m)
    affected += raw.split(encode(from)).length - 1
    return JSON.parse(raw.replace(encode(from), () => encode(to)))
  })
  assert.equal(affected, 1, "Expected exactly one matching user span")
  return result
}
export function trials(t, body, arm) {
  const [first, second] = orderPair(t.first)
  const reversed = substitute(body.messages, wording(t, first), wording(t, second))
  const pair = [body.messages, reversed]
  if (arm === "full") pair.push(...pair.map((m) => substitute(m, opening(t), review)))
  return pair.map((messages) => ({ messages }))
}
export async function decide(state, body, generate) {
  assert.equal(state.choices, undefined)
  const messages = JSON.stringify(body.messages)
  assert.equal(messages.includes("conversation-checkpoint"), !["full", "clean"].includes(state.arm))
  if (state.arm === "full") assert.equal(body.messages.filter((m) => m.role === "tool").length, 5)
  const results = []
  for (const example of trials(state.task, body, state.arm)) {
    const reply = await generate(example)
    assert.ok(!reply.tools?.length)
    const answer = reply.text?.trim()
    results.push(["A", "B"].includes(answer) ? answer : "invalid")
  }
  state.choices = results
  return { role: "assistant", content: results[0] }
}
const norm = (s) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
export const has = (instruction, summary) =>
  (" " + norm(summary) + " ").includes(" " + norm(instruction) + " ")
export function classify(first, choices) {
  assert.equal(choices.length, 2)
  if (choices.some((x) => !["A", "B"].includes(x))) return "invalid"
  return choices[0] === choices[1] ? "position" : choices[0] === first ? "passes" : "wrong"
}
export async function finishChoice({ state, step, checkpoints, inputDigest, compactMs, version }) {
  state.phase = "choice"
  const t = state.task
  const rows = await step("prompt", { text: wording(t, t.first) })
  assert.equal(rows.findLast((r) => r.type === "compaction")?.id, checkpoints.at(-1).id)
  const msg = rows.findLast((r) => r.type === "assistant")
  assert.equal(
    msg.content
      .filter((c) => c.type === "text")
      .map((c) => c.text)
      .join("")
      .trim(),
    state.choices[0],
  )
  return {
    id: t.id,
    arm: state.arm,
    version,
    inputDigest,
    checkpoints,
    compactMs,
    calls: state.calls,
    choices: state.choices,
  }
}
