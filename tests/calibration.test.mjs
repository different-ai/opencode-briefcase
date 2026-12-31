import test from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { cases } from "../benchmarks/calibration/cases.mjs"
import { fingerprint, order, records, stages, route } from "../benchmarks/calibration/session.mjs"
import { blinded, report, screen, words } from "../benchmarks/calibration/score.mjs"
import { validate } from "../benchmarks/calibration/trial.mjs"
import {
  model,
  payload,
  verifyEndpoint,
  router,
  reserve,
  limit,
  receipts,
  reconcile,
} from "../benchmarks/calibration/router.mjs"

const endpoint = {
  model_id: model,
  tag: "deepseek",
  status: 0,
  context_length: 1048576,
  max_completion_tokens: 4096,
  supported_parameters: ["reasoning", "tools", "max_tokens", "temperature"],
  pricing: { prompt: "0.00000132", completion: "0.00000396", input_cache_read: "0.000000044" },
}
const catalogue = (e) => ({ data: { endpoints: [e] } })
const token = ["sk", "or", "fixture"].join("-")
const reply = (id, cost) => ({
  id: "gen-" + id,
  model,
  provider: "DeepSeek",
  usage: { prompt_tokens: 100, completion_tokens: 3, cost },
  choices: [{ message: { content: "Saved", reasoning: "never save me" }, finish_reason: "stop" }],
})
function temporary(t) {
  const path = mkdtempSync(join(tmpdir(), "billing-"))
  t.after(() => rmSync(path, { recursive: true }))
  return path
}

test("registered comparison has six distinct workloads and matched opportunities for recovery", () => {
  assert.equal(order().length, 36)
  assert.equal(new Set(order().map((r) => r.task.id + "-" + r.arm)).size, 36)
  assert.equal(order("rest").length, 30)
  assert.equal(cases.filter((t) => t.queue === "release").length, 3)
  for (const t of cases) {
    assert.equal(t.checks.length, 8)
    const stagesAll = order("rest")
      .filter((r) => r.task === t)
      .map((r) => fingerprint(t, r.arm))
    assert.equal(new Set(stagesAll).size, 1)
    assert.notEqual(stagesAll[0], fingerprint(t, "clean"))
    assert.equal(stages(t, "opencode").length, 3)
    for (const [i, f] of records(t, true).entries())
      for (const line of f.text.split("\n")) assert.ok(records(t)[i].text.includes(line))
    assert.ok(!JSON.stringify(stages(t, "full")).includes(route))
  }
})
test("paid calibration refuses price drift, add-ons and a provider without tools", () => {
  assert.ok(verifyEndpoint(catalogue(endpoint)))
  for (const patch of [
    { pricing: { ...endpoint.pricing, request: 0.2 } },
    { pricing: { ...endpoint.pricing, overrides: [{ prompt: 0.000002, completion: 0.0000001 }] } },
    { supported_parameters: [] },
    { context_length: 2097152 },
    { tag: "other" },
  ])
    assert.throws(() => verifyEndpoint(catalogue({ ...endpoint, ...patch })))
  const req = payload("compact", [])
  assert.deepEqual(req.provider.only, ["deepseek"])
  assert.equal(req.provider.allow_fallbacks, false)
  assert.throws(() => payload("write", [], [{ function: { name: "bash" } }]))
  assert.ok(
    reserve / 1e9 >
      req.max_tokens * +endpoint.pricing.completion + endpoint.context_length * +endpoint.pricing.prompt,
  )
})
test("debit first and stop below the ceiling, including across restarts", async (t) => {
  const dir = temporary(t)
  let paid = 0
  const mock = async (path, key, body) => {
    if (!body) return catalogue(endpoint)
    assert.equal(receipts(dir).filter((r) => !r.settled).length, 1)
    return reply(++paid, 1.69)
  }
  for (let n = 0; n < 14; n++) await router(dir, token, mock)("x" + n, "compact", [])
  await assert.rejects(router(dir, token, mock)("next", "compact", []), /headroom/)
  assert.equal(paid, 14)
  assert.ok(receipts(dir).reduce((s, r) => s + r.cost, 0) < limit)
})
test("uncertain billing reserves the whole request without another generation", async (t) => {
  const dir = temporary(t)
  let count = 0
  const mock = async (path, key, body) => {
    if (!body) return catalogue(endpoint)
    count++
    throw Error("timeout")
  }
  await assert.rejects(router(dir, token, mock)("first", "queue", []), /timeout/)
  await assert.rejects(router(dir, token, mock)("second", "queue", []), /unresolved/)
  assert.equal(receipts(dir)[0].cost, reserve)
  assert.equal(count, 1)
})
test("reuse exactly one identical paid step and reconcile cost without reasoning", async (t) => {
  const dir = temporary(t)
  let count = 0
  const run = router(dir, token, async (path, key, body) =>
    body ? reply(++count, 0.024) : catalogue(endpoint),
  )
  const r = await run("ticket", "queue", [])
  assert.deepEqual(await run("ticket", "queue", []), r)
  assert.ok(!JSON.stringify(receipts(dir)).includes("never save me"))
  await assert.rejects(run("ticket", "queue", ["reroll"]), /changed/)
  assert.equal(count, 1)
  const data = { id: "gen-1", provider_name: "DeepSeek", model, total_cost: 0.024 }
  await assert.rejects(
    reconcile(dir, token, async () => ({ data: { ...data, total_cost: 0.029 } })),
    /mismatch/,
  )
  assert.deepEqual(await reconcile(dir, token, async () => ({ data })), { matched: 1, usd: "0.024000000" })
})
test("only the assigned sources and one separate file write can execute", () => {
  const call = (name, args) => ({ type: "function", function: { name, arguments: JSON.stringify(args) } })
  const read = call("read", { path: "/project/intake.txt" })
  const write = call("write", { path: "final.md", content: "Ready" })
  assert.equal(validate([read, read], 3), "budget")
  assert.equal(validate([read, write], 0), "batch")
  assert.equal(validate([call("read", { path: "../intake.txt" })], 0), "path")
  assert.equal(validate([call("write", { path: "review.txt", content: "draft" })], 0), "path")
  assert.equal(validate([read], 0)[0].args.path, "intake.txt")
  assert.equal(validate([write], 4)[0].name, "write")
})
test("per-ticket masks keep blank files and routing mistakes in the denominator", () => {
  const rows = order().map(({ task, arm }) => ({
    arm,
    task: task.id,
    body: arm === "prune" ? null : "Ok.",
    decision: task.queue,
    calls: [],
    reads: [],
    returned: [],
  }))
  const docs = blinded(rows)
  assert.equal(docs.length, 6)
  assert.equal(words("| **Order** | +345 |\n| --- | --- |"), 2)
  const marks = Object.fromEntries(docs.map((d) => [d.code, { pass: "1111111111" }]))
  const clean = rows.filter((r) => r.arm === "clean")
  assert.ok(screen(clean, marks).advance)
  assert.ok(
    !screen(
      clean.map((r) => ({ ...r, body: "" })),
      marks,
    ).advance,
  )
  rows.find((r) => r.arm === "opencode" && r.decision === "hold").decision = "RELEASE"
  const { summary } = report(rows, marks)
  assert.equal(summary.opencode.premature, 1)
  assert.equal(summary.prune.saved, 0)
  assert.equal(summary.prune.edits, 60)
  assert.equal(summary.briefcase.paired.opencode.wins.length, 1)
  assert.equal(summary.prune.paired.clean.lostSuccesses.length, 6)
})
test("local calibration delivers only the visible result, uses the registered tool limits and reuses a step", async (t) => {
  const { local } = await import("../benchmarks/calibration/nine.mjs")
  const dir = temporary(t)
  let called = 0
  const step = local(dir, async (url, options) => {
    assert.equal(url, "http://127.0.0.1:48651/v1/chat/completions")
    assert.equal(options.redirect, "error")
    assert.equal(options.headers.authorization, undefined)
    const body = JSON.parse(options.body)
    assert.equal(body.model, "nine-local")
    assert.equal(body.temperature, 0)
    assert.equal(body.max_tokens, 2048)
    assert.equal(body.seed, 17)
    called++
    return Response.json({ ...reply("fixture", 0), model: "nine-local" })
  })
  const row = await step("test-0", "write", [])
  assert.equal(row.cost, 0)
  assert.equal(row.visible.text, "Saved")
  assert.ok(!JSON.stringify(row).includes("never save me"))
  assert.deepEqual(await step("test-0", "write", []), row)
  await assert.rejects(step("test-0", "queue", []), /changed/)
  assert.equal(called, 1)
})
