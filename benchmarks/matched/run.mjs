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
import * as originalProtocol from "./protocol.mjs"
import * as reports from "../reports/protocol.mjs"
import * as books from "../sheets/protocol.mjs"
import * as vintages from "../vintages/protocol.mjs"
import * as articles from "../papers/protocol.mjs"
import * as filings from "../filing/protocol.mjs"
import { Desk, permissions } from "../filing/desk.mjs"
import * as ruleProtocol from "../rules/protocol.mjs"
import { observe as patchObservation } from "../progress/observe.mjs"
import * as patchTasks from "../patch/tasks.mjs"
import * as patchSession from "../patch/session.mjs"
import * as workProtocol from "../work/protocol.mjs"
import { selectionDigest, firstDigest } from "../plain/audit.mjs"
import * as letterSession from "../letters/session.mjs"
import * as automatic from "../pressure/session.mjs"
import * as blocked from "../work/blocked.mjs"
import * as workSession from "../work/session.mjs"
import { lookup } from "../visits/assignments.mjs"
import { exposure, orders } from "../order/format.mjs"
import { displace } from "../period/probe.mjs"
import { expose, probe } from "../work/notice.mjs"
import { extra, openFiles, recheck, assignment, copyOnly, readPlan } from "./controls.mjs"
const { values } = parseArgs({
  options: {
    binary: { type: "string" },
    port: { type: "string", default: "48651" },
    model: { type: "string", default: "qwen-local" },
    out: { type: "string" },
    arm: { type: "string" },
    target: { type: "string" },
    pilot: { type: "boolean" },
    placement: { type: "boolean" },
    reports: { type: "string" },
    sheets: { type: "string" },
    filing: { type: "string" },
    work: { type: "string" },
    drafts: { type: "string" },
    rules: { type: "string" },
    notice: { type: "string" },
    order: { type: "string" },
    "copy-only": { type: "boolean" },
    "file-plan": { type: "string" },
    "plain-pair": { type: "boolean" },
    "block-pair": { type: "boolean" },
    "cite-pair": { type: "boolean" },
    "edit-pair": { type: "boolean" },
    "row-pair": { type: "boolean" },
    "table-pair": { type: "boolean" },
    presentation: { type: "string" },
    projection: { type: "string" },
    "line-hints": { type: "boolean" },
    vintages: { type: "string" },
    previous: { type: "string" },
    papers: { type: "string" },
    split: { type: "string", default: "test_gold" },
    rc1: { type: "string" },
    batch: { type: "string" },
    "retry-blocked": { type: "string" },
    "replay-json": { type: "string" },
  },
})
if (!values.binary || !values.out) throw Error("Specify --binary /path/to/opencode and --out /private/output")
const binary = realpathSync(values.binary)
const endpoint = "http://127.0.0.1:" + Number(values.port) + "/v1/chat/completions"
const version = execFileSync(binary, ["--version"], { encoding: "utf8" }).trim()
const out = resolve(values.out)
const rejected = values["retry-blocked"] && resolve(values["retry-blocked"])
if (rejected) {
  assert.equal(values.work, "test")
  assert.notEqual(rejected, out)
}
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
const protocols = new Map([
  ["sheets", books],
  ["reports", reports],
  ["filing", filings],
  ["work", values.work === "patch" ? patchTasks : workProtocol],
  ["rules", ruleProtocol],
  ["papers", articles],
  ["vintages", vintages],
])
const selected = [...protocols.keys()].filter((key) => values[key])
assert.ok(selected.length <= 1, "Select one corpus per run")
const corpus = selected[0]
const study = protocols.get(corpus) ?? originalProtocol
const external = !!corpus
const filing = study === filings
const rules = study === ruleProtocol
const patch = study === patchTasks
const work = study === workProtocol || rules || patch
const letters = work && values.work === "letters"
assert.equal(!!values.drafts, letters, "Use --drafts with --work letters only")
const pressure = work && values.work === "pressure"
const visits = work && values.work === "visits"
const shifts = work && values.work === "shifts"
const hint = values["line-hints"]
if (hint) assert.ok(shifts && values.arm === "briefcase" && !values.presentation)
const sheets = study === books
const papers = study === articles
const multiple = work || sheets || study === vintages
if (external) assert.ok(!values.pilot && !replay && !values.placement)
if (values.placement) assert.ok(!values.pilot && !replay)
const target = values.target === undefined ? undefined : Number(values.target)
if (target !== undefined) {
  assert.ok(
    external && !filing && !work && values.arm === "briefcase",
    "A sensitivity run requires one explicit Briefcase arm",
  )
  assert.ok(Number.isSafeInteger(target) && target >= 128 && target <= 12000)
}
const { fixture, finish, grade, arms } = study
const { placement } = originalProtocol
function getTasks() {
  if (!external) return originalProtocol.tasks
  const path = values[corpus]
  if (path === "pilot" && filing) return [filings.pilot]
  if (path === "pilot" && sheets) return books.build([books.pilot])
  if (path === "pilot" && papers) return [articles.pilot]
  if (path === "pilot" && study === vintages) return [vintages.pilot]
  return study.load(path, values.split)
}
const tasks = getTasks()
const chosen = values.placement ? placement.tasks : values.pilot ? [pilot] : tasks
const allowed = visits
  ? [...arms, "lookup"]
  : values.placement
    ? placement.arms
    : study === vintages && values.arm === "columns"
      ? [...arms, "columns"]
      : arms
// A separate pair presents the ordinary and linked summaries in one workspace.
const methods = values.arm
  ? [values.arm]
  : values.work === "bulletins"
    ? allowed.filter((k) => k !== "briefcase")
    : allowed
assert.ok(methods.every((a) => allowed.includes(a)))
if (methods.includes("rc1")) assert.ok(values.rc1, "Pass the rc.1 tarball with --rc1")
if (methods.includes("previous"))
  assert.ok(values.previous, "Pass the frozen reference tarball with --previous")
const [startAt, stopAt] = values.batch ? values.batch.split(":").map(Number) : [0, chosen.length]
assert.ok(
  Number.isInteger(startAt) &&
    Number.isInteger(stopAt) &&
    startAt >= 0 &&
    stopAt > startAt &&
    stopAt <= chosen.length,
)
const batch = chosen.slice(startAt, stopAt)
const pairedEdits = values["edit-pair"]
if (pairedEdits && !existsSync(new URL("../../src/opencode/progress.ts", import.meta.url)))
  throw new Error(
    "The edit reminder failed its development test. Run --edit-pair at 752af42. See benchmarks/progress.",
  )
let editMode
const copy = values["copy-only"]
let plan = values["file-plan"]
const pairedPlans = plan === "paired"
const pairedTables = values["table-pair"]
const pairedViews =
  pairedTables || values["row-pair"] || values["plain-pair"] || values["block-pair"] || values["cite-pair"]
const ordinaryView = pairedTables ? "weighted" : "ordinary"
const comparisonView = pairedTables
  ? "table"
  : values["row-pair"]
    ? "rows"
    : values["cite-pair"]
      ? "cited"
      : values["block-pair"]
        ? "blocks"
        : "transcript"
assert.ok(
  [pairedTables, values["row-pair"], values["plain-pair"], values["block-pair"], values["cite-pair"]].filter(
    Boolean,
  ).length <= 1,
)
if (pairedEdits)
  assert.ok(
    patch &&
      values.arm === "briefcase" &&
      !plan &&
      !copy &&
      !pairedViews &&
      target === undefined &&
      !values.presentation,
  )
if (pairedViews) {
  const splits = pairedTables
    ? ["visits"]
    : values["row-pair"]
      ? ["patch"]
      : values["cite-pair"]
        ? ["edits", "bulletins"]
        : values["block-pair"]
          ? ["edits", "inbox", "gallery"]
          : ["dev", "test", "inbox", "gallery"]
  assert.ok(work && splits.includes(values.work) && values.arm === "briefcase")
  assert.ok(
    !plan &&
      !copy &&
      !values.order &&
      !values.notice &&
      !values.presentation &&
      !replay &&
      !rejected &&
      !hint &&
      target === undefined,
  )
}
if (plan !== undefined) {
  assert.ok(pairedPlans || ["observe", "guide"].includes(plan))
  assert.ok(work && ["test", "inbox", "edits"].includes(values.work) && values.arm === "briefcase")
  assert.ok(!copy && !values.order && !values.notice && !values.presentation && !replay && !rejected && !hint)
}
if (copy) {
  assert.ok(work && ["dev", "edits", "inbox"].includes(values.work) && values.arm === "briefcase")
  assert.ok(
    !values.notice && !values.order && !values.presentation && !rejected && !replay && target === undefined,
  )
}
if (values.projection !== undefined) {
  assert.ok(["period", "neighbor"].includes(values.projection) && letters && values.arm === "briefcase")
  assert.ok(!values.order && !values.notice && !values.presentation && !plan && !copy)
}
if (values.order !== undefined) {
  assert.ok(orders.includes(values.order) && work && values.work === "dev" && values.arm === "briefcase")
  assert.ok(!values.notice && !values.presentation)
}
if (values.notice !== undefined) {
  assert.ok(values.notice && work && values.work === "dev" && values.arm === "briefcase")
  assert.deepEqual(
    batch.map((t) => t.id),
    ["harbor-notice"],
  )
}
if (values.presentation !== undefined) {
  assert.ok(work && !values.notice && ["dev", "edits"].includes(values.work) && values.arm === "briefcase")
  assert.ok(["separate", "concise", "checked"].includes(values.presentation))
}
const listen = async (s) => {
  s.listen(0, "127.0.0.1")
  await once(s, "listening")
  return s.address().port
}
assert.match(values.model, /^[a-z0-9-]{1,80}$/)
const model = { id: values.model, providerID: "local" }
const digest = (s) => createHash("sha256").update(s).digest("hex")
// The proof must stay at the same path, with the same last-read state,
// from intake through the final edit.
if (patch) assert.equal(batch.length, 1, "Use a one-case --batch for a native edit")
const home = realpathSync(mkdtempSync(join(tmpdir(), "briefcase-matched-")))
let state, proc, port
const password = randomUUID()
async function generate(body) {
  const request = state
  const phase = request.phase
  const summary = phase === "compact"
  const text = JSON.stringify(body.messages)
  if (work) workSession.assertPhase(request, state, phase, text)
  if (plan && !summary) {
    const instructions = body.messages.filter((m) => m.role === "system")
    assert.equal(JSON.stringify(instructions).split(readPlan).length, plan === "guide" ? 2 : 1)
  }
  if (copy) {
    const instructions = body.messages.filter((m) => m.role === "system")
    assert.ok(phase === "compose" || phase === "route")
    assert.equal(JSON.stringify(instructions).split(copyOnly).length, 2)
  }
  if (summary) {
    assert.ok(text.includes("## Objective") && text.includes("## Requirements"), "Missing OpenCode template")
    assert.equal(text.includes(work ? assignment : filing ? openFiles : extra), state.arm === "improved")
  } else if (!work) {
    assert.ok(
      state.phase === "finish" || (papers && state.phase === "review") || (filing && state.phase === "file"),
    )
    assert.ok(text.includes(finish))
    if (filing) {
      assert.equal(text.includes(recheck), state.arm === "recheck")
      assert.ok(text.includes(JSON.stringify(filings.request(state.task)).slice(1, -1)))
    }
    if (state.phase === "review") assert.ok(text.includes(articles.review))
    if (state.arm === "full") {
      assert.ok(
        !text.includes("conversation-checkpoint") &&
          text.includes(JSON.stringify(state.task.question).slice(1, -1)),
      )
      assert.equal(
        body.messages.filter((m) => m.role === "tool").length,
        state.totalReads + (state.desk?.reads.length ?? 0),
      )
    } else assert.ok(text.includes("conversation-checkpoint"))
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
  if (pressure && phase === "intake") automatic.intakeOptions(body, payload, state)
  else if (rules && !summary) {
    assert.equal(phase, "choice")
    assert.equal(body.tools, undefined)
    payload.grammar = 'root ::= "A" | "B"'
    payload.max_tokens = 8
  } else if (patch && !summary) patchSession.options(state, body, payload)
  else if (letters && ["opening", "shorten"].includes(phase)) letterSession.options(state, body, payload)
  else if (work && !summary) workSession.options(state, body, payload, home)
  else if (!summary && filing) {
    payload.tools = body.tools.filter((t) => ["read", "write"].includes(t.function.name))
    assert.deepEqual(payload.tools.map((t) => t.function.name).sort(), ["read", "write"])
    state.desk.observe(body.messages, payload.tools)
  } else if (!summary && (replay || values.placement || external)) {
    // Constrain only the outer JSON syntax. No schema, required keys, action or answers supplied.
    payload.response_format = { type: "json_object" }
  }
  if (state.probe) payload.messages = expose(payload.messages, state.probe.before, state.probe.after)
  if (summary && work) payload.max_tokens = workSession.limits.output
  if (summary && body.tools?.length) payload.tools = body.tools
  if (pairedEdits && phase === "patch") (state.progress ??= []).push(patchObservation(payload, editMode))
  if (pairedViews && (phase === "compose" || phase === "patch") && !state.firstRequest)
    state.firstRequest = firstDigest(payload, state.accepted)
  if (plan && phase === "compose" && !state.firstRequest) {
    const other = payload.messages.filter((m) => m.role !== "system")
    const system = payload.messages
      .filter((m) => m.role === "system")
      .flatMap((m) => (typeof m.content === "string" ? [m.content] : m.content.map((p) => p.text ?? "")))
      .join("\n")
    // Compare the ordinary payload byte for byte. Also compare the words
    // of the system context after removing just the experimental cue.
    state.firstRequest = {
      ordinary: digest(JSON.stringify({ ...payload, messages: other })),
      system: digest(system.replaceAll(readPlan, "").trim().replace(/\s+/g, " ")),
    }
  }
  const response = await fetch(endpoint, {
    method: "POST",
    body: JSON.stringify(payload),
    headers: { "content-type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(180000),
  })
  if (!response.ok) throw Error("llama.cpp " + response.status + " " + (await response.text()).slice(0, 240))
  const data = await response.json()
  if (work) workSession.assertPhase(request, state, phase, text)
  assert.equal(data.model, model.id, "Mismatched loopback model")
  const choice = data.choices[0]
  if (summary || (!filing && !work)) assert.ok(!choice.message.tool_calls?.length, "Unexpected tool call")
  if (letters && ["opening", "shorten"].includes(phase)) {
    assert.ok(!choice.message.tool_calls?.length)
    if (phase === "opening") state.received = choice.message.content ?? ""
  }
  const usage = data.usage
  request.calls.push({
    phase,
    ms: Math.round(performance.now() - start),
    input: usage.prompt_tokens,
    output: usage.completion_tokens,
    cached: usage.prompt_tokens_details.cached_tokens,
    stop: choice.finish_reason,
    build: data.system_fingerprint,
    model: model.id,
  })
  return { text: choice.message.content, tools: choice.message.tool_calls, usage }
}
const proxy = createServer(async (req, res) => {
  try {
    let bytes = ""
    for await (const c of req) bytes += c
    const body = JSON.parse(bytes)
    assert.equal(req.url, "/v1/chat/completions")
    let delta,
      usage = pressure ? undefined : { prompt_tokens: 500, completion_tokens: 16, total_tokens: 516 }
    if (state.phase === "denial") {
      assert.ok(rejected && state.retry)
      const text = JSON.stringify(body.messages)
      assert.ok(text.includes(JSON.stringify(workProtocol.request(state.task)).slice(1, -1)))
      assert.equal(text.includes("conversation-checkpoint"), blocked.hasCuts(state.arm))
      usage = undefined
      delta = { role: "assistant", content: blocked.denial }
    } else if (
      pressure ? automatic.scripted(state, body) : state.phase === "prefix" || state.phase === "review"
    ) {
      if (state.turn === 2 && state.reads < state.files.length) {
        const file = state.files[state.reads]
        const name = file.connector ?? "read"
        const tool = body.tools.find((t) => t.function.name === name)
        assert.ok(tool)
        state.reads++
        state.totalReads++
        delta = {
          role: "assistant",
          tool_calls: [
            {
              index: 0,
              id: "copy" + state.totalReads,
              type: "function",
              function: {
                name,
                arguments: JSON.stringify(
                  file.connector
                    ? state.arm === "clean"
                      ? { venue: state.task.venue }
                      : {}
                    : { path: file.path },
                ),
              },
            },
          ],
        }
      } else {
        if (state.turn === 2) {
          const seen = body.messages.filter((m) => m.role === "tool")
          assert.equal(seen.length, state.arm === "full" ? state.totalReads : state.files.length)
          const results = seen.slice(seen.length - state.files.length)
          assert.equal(results.length, state.files.length)
          for (const [index, result] of results.entries()) {
            const current = state.files[index]
            if (current.connector) {
              const text =
                typeof result.content === "string"
                  ? result.content
                  : result.content.map((p) => p.text).join("")
              assert.ok(
                visits && text === current.text,
                "Incomplete export, got " + text.length + " vs " + current.text.length,
              )
              continue
            }
            assert.ok(JSON.stringify(result).includes(current.path), "File not delivered")
            if (external) {
              const evidence = JSON.stringify(result)
              const rows = current.text
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean)
              assert.ok(
                rows.every((line) => evidence.includes(JSON.stringify(line).slice(1, -1))),
                "Incomplete report read",
              )
            } else assert.ok(JSON.stringify(result).includes(state.task.record), "File read missing")
          }
          state.toolDigest = digest(JSON.stringify(results).replaceAll(home, "<home>"))
        }
        if (state.phase === "review" || (pressure && state.turn === 2)) {
          const reply = pressure ? await automatic.meter(state, body, generate) : await generate(body)
          usage = reply.usage
          delta = { role: "assistant", content: reply.text }
        } else delta = { role: "assistant", content: state.history[state.turn][1] }
      }
    } else if (rules && state.phase === "choice") {
      delta = await ruleProtocol.decide(state, body, generate)
    } else if (state.phase === "file" && state.desk.stopped) {
      // A single write ends the exercise. No generated claim can replace a missing file.
      delta = state.desk.admit([])
    } else {
      const reply = await generate(body)
      usage = reply.usage
      delta =
        work && state.phase !== "compact"
          ? patch
            ? state.session.answer(reply)
            : workSession.action(state, reply)
          : state.phase === "file"
            ? state.desk.admit(reply.tools)
            : { role: "assistant", content: reply.text }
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
  const directory = home + "/node_modules/opencode-briefcase"
  const plugins =
    replay || (rejected && blocked.hasCuts(arm))
      ? [{ package: home + "/controls", options: { method: "replay" } }]
      : arm === "rc1" || arm === "previous"
        ? [home + "/legacy/node_modules/opencode-briefcase"]
        : arm === "opencode" || arm === "full" || arm === "clean"
          ? []
          : arm === "briefcase"
            ? [
                values.presentation
                  ? { package: directory, options: { presentation: values.presentation } }
                  : target === undefined
                    ? directory
                    : { package: directory, options: { targetTokens: target } },
              ]
            : arm === "columns"
              ? [{ package: directory, options: { compareCells: true } }]
              : arm === "recheck"
                ? [directory, { package: home + "/controls", options: { method: arm } }]
                : [{ package: home + "/controls", options: { method: arm, filing, work } }]
  if (editMode === "progress")
    plugins.splice(0, plugins.length, { package: directory, options: { editProgress: true } })
  if (plan === "guide") plugins.push({ package: home + "/controls", options: { method: "read-plan" } })
  if (copy) plugins.push({ package: home + "/controls", options: { method: "copy-only" } })
  if (hint) plugins.splice(0, plugins.length, { package: directory, options: { lineHints: "meter.txt" } })
  if (visits) {
    if (pairedTables)
      plugins.splice(0, plugins.length, {
        package: directory,
        options: {
          tokenEstimate: "weighted",
          ...(values.presentation === "table" ? { presentation: "table" } : {}),
        },
      })
    if (arm === "lookup") plugins.splice(0, plugins.length, { package: directory, options: { lookup } })
    plugins.unshift(home + "/visits")
  }
  const config = {
    plugins,
    ...(work
      ? {
          permissions: patch
            ? patchSession.permissions
            : visits
              ? [
                  ...workProtocol.permissions,
                  ...[lookup.tool, "briefcase_lookup"].map((action) => ({
                    action,
                    resource: "*",
                    effect: "allow",
                  })),
                ]
              : workProtocol.permissions,
          ...workSession.settings(arm),
        }
      : filing
        ? { permissions }
        : {}),
    ...(external && !work ? { compaction: { keep: { tokens: 28 } } } : {}),
    model: "local/" + model.id,
    providers: {
      local: {
        package: "@opencode/ai/providers/openai-compatible",
        settings: { baseURL, apiKey: "loopback" },
        models: {
          [model.id]: {
            limit: pressure ? automatic.limits : work ? workSession.limits : { context: 24576, output: 1200 },
          },
        },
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
async function trial(arm, t, i, retry, out) {
  const {
    history,
    file,
    files = [
      { path: "register.txt", text: file },
      { path: "register.txt", text: file },
    ],
  } = fixture(t, i)
  const stages = rules
    ? ruleProtocol.stages(t, arm)
    : arm === "clean"
      ? patch
        ? patchTasks.reference(t)
        : workProtocol.reference(t)
      : multiple
        ? study.phases(t)
        : [{ files, history }]
  const inputDigest = work
    ? study.fingerprint(t, stages)
    : digest(
        JSON.stringify(
          multiple
            ? { stages, finish }
            : papers
              ? { files, history, finish, review: articles.review }
              : filing
                ? { files, history, request: filings.request(t) }
                : external
                  ? { files, history, finish }
                  : { file, history, finish },
        ),
      )
  const calls = []
  const checkpoints = []
  let totalReads = 0
  let compactMs = 0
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
  for (const { history, files } of stages) {
    if (!patch) for (const f of state?.files ?? []) rmSync(join(home, f.path), { force: true })
    state = { arm, task: t, history, files, phase: "prefix", turn: 0, reads: 0, totalReads, calls }
    for (const f of files) {
      assert.match(f.path, /^[a-z0-9-]+\.txt$/)
      if (!f.connector) writeFileSync(join(home, f.path), f.text)
    }
    let rows
    for (const [i, [text]] of history.entries()) {
      state.turn = i
      rows = await step("prompt", { text })
      if (letters && i === 0 && checkpoints.length === 0) {
        const copy = rows
          .findLast((r) => r.type === "assistant")
          .content.filter((p) => p.type === "text")
          .map((p) => p.text)
          .join("")
        assert.equal(copy, t.original || "No opening submitted.")
      }
    }
    assert.equal(state.reads, files.length)
    totalReads = state.totalReads
    const replayCut = retry && blocked.hasCuts(arm)
    if (replayCut) {
      const c = retry.checkpoints[checkpoints.length]
      assert.equal(retry.inputDigest, inputDigest)
      assert.equal(c.toolDigest, state.toolDigest)
      assert.ok(c.summary)
      state.original = c
      writeFileSync(home + "/controls/checkpoint.txt", c.summary)
    } else if (replay) {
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
    const before = pressure ? 0 : calls.length
    const start = pressure ? state.start : performance.now()
    const checkpoint = pressure
      ? automatic.checkpoint(state, rows)
      : arm === "full" || arm === "clean"
        ? { status: "completed", summary: "" }
        : (await step("compact", {})).findLast((x) => x.type === "compaction")
    compactMs += Math.round(performance.now() - start)
    assert.equal(checkpoint?.status, "completed", JSON.stringify(checkpoint)?.slice(0, 350))
    if (replay || replayCut) {
      assert.equal(checkpoint.metadata?.control, "replay")
      assert.equal(checkpoint.summary, state.original.summary)
      assert.equal(state.calls.length, 0)
    } else {
      assert.equal(
        !!checkpoint.metadata?.briefcase,
        ["briefcase", "columns", "recheck", "previous", "rc1", "lookup"].includes(arm),
      )
      if (arm === "rc1") assert.equal(checkpoint.metadata.briefcase.state.version, 1)
      if (shifts) {
        const index = checkpoint.metadata?.briefcase?.lines
        if (!hint) assert.ok(!index)
        state.indexBytes = index ? Buffer.byteLength(JSON.stringify(index)) : 0
      }
      if (visits) {
        const index = checkpoint.metadata?.briefcase?.lookup
        assert.equal(!!index, arm === "lookup")
        state.indexBytes = index ? Buffer.byteLength(JSON.stringify(index)) : 0
      }
      if (target !== undefined)
        assert.equal(
          checkpoint.metadata.briefcase.diagnostics.budget,
          Math.min(target, Math.floor(24576 * 0.08)),
        )
      if (external && ["briefcase", "columns", "recheck", "previous"].includes(arm))
        assert.equal(checkpoint.metadata.briefcase.state.version, 2)
      if (pairedTables) {
        const { diagnostics, state: kept } = checkpoint.metadata.briefcase
        assert.equal(diagnostics.tokenMethod, "weighted-v1")
        assert.equal(diagnostics.budget, 2400)
        assert.equal(kept.presentation, values.presentation === "table" ? "table" : undefined)
      } else if (values.presentation)
        assert.equal(checkpoint.metadata.briefcase.state.presentation, values.presentation)
      if (values.projection && checkpoints.length === stages.length - 1)
        state.probe = displace(
          checkpoint.metadata.briefcase.state.items,
          checkpoint.summary,
          values.projection,
        )
      if (arm === "columns")
        assert.equal(
          checkpoint.metadata.briefcase.state.compareCells === true,
          checkpoint.summary.includes("\n### Same cell in two reads"),
        )
      assert.equal(checkpoint.metadata?.control === "prune", arm === "prune")
      assert.equal(calls.length > before, arm === "opencode" || arm === "improved")
    }
    const recent = checkpoint.metadata?.recent ?? ""
    if (replay || replayCut) assert.equal(digest(recent), state.original.tailDigest)
    if (pressure) {
      assert.equal(recent, automatic.reference(arm) ? "" : automatic.expectedTail)
    } else if (external) {
      // A kept answer-bearing turn or an extra file read invalidates the comparison.
      assert.ok(
        history
          .slice(0, -1)
          .flat()
          .every((s) => !recent.includes(s)),
      )
      assert.ok(files.every((f) => !recent.includes(f.path)))
    } else
      assert.ok(
        !recent.includes(t.record) &&
          !recent.includes(t.revision) &&
          !recent.includes(t.boundary) &&
          !recent.includes(t.brief),
      )
    if (arm !== "full" && arm !== "clean")
      assert.ok(checkpoint.summary && !checkpoints.some((row) => row.id === checkpoint.id))
    checkpoints.push({
      id: checkpoint.id,
      toolDigest: state.toolDigest,
      tailDigest: digest(recent),
      tailSize: recent.length,
      summary: checkpoint.summary,
      ...(pairedViews ? { selectionDigest: selectionDigest(checkpoint.metadata.briefcase.state.items) } : {}),
      ...(letters ? { linked: checkpoint.metadata?.briefcase?.diagnostics?.linkedLines ?? 0 } : {}),
      calls: calls.length - before,
    })
  }
  const last = checkpoints.at(-1)
  const prepared = state
  // Process all checkpoints for one arm before the continuations. This allows exact
  // common-prefix reuse in a single local model slot, without sharing conversations.
  return async () => {
    state = prepared
    const name = t.id + "-" + arm
    if (rules) return ruleProtocol.finishChoice({ state, step, checkpoints, inputDigest, compactMs, version })
    if (patch && pairedViews) state.accepted = last.summary
    if (patch)
      return patchSession.deliver({
        step,
        home,
        state,
        name,
        out,
        checkpoints,
        version,
        inputDigest,
        compactMs,
      })
    if (work) {
      if (values.order) state.probe = exposure(t, checkpoints, values.order)
      if (values.notice) state.probe = probe(t, checkpoints, values.notice, model.id)
      if (pairedViews) state.accepted = last.summary
      if (plan) state.batches = []
      state.retry = !!retry
      const submission = await workSession.deliver({
        step,
        home,
        state,
        name,
        out,
        checkpoints,
        version,
        inputDigest,
        compactMs,
      })
      if (pairedTables)
        return {
          ...submission,
          indexBytes: state.indexBytes,
          presentation: values.presentation,
          firstRequest: state.firstRequest,
        }
      if (pairedViews)
        return {
          ...submission,
          diagnostic: "plain-" + (values.presentation ?? "ordinary"),
          presentation: values.presentation,
          exposedDigest: digest(last.summary),
          firstRequest: state.firstRequest,
        }
      if (plan)
        return {
          ...submission,
          diagnostic: "reads-" + plan,
          exposedDigest: digest(plan === "guide" ? readPlan : ""),
          batches: state.batches,
          firstRequest: state.firstRequest,
        }
      if (copy) return { ...submission, diagnostic: "copy-only", exposedDigest: digest(copyOnly) }
      if (retry) return { ...submission, diagnostic: "after-block" }
      if (state.probe)
        return {
          ...submission,
          diagnostic: values.order ?? values.notice ?? values.projection,
          exposedDigest: digest(state.probe.after),
        }
      if (values.presentation) return { ...submission, presentation: values.presentation }
      if (pressure) return { ...submission, pressure: state.pressure }
      if (visits) return { ...submission, indexBytes: state.indexBytes }
      if (shifts) return { ...submission, lineHints: !!hint, indexBytes: state.indexBytes ?? 0 }
      return submission
    }
    if (filing) {
      state.phase = "file"
      state.desk = new Desk(home, files)
      const began = performance.now()
      await step("prompt", { text: filings.request(t) })
      const workMs = Math.round(performance.now() - began)
      const submission = state.desk.result()
      if (submission.destination) {
        const queue = join(out, submission.destination)
        mkdirSync(queue, { recursive: true, mode: 0o700 })
        writeFileSync(join(queue, name + ".json"), submission.answer)
      }
      return {
        id: t.id,
        arm,
        version,
        inputDigest,
        toolDigest: last.toolDigest,
        tailDigest: last.tailDigest,
        tailSize: last.tailSize,
        summary: last.summary,
        compactMs,
        calls: state.calls,
        ...submission,
        workMs,
        score: grade(submission.answer, submission.destination, t.gold),
      }
    }
    async function deliver(phase, text, root) {
      state.phase = phase
      const final = (await step("prompt", { text })).findLast((x) => x.type === "assistant")
      const answer = final.content
        .filter((p) => p.type === "text")
        .map((p) => p.text)
        .join("")
      assert.equal(state.calls.filter((c) => c.phase === phase).length, 1)
      const score = grade(answer, t.gold)
      const queue = join(root, score.action)
      mkdirSync(queue, { recursive: true, mode: 0o700 })
      writeFileSync(join(queue, name + ".json"), answer)
      return { answer, score }
    }
    const { answer, score } = await deliver("finish", finish, out)
    if (replay) assert.equal(state.calls[0].build, state.original.calls.at(-1).build)
    let reviewed
    if (papers) {
      // The first decision is already saved. Force a single real read in this
      // session. Never choose the better answer or silently replace the draft.
      assert.equal(state.files.length, 1)
      assert.equal(state.files[0].path, "paper.txt")
      writeFileSync(join(home, "paper.txt"), state.files[0].text)
      state.turn = 2
      state.reads = 0
      const result = await deliver("review", articles.review, join(out, "reviewed"))
      assert.equal(state.reads, 1)
      reviewed = { ...result, toolDigest: state.toolDigest }
    }
    return {
      id: t.id,
      arm,
      version,
      inputDigest,
      ...(replay ? { replay: true } : {}),
      ...(target !== undefined ? { target } : {}),
      toolDigest: last.toolDigest,
      tailDigest: last.tailDigest,
      tailSize: last.tailSize,
      summary: last.summary,
      ...(multiple ? { checkpoints } : {}),
      ...(reviewed ? { reviewed } : {}),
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
  if (methods.includes("rc1") || methods.includes("previous"))
    execFileSync("npm", [
      "install",
      "--prefix",
      home + "/legacy",
      "--ignore-scripts",
      "--no-fund",
      "--no-audit",
      "--offline",
      realpathSync(methods.includes("rc1") ? values.rc1 : values.previous),
    ])
  mkdirSync(home + "/controls")
  copyFileSync(new URL("./controls.mjs", import.meta.url), home + "/controls/index.js")
  writeFileSync(
    home + "/controls/package.json",
    JSON.stringify({ name: "matched-controls", type: "module", exports: { ".": "./index.js" } }),
  )
  if (visits) {
    mkdirSync(home + "/visits")
    copyFileSync(new URL("../visits/export.mjs", import.meta.url), home + "/visits/index.js")
    copyFileSync(new URL("../visits/observations.json", import.meta.url), home + "/visits/observations.json")
    writeFileSync(
      home + "/visits/package.json",
      JSON.stringify({ name: "visits-export", type: "module", exports: { ".": "./index.js" } }),
    )
  }
  if (letters)
    await letterSession.openings({
      tasks: batch,
      model,
      version,
      dir: resolve(values.drafts),
      full: methods[0] === "full",
      start: () => start("full", baseURL),
      stop,
      set: (s) => {
        state = s
      },
      api,
    })
  const conditions = pairedEdits
    ? startAt % 2 === 0
      ? ["repeat", "progress"]
      : ["progress", "repeat"]
    : pairedViews
      ? (patch ? startAt % 2 : startAt % 4) === 0
        ? [ordinaryView, comparisonView]
        : [comparisonView, ordinaryView]
      : pairedPlans
        ? startAt % 4 === 0
          ? ["observe", "guide"]
          : ["guide", "observe"]
        : [plan]
  for (const { arm, mode } of methods.flatMap((arm) => conditions.map((mode) => ({ arm, mode })))) {
    if (pairedEdits) editMode = mode
    else if (pairedViews) values.presentation = mode === "ordinary" ? undefined : mode
    else plan = mode
    const folder = pairedPlans || pairedViews || pairedEdits ? join(out, mode) : out
    if (pairedPlans || pairedViews || pairedEdits) mkdirSync(folder, { recursive: true, mode: 0o700 })
    const todo = batch.flatMap((t, offset) => {
      const dest = join(folder, t.id + "-" + arm + ".json")
      if (existsSync(dest)) return []
      const retry = rejected && blocked.source(rejected, t.id, arm, version, model.id)
      return rejected && !retry ? [] : [{ t, dest, retry, i: startAt + offset }]
    })
    if (!todo.length) continue
    await start(arm, baseURL)
    const pending = []
    for (const { t, dest, retry, i } of todo) {
      const resume = await trial(arm, t, i, retry, folder)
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
      if (patch && pairedViews) {
        row.rowMode = mode
        row.firstRequest = state.firstRequest
      }
      if (pairedEdits) {
        assert.equal(state.progress.length, row.calls.length)
        assert.equal(state.progress[0].seen, false)
        row.progress = state.progress
        row.editMode = editMode
      }
      writeFileSync(dest, JSON.stringify(row, null, 2), { flag: "wx" })
      console.log(
        new Date().toISOString(),
        arm,
        t.id,
        row.calls.map((c) => [c.input, c.output, c.ms]),
        row.tailSize,
        rules ? "recorded" : work ? row.decision : row.score.success,
      )
    }
    await stop()
  }
} finally {
  await stop()
  proxy.close()
  rmSync(home, { recursive: true, force: true })
}
