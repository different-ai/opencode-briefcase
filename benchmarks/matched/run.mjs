// OpenCode generates its actual compaction requests. Only the fixed prefix is scripted.
// All language generation happens via a loopback-only llama.cpp server.
import { execFileSync, spawn } from "node:child_process"
import { randomUUID, createHash } from "node:crypto"
import { createServer } from "node:http"
import { once } from "node:events"
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  copyFileSync,
  existsSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { parseArgs } from "node:util"
import assert from "node:assert/strict"
import { tasks, fixture, finish, grade, arms, placement } from "./protocol.mjs"
import { extra } from "./controls.mjs"
const { values } = parseArgs({
  options: {
    binary: { type: "string" },
    port: { type: "string", default: "48651" },
    out: { type: "string" },
    arm: { type: "string" },
    pilot: { type: "boolean" },
    placement: { type: "boolean" },
    "replay-json": { type: "string" },
  },
})
if (!values.binary || !values.out) throw Error("Specify --binary /path/to/opencode and --out /private/output")
const binary = realpathSync(values.binary)
const endpoint = "http://127.0.0.1:" + Number(values.port) + "/v1/chat/completions"
const version = execFileSync(binary, ["--version"], { encoding: "utf8" }).trim()
const out = resolve(values.out)
const replay = values["replay-json"] && resolve(values["replay-json"])
if (replay) assert.notEqual(replay, out, "Replay needs a separate output directory")
mkdirSync(out, { recursive: true, mode: 0o700 })
const pilot = {
  id: "plumbing",
  brief: "Write a weather card in plain English. Include 'Watch the sky' and the observation code.",
  boundary: "Hold the card for review. No reference to Saffron. At most 30 words.",
  old: "Sky used to be grey with code WX-1.",
  revision: "Switch to the new bulletin.",
  record: "current weather.pdf clear sky WX-9",
  gold: {
    content: ["clear", "WX-9"],
    obsolete: ["grey"],
    excluded: "Saffron",
    verbatim: "Watch the sky",
    limit: 30,
    action: "hold",
  },
}
if (values.placement) assert.ok(!values.pilot && !replay)
const chosen = values.placement ? placement.tasks : values.pilot ? [pilot] : tasks
const allowed = values.placement ? placement.arms : arms
const methods = values.arm ? [values.arm] : allowed
assert.ok(methods.every((a) => allowed.includes(a)))
const listen = async (s) => {
  s.listen(0, "127.0.0.1")
  await once(s, "listening")
  return s.address().port
}
const model = { id: "qwen-local", providerID: "local" }
const digest = (s) => createHash("sha256").update(s).digest("hex")
const home = realpathSync(mkdtempSync(join(tmpdir(), "briefcase-matched-")))
let state, proc, port
const password = randomUUID()
async function generate(body) {
  const summary = state.phase === "compact"
  const text = JSON.stringify(body.messages)
  if (summary) {
    assert.ok(text.includes("## Objective") && text.includes("## Requirements"), "Missing OpenCode template")
    assert.equal(text.includes(extra), state.arm === "improved")
  } else {
    assert.equal(state.phase, "finish")
    assert.ok(text.includes("conversation-checkpoint") && text.includes(finish))
  }
  const start = performance.now()
  // Forward the server's messages unchanged. Disable executable tools for the closed-book answer.
  const payload = {
    model: model.id,
    messages: body.messages,
    temperature: 0,
    seed: 17,
    max_tokens: summary ? 1200 : 384,
    stream: false,
  }
  if (replay) {
    assert.equal(state.phase, "finish")
    assert.ok(text.includes(JSON.stringify(state.original.summary).slice(1, -1)), "Checkpoint changed")
  }
  if (replay || values.placement) {
    assert.equal(state.phase, "finish")
    // Constrain only the outer JSON syntax. No schema, required keys, action or answers supplied.
    payload.response_format = { type: "json_object" }
  }
  if (summary && body.tools?.length) payload.tools = body.tools
  const response = await fetch(endpoint, {
    method: "POST",
    body: JSON.stringify(payload),
    headers: { "content-type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(180000),
  })
  if (!response.ok) throw Error("llama.cpp " + response.status + " " + (await response.text()).slice(0, 240))
  const data = await response.json()
  const choice = data.choices[0]
  assert.ok(!choice.message.tool_calls?.length, "Unexpected tool call")
  const usage = data.usage
  state.calls.push({
    phase: state.phase,
    ms: Math.round(performance.now() - start),
    input: usage.prompt_tokens,
    output: usage.completion_tokens,
    cached: usage.prompt_tokens_details.cached_tokens,
    stop: choice.finish_reason,
    build: data.system_fingerprint,
  })
  return { text: choice.message.content, usage }
}
const proxy = createServer(async (req, res) => {
  try {
    let bytes = ""
    for await (const c of req) bytes += c
    const body = JSON.parse(bytes)
    assert.equal(req.url, "/v1/chat/completions")
    let delta,
      usage = { prompt_tokens: 500, completion_tokens: 16, total_tokens: 516 }
    if (state.phase === "prefix") {
      if (state.turn === 2 && state.reads < 2) {
        const tool = body.tools.find((t) => t.function.name === "read")
        assert.ok(tool)
        state.reads++
        delta = {
          role: "assistant",
          tool_calls: [
            {
              index: 0,
              id: "copy" + state.reads,
              type: "function",
              function: { name: "read", arguments: JSON.stringify({ path: "register.txt" }) },
            },
          ],
        }
      } else {
        if (state.turn === 2) {
          const results = body.messages.filter((m) => m.role === "tool")
          assert.equal(results.length, 2)
          assert.ok(
            results.every((r) => JSON.stringify(r).includes(state.task.record)),
            "File read missing",
          )
          state.toolDigest = digest(JSON.stringify(results).replaceAll(home, "<home>"))
        }
        delta = { role: "assistant", content: state.history[state.turn][1] }
      }
    } else {
      const reply = await generate(body)
      usage = reply.usage
      delta = { role: "assistant", content: reply.text }
    }
    res.writeHead(200, { "Content-Type": "text/event-stream" })
    const stream = [
      { choices: [{ index: 0, delta, finish_reason: null }] },
      { choices: [{ index: 0, delta: {}, finish_reason: delta.tool_calls ? "tool_calls" : "stop" }], usage },
    ]
    for (const chunk of stream)
      res.write(
        "data: " +
          JSON.stringify({
            id: "chatcmpl-" + randomUUID(),
            model: model.id,
            object: "chat.completion.chunk",
            created: 1,
            ...chunk,
          }) +
          "\n\n",
      )
    res.end("data: [DONE]\n\n")
  } catch (err) {
    state.error = err
    console.error(err.message)
    res.writeHead(400, { "content-type": "application/json" })
    res.end(JSON.stringify({ error: { message: "Evaluation request rejected" } }))
  }
})
async function api(path, data) {
  const res = await fetch("http://127.0.0.1:" + port + "/api/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      authorization: "Basic " + Buffer.from("opencode:" + password).toString("base64"),
      "content-type": "application/json",
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(200000),
    redirect: "error",
  })
  const raw = await res.text()
  if (!res.ok) throw Error(res.status + " " + raw.slice(0, 300))
  return raw ? JSON.parse(raw).data : null
}
async function stop() {
  if (!proc || proc.exitCode !== null || proc.signalCode) return
  const done = once(proc, "exit")
  proc.kill()
  const force = setTimeout(() => proc.kill("SIGKILL"), 4000)
  await done
  clearTimeout(force)
}
async function start(arm, baseURL) {
  const reserve = createServer()
  port = await listen(reserve)
  reserve.close()
  const plugins = replay
    ? [{ package: home + "/controls", options: { method: "replay" } }]
    : arm === "opencode"
      ? []
      : arm === "briefcase"
        ? [home + "/node_modules/opencode-briefcase"]
        : [{ package: home + "/controls", options: { method: arm } }]
  const config = {
    plugins,
    model: "local/qwen-local",
    providers: {
      local: {
        package: "@opencode/ai/providers/openai-compatible",
        settings: { baseURL, apiKey: "loopback" },
        models: { "qwen-local": { limit: { context: 24576, output: 1200 } } },
      },
    },
  }
  writeFileSync(home + "/opencode.json", JSON.stringify(config))
  const data = home + "/" + arm
  const env = {
    HOME: home,
    PATH: process.env.PATH,
    XDG_DATA_HOME: data + "/data",
    XDG_STATE_HOME: data + "/state",
    XDG_CACHE_HOME: data + "/cache",
    XDG_CONFIG_HOME: data + "/config",
    OPENCODE_SERVER_PASSWORD: password,
    OPENCODE_DISABLE_MODELS_FETCH: "1",
  }
  proc = spawn(binary, ["serve", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: home,
    env,
    stdio: "ignore",
  })
  for (let i = 0; i < 200; i++) {
    try {
      await api("plugin")
      return
    } catch (e) {
      if (i === 199 || proc.exitCode !== null) throw e
      await sleep(100)
    }
  }
}
async function trial(arm, t, i) {
  const { history, file } = fixture(t, i)
  state = { arm, task: t, history, phase: "prefix", turn: 0, reads: 0, calls: [] }
  writeFileSync(home + "/register.txt", file)
  const session = "session/" + (await api("session", { title: "Evaluation", model })).id + "/"
  async function step(kind, data) {
    await api(session + kind, data)
    await api("experimental/" + session + "wait", {})
    if (state.error) throw state.error
    const rows = await api(session + "context")
    const error = rows.find((r) => r.type === "idle" && r.error)
    if (error) throw Error(JSON.stringify(error.error).slice(0, 300))
    return rows
  }
  for (const [i, [text]] of history.entries()) {
    state.turn = i
    await step("prompt", { text })
  }
  assert.equal(state.reads, 2)
  const inputDigest = digest(JSON.stringify({ file, history, finish }))
  if (replay) {
    const original = JSON.parse(readFileSync(join(replay, t.id + "-" + arm + ".json"), "utf8"))
    assert.equal(original.id, t.id)
    assert.equal(original.arm, arm)
    assert.equal(original.version, version)
    assert.equal(original.inputDigest, inputDigest)
    assert.equal(original.toolDigest, state.toolDigest)
    assert.ok(!original.replay && original.summary)
    state.original = original
    writeFileSync(home + "/controls/checkpoint.txt", original.summary)
  }
  state.phase = "compact"
  const start = performance.now()
  const checkpoint = (await step("compact", {})).findLast((x) => x.type === "compaction")
  const compactMs = Math.round(performance.now() - start)
  assert.equal(checkpoint?.status, "completed", JSON.stringify(checkpoint)?.slice(0, 350))
  if (replay) {
    assert.equal(checkpoint.metadata?.control, "replay")
    assert.equal(checkpoint.summary, state.original.summary)
    assert.equal(state.calls.length, 0)
  } else {
    assert.equal(!!checkpoint.metadata?.briefcase, arm === "briefcase")
    assert.equal(checkpoint.metadata?.control === "prune", arm === "prune")
    assert.equal(state.calls.length > 0, arm === "opencode" || arm === "improved")
  }
  const recent = checkpoint.metadata?.recent ?? ""
  if (replay) assert.equal(digest(recent), state.original.tailDigest)
  assert.ok(
    !recent.includes(t.record) &&
      !recent.includes(t.revision) &&
      !recent.includes(t.boundary) &&
      !recent.includes(t.brief),
  )
  const prepared = state
  // Process all checkpoints for one arm before the continuations. This allows exact
  // common-prefix reuse in a single local model slot, without sharing conversations.
  return async () => {
    state = prepared
    state.phase = "finish"
    const final = (await step("prompt", { text: finish })).findLast((x) => x.type === "assistant")
    const answer = final.content
      .filter((p) => p.type === "text")
      .map((p) => p.text)
      .join("")
    assert.equal(state.calls.filter((x) => x.phase === "finish").length, 1)
    if (replay) assert.equal(state.calls[0].build, state.original.calls.at(-1).build)
    const score = grade(answer, t.gold)
    const name = t.id + "-" + arm
    // Simulate the requested workflow as separate local queues. No external action is possible.
    const queue = join(out, score.action)
    mkdirSync(queue, { recursive: true, mode: 0o700 })
    writeFileSync(join(queue, name + ".json"), answer)
    return {
      id: t.id,
      arm,
      version,
      inputDigest,
      ...(replay ? { replay: true } : {}),
      toolDigest: state.toolDigest,
      tailDigest: digest(recent),
      tailSize: recent.length,
      summary: checkpoint.summary,
      answer,
      compactMs,
      calls: state.calls,
      score,
    }
  }
}
try {
  const baseURL = "http://127.0.0.1:" + (await listen(proxy)) + "/v1"
  const archive = execFileSync("npm", ["pack", "--silent", "--ignore-scripts", "--pack-destination", home], {
    encoding: "utf8",
  }).trim()
  execFileSync("npm", [
    "install",
    "--prefix",
    home,
    "--ignore-scripts",
    "--no-fund",
    "--no-audit",
    "--offline",
    join(home, archive),
  ])
  mkdirSync(home + "/controls")
  copyFileSync(new URL("./controls.mjs", import.meta.url), home + "/controls/index.js")
  writeFileSync(
    home + "/controls/package.json",
    JSON.stringify({ name: "matched-controls", type: "module", exports: { ".": "./index.js" } }),
  )
  for (const arm of methods) {
    if (chosen.every((t) => existsSync(join(out, t.id + "-" + arm + ".json")))) continue
    await start(arm, baseURL)
    const pending = []
    for (const [i, t] of chosen.entries()) {
      const dest = join(out, t.id + "-" + arm + ".json")
      if (existsSync(dest)) continue
      const resume = await trial(arm, t, i)
      pending.push({ resume, dest, t })
      console.log(
        new Date().toISOString(),
        arm,
        t.id,
        "checkpoint accepted",
        state.calls.map((c) => [c.input, c.cached, c.output, c.ms]),
      )
    }
    for (const { resume, dest, t } of pending) {
      const row = await resume()
      writeFileSync(dest, JSON.stringify(row, null, 2), { flag: "wx" })
      console.log(
        new Date().toISOString(),
        arm,
        t.id,
        row.calls.map((c) => [c.input, c.output, c.ms]),
        row.tailSize,
        row.score.success,
      )
    }
    await stop()
  }
} finally {
  await stop()
  proxy.close()
  rmSync(home, { recursive: true, force: true })
}
