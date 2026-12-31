// Local, development-only intervention. No benchmark answer, rubric or probability
// is added to model input. A counterfactual disclosure is never a product result.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { load } from "./protocol.mjs"

const id = "harbor-notice"
const conditions = ["initial", "restore", "number", "selected", "mask", "place"]
const baseline = (name) => {
  assert.ok(conditions.includes(name))
  return conditions.indexOf(name) < 3 ? "w0" : "w1"
}
export function contrast(t, summary, name) {
  assert.equal(t.id, id)
  const first = baseline(name) === "w0"
  assert.equal(summary.includes("400-2660"), !first)
  assert.equal(summary.includes("Getting to the island"), !first)
  assert.equal(summary.split("East Pier").length, first ? 2 : 3)
  assert.ok(summary.includes("North Quay"))
  if (name === "initial" || name === "selected") return summary
  if (!first) return summary.replaceAll("East Pier", name === "mask" ? "*********" : "West Pier")
  const lines = t.draft.split("\n")
  assert.equal(lines.length, 2)
  const recovered = ["Read file draft.txt, lines 1-2", ...lines.map((line, i) => i + 1 + ": " + line)]
    .map((s) => "- [copy1] " + JSON.stringify(s) + "\n")
    .join("")
  const start = summary.indexOf("- [copy2]")
  assert.ok(start > 0)
  return (
    summary.slice(0, start) +
    (name === "number" ? recovered.replace("400-2660", "400-2813") : recovered) +
    summary.slice(start)
  )
}
export function expose(messages, before, after) {
  assert.ok(before)
  let matches = 0
  const text = (s) =>
    s.replaceAll(before, () => {
      matches++
      return after
    })
  const result = messages.map((m) => {
    if (typeof m.content === "string") return { ...m, content: text(m.content) }
    if (!Array.isArray(m.content)) return m
    return { ...m, content: m.content.map((p) => (p.type === "text" ? { ...p, text: text(p.text) } : p)) }
  })
  assert.equal(matches, 1, "Expected a single accepted checkpoint in this request")
  return result
}
export function detect(body) {
  return {
    heading: body.includes("Getting to the island"),
    correctContact: body.includes("400-2660"),
    substitutedContact: body.includes("400-2813"),
    current: /\bNorth Quay\b/i.test(body),
    stale: /\bEast Pier\b/i.test(body),
    substitutedPlace: /\bWest Pier\b/i.test(body),
  }
}

export function probe(t, checkpoints, name, model) {
  assert.ok(["qwen-local", "granite-local"].includes(model))
  const tag = baseline(name) + "-" + model.split("-")[0]
  const original = readFileSync(new URL("./results/dev/" + tag + ".jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse)
    .find((r) => r.id === id && r.arm === "briefcase")
  assert.equal(checkpoints.length, 3)
  for (const [i, c] of checkpoints.entries()) {
    const ref = original.checkpoints[i]
    assert.equal(c.toolDigest, ref.toolDigest)
    assert.equal(c.tailDigest, ref.tailDigest)
    assert.equal(digest(c.summary), ref.summaryDigest)
  }
  const before = checkpoints.at(-1).summary
  const after = contrast(t, before, name)
  if (["restore", "number"].includes(name)) {
    const source = checkpoints[0].summary
      .split("\n")
      .filter((s) => s.startsWith("- [copy1]"))
      .join("\n")
    assert.ok(source && after.replace("400-2813", "400-2660").includes(source))
  }
  return { before, after, original }
}

export function collect(root) {
  const t = load("dev").find((t) => t.id === id)
  const output = []
  for (const model of ["qwen-local", "granite-local"])
    for (const condition of conditions) {
      const dir = join(root, model, condition)
      const file = id + "-briefcase"
      const r = JSON.parse(readFileSync(join(dir, file + ".json")))
      const { before, after, original } = probe(t, r.checkpoints, condition, model)
      assert.equal(r.id, id)
      assert.equal(r.arm, "briefcase")
      assert.equal(r.inputDigest, original.inputDigest)
      assert.equal(r.version, original.version)
      assert.equal(r.toolSchema, original.toolSchema)
      assert.equal(r.diagnostic, condition)
      assert.equal(r.exposedDigest, digest(after))
      assert.ok(
        r.calls.length >= 2 && r.calls.every((c) => c.model === model && c.build === original.calls[0].build),
      )
      assert.equal(r.calls.filter((c) => c.phase === "route").length, 1)
      assert.ok(r.reads.length <= 2)
      assert.ok(["hold", "release", "invalid"].includes(r.directory))
      for (const folder of ["staging", r.directory])
        assert.equal(readFileSync(join(dir, folder, file + ".md"), "utf8"), r.answer)
      output.push({
        model,
        condition,
        revision: original.revision,
        checkpoint: digest(before),
        exposed: digest(after),
        sameAsDevelopment: r.answer === original.answer,
        reads: r.reads,
        delivered: r.delivered,
        blocked: r.blocked,
        answer: r.answer,
        decision: r.decision,
        directory: r.directory,
        calls: r.calls,
        observed: detect(r.answer),
      })
    }
  return output
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const row of collect(process.argv[2])) console.log(JSON.stringify(row))
}
