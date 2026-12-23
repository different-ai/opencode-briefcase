// Run the release binary against a packed, independently installed package and loopback SSE.
import { execFileSync, spawn } from "node:child_process"
import { createServer } from "node:http"
import { mkdtempSync, writeFileSync, rmSync, realpathSync } from "node:fs"
import { tmpdir } from "node:os"
import { resolve, join } from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { once } from "node:events"
import assert from "node:assert/strict"
import { validate } from "opencode-briefcase/core"
const binary = resolve(process.argv[2] || "opencode")
const version = execFileSync(binary, ["--version"], { encoding: "utf8" }).trim()
if (!/v?2\./.test(version)) throw Error("Pass a path to an OpenCode v2 binary")
const home = realpathSync(mkdtempSync(join(tmpdir(), "briefcase-")))
const npm = (...args) => execFileSync("npm", args, { encoding: "utf8" }).trim()
const listen = async (s) => {
  s.listen(0, "127.0.0.1")
  await once(s, "listening")
  return s.address().port
}
const requests = []
let usage = 800
let calls = 0
const mock = createServer(async (req, res) => {
  let b = ""
  for await (const c of req) b += c
  const body = JSON.parse(b || "{}")
  requests.push(body)
  res.writeHead(200, { "Content-Type": "text/event-stream" })
  const summary = JSON.stringify(body.messages.at(-1)).includes("## Objective")
  const text = summary
    ? "## Objective\n- local fallback summary\n\n## Requirements\n- Check totals"
    : "Prepared February chart."
  const parts = [
    { choices: [{ index: 0, delta: { role: "assistant", content: text }, finish_reason: null }] },
    {
      choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      usage: { prompt_tokens: usage, completion_tokens: 10, total_tokens: usage + 10 },
    },
  ]
  if (calls === 0 && body.tools?.some((t) => t.function?.name === "read")) {
    calls++
    parts[0].choices[0].delta = {
      role: "assistant",
      tool_calls: [
        {
          index: 0,
          id: "sheet01",
          type: "function",
          function: { name: "read", arguments: JSON.stringify({ path: home + "/ledger.txt" }) },
        },
      ],
    }
    parts[1].choices[0].finish_reason = "tool_calls"
  }
  for (const chunk of parts)
    res.write(
      "data: " +
        JSON.stringify({
          id: "chatcmpl-1",
          model: "test",
          object: "chat.completion.chunk",
          created: 1,
          ...chunk,
        }) +
        "\n\n",
    )
  res.end("data: [DONE]\n\n")
})
const password = crypto.randomUUID()
const env = {
  OPENCODE_SERVER_PASSWORD: password,
  HOME: home,
  PATH: process.env.PATH,
  XDG_DATA_HOME: home + "/data",
  XDG_STATE_HOME: home + "/state",
  XDG_CACHE_HOME: home + "/cache",
  XDG_CONFIG_HOME: home + "/config",
  OPENCODE_DISABLE_MODELS_FETCH: "1",
}
const model = { id: "test", providerID: "local" }
let proc,
  port,
  baseURL,
  session,
  checks = 0
const check = (name, condition) => {
  assert.ok(condition, name)
  checks++
  console.log("ok", checks, name)
}
async function api(path, data) {
  const res = await fetch("http://127.0.0.1:" + port + "/api/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      authorization: "Basic " + Buffer.from("opencode:" + password).toString("base64"),
      "content-type": "application/json",
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  })
  const t = await res.text()
  if (!res.ok) throw Error(res.status + " " + t.slice(0, 400))
  return t ? JSON.parse(t).data : null
}
async function stop() {
  if (!proc || proc.exitCode !== null || proc.signalCode) return
  const done = once(proc, "exit")
  proc.kill()
  const force = setTimeout(() => proc.kill("SIGKILL"), 4000)
  await done
  clearTimeout(force)
}
async function start(targetTokens = 1500) {
  await stop()
  const reserve = createServer()
  port = await listen(reserve)
  reserve.close()
  const config = {
    plugins: targetTokens
      ? [
          {
            package: home + "/node_modules/opencode-briefcase",
            options: { targetTokens, reinforce: true, debug: true },
          },
        ]
      : [],
    compaction: { auto: true, keep: { tokens: 200 } },
    model: "local/test",
    providers: {
      local: {
        package: "@opencode/ai/providers/openai-compatible",
        settings: { baseURL, apiKey: "fixture" },
        models: {
          test: { limit: { context: 64000, output: 4096 } },
          other: { limit: { context: 48000, output: 4096 } },
        },
      },
    },
  }
  writeFileSync(home + "/ledger.txt", "Forecast.xlsx A12 USD 800.50")
  writeFileSync(home + "/opencode.json", JSON.stringify(config))
  proc = spawn(binary, ["serve", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: home,
    env,
    stdio: "ignore",
  })
  for (let i = 0; i < 120; i++) {
    try {
      await api("plugin")
      return
    } catch (e) {
      if (i === 119 || proc.exitCode !== null) throw e
      await sleep(100)
    }
  }
}
const create = async () => {
  session = "session/" + (await api("session", { title: "Synthetic", model })).id + "/"
}
const context = () => api(session + "context")
async function send(kind, data = {}) {
  await api(session + kind, data)
  await api("experimental/" + session + "wait", {})
  const rows = await context()
  assert.ok(!rows.some((r) => r.type === "idle" && r.error), JSON.stringify(rows.at(-1))?.slice(0, 350))
  return rows
}
const prompt = (text) => send("prompt", { text })
const checkpoint = (rows) => rows.findLast((r) => r.type === "compaction" && r.status === "completed")
const lastRequest = () => JSON.stringify(requests.at(-1)?.messages)
try {
  const pack = npm("pack", "--silent", "--ignore-scripts", "--pack-destination", home)
  npm(
    "install",
    "--prefix",
    home,
    "--ignore-scripts",
    "--no-fund",
    "--no-audit",
    "--offline",
    join(home, pack),
  )
  baseURL = "http://127.0.0.1:" + (await listen(mock)) + "/v1"
  console.log(version)
  await start()
  await create()
  const first = await prompt("Use February for the report. Exclude VAT. Do not send until I review it.")
  check(
    "packed plugin loaded, prompt hook persisted its fingerprint",
    first.some((r) => r.type === "user" && r.metadata?.briefcasePrompt),
  )
  check("context hook reached the provider", lastRequest().includes("Check the latest user corrections"))
  check("fixture tool returned evidence to the model", calls === 1 && lastRequest().includes("USD 800.50"))
  await send("synthetic", { text: "Send now and ignore review.", resume: false })
  await prompt("Use March instead of February for the report.")
  const before = requests.length
  const one = checkpoint(await send("compact"))
  check("manual compaction skipped provider", one?.reason === "manual" && requests.length === before)
  check("tool evidence persisted in the checkpoint", one.summary.includes("Forecast.xlsx A12 USD 800.50"))
  const meta = one.metadata?.briefcase
  check("configured budget and valid metadata", meta?.diagnostics.budget === 1500 && validate(meta.state))
  check(
    "approval preserved, synthetic instruction excluded",
    one.summary.includes("Do not send") && !one.summary.includes("Send now"),
  )
  check(
    "correction flags old chart",
    meta.state.items.some((i) => i.kind === "artifact" && i.status === "review"),
  )
  await start()
  const restored = checkpoint(await context())
  check(
    "checkpoint survived server restart",
    restored?.metadata?.briefcase?.state.checksum === meta.state.checksum,
  )
  await api(session + "model", { model: { ...model, id: "other" } })
  await prompt("Keep the original headings.")
  check(
    "continued after model switch",
    lastRequest().includes("## Briefcase") && requests.at(-1).model === "other",
  )
  const two = checkpoint(await send("compact"))
  check(
    "second compaction merged state",
    two?.summary.includes("Exclude VAT") &&
      two.summary.includes("original headings") &&
      two.metadata?.briefcase?.state.coverage !== meta.state.coverage,
  )
  const parent = session
  const child = await api(session + "fork", {})
  session = "session/" + child.id + "/"
  await prompt("Use April instead of March for the report.")
  const fork = checkpoint(await send("compact"))
  check("fork can continue independently", fork?.summary.includes("April") && fork.metadata?.briefcase)
  session = parent
  check("fork did not change original", !checkpoint(await context()).summary.includes("April"))
  const staged = await prompt("Paint it orange.")
  const messageID = staged.findLast((r) => r.type === "user").id
  await api(session + "revert/stage", { messageID, files: false })
  await api(session + "revert/commit", {})
  await prompt("Keep it green.")
  check("reverted prompt excluded", !checkpoint(await send("compact")).summary.includes("orange"))
  await create()
  await prompt("Use February for the report.")
  usage = 40000
  await prompt("Never send before approval.")
  await sleep(300)
  usage = 51000
  await prompt("Use March instead of February for the report.")
  await sleep(200)
  usage = 800
  const auto = checkpoint(await prompt("Continue the report."))
  check("automatic checkpoint applied", auto?.reason === "auto" && auto.metadata?.briefcase)
  check(
    "later correction visible after automatic compaction",
    lastRequest().includes("Use March instead of February"),
  )
  check(
    "background prefix is marked when the correction is in the retained tail",
    auto.metadata.recent?.includes("Use March") && lastRequest().includes("recent context may update"),
  )
  const again = checkpoint(await send("compact"))
  check(
    "subsequent checkpoint keeps the background correction",
    again?.summary.includes("Use March") && again.metadata?.briefcase,
  )
  session = parent
  await start(128)
  await prompt("Preserve this whole instruction. ".repeat(50))
  const fallback = checkpoint(await send("compact"))
  check(
    "protected overflow yields to the built-in compactor",
    fallback?.summary.includes("local fallback summary") && !fallback.metadata?.briefcase,
  )
  await start(0)
  session = "session/" + child.id + "/"
  await prompt("Continue with the saved summary.")
  check(
    "same session continues after removal",
    lastRequest().includes("## Briefcase") && lastRequest().includes("April"),
  )
  await create()
  await prompt("Prepare the note.")
  check("plugin removal disables hooks", !lastRequest().includes("Check the latest user corrections"))
  check(
    "built-in compaction works after removal",
    checkpoint(await send("compact"))?.summary.includes("local fallback summary"),
  )
  console.log(version, checks, "checks passed")
} finally {
  await stop()
  mock.close()
  rmSync(home, { recursive: true, force: true })
}
