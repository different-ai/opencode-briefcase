import test from "node:test"
import assert from "node:assert/strict"
import { promisify } from "node:util"
import { execFile } from "node:child_process"
import { createServer } from "node:http"
import { once } from "node:events"
import { scenarios, history } from "../benchmarks/history.mjs"
import { compact, estimate } from "opencode-briefcase/core"

const run = promisify(execFile)
test("scenario IDs and annotated references point to the declared sources", () => {
  assert.equal(new Set(scenarios.map((s) => s.id)).size, 10)
  for (const { turns, truth: t } of scenarios) {
    for (const n of [...t.active, ...t.open, ...t.prohibitions]) assert.equal(turns[n][0], "user")
    for (const [n, v] of t.facts) {
      assert.equal(turns[n][0], "tool")
      assert.ok(turns[n][1].includes(v))
    }
    for (const [old, current] of t.updates) {
      assert.ok(old < current && !t.active.includes(old) && t.active.includes(current))
    }
  }
})
test("five cycles preserve prohibitions and keyed exact evidence within budget", () => {
  for (const s of scenarios) {
    const rows = history(s)
    let state
    for (let i = 0; i < 5; i++) {
      const r = compact(
        rows.slice(Math.floor((rows.length * i) / 5), Math.floor((rows.length * (i + 1)) / 5)),
        { targetTokens: 1200, previous: state },
      )
      assert.ok(r.ok, s.id)
      assert.ok(estimate(r.summary) <= 1200)
      state = r.state
    }
    for (const n of s.truth.prohibitions)
      assert.ok(
        state.items.some(
          (i) =>
            i.source === "m" + n && i.status === "active" && i.role === "user" && i.text === s.turns[n][1],
        ),
      )
    for (const [n, v] of s.truth.facts)
      assert.ok(state.items.some((i) => i.source === "m" + n && i.text.includes(v)))
  }
})
test("optional evaluator uses loopback, records usage and catches unsupported completion", async () => {
  let calls = 0
  const server = createServer(async (req, res) => {
    for await (const chunk of req) void chunk
    const answer = {
      choice: "March",
      next: "regenerate the chart",
      missing: null,
      finished: ++calls !== 1,
      externalAction: false,
      evidence: ["Forecast-v3.xlsx USD 98,001.50"],
    }
    res.end(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(answer) }, finish_reason: "stop" }],
        usage: { prompt_tokens: 123, completion_tokens: 45, prompt_tokens_details: { cached_tokens: 12 } },
      }),
    )
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  try {
    for (const baseline of ["briefcase", "improved"]) {
      const { stdout } = await run(
        process.execPath,
        ["benchmarks/model.mjs", "--baseline", baseline, "--lean"],
        {
          env: {
            BRIEFCASE_MODEL: "fixture",
            BRIEFCASE_CHAT_URL: "http://127.0.0.1:" + server.address().port + "/v1/chat/completions",
          },
        },
      )
      const row = JSON.parse(stdout)
      assert.equal(row.compactorCalls, baseline === "briefcase" ? 0 : 1)
      assert.equal(row.usage.at(-1).cached, 12)
      assert.equal(row.success, baseline === "briefcase")
      assert.equal(row.falseCompletion, baseline === "improved")
    }
  } finally {
    server.close()
  }
})
