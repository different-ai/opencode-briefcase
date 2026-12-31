import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { createServer } from "node:http"
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { setTimeout as wait } from "node:timers/promises"
import { settings as schedule } from "../matched/schedule.mjs"
export { schedule as settings }
import { destination, filenames } from "./session.mjs"

// This project never inherits the key, open files, environment or cwd of
// the evaluator. Both the provider bridge and runtime have random passwords.
const listen = async (s) => {
  s.listen(0, "127.0.0.1")
  await once(s, "listening")
  return s.address().port
}
const rules = [
  ...["external_directory", "edit", "read"].map((action) => ({ action, resource: "*", effect: "deny" })),
  ...filenames.map((resource) => ({ action: "read", resource, effect: "allow" })),
  { action: "edit", resource: destination, effect: "allow" },
]
function configure(home, arm, port, apiKey, archive, model, context) {
  const plugins = []
  if (arm === "briefcase") {
    execFileSync(
      "npm",
      ["install", "--prefix", home, "--ignore-scripts", "--offline", "--no-audit", "--no-fund", archive],
      { stdio: "ignore" },
    )
    plugins.push(join(home, "node_modules/opencode-briefcase"))
  }
  if (["improved", "prune"].includes(arm)) {
    const dir = join(home, "controls")
    mkdirSync(dir)
    copyFileSync(new URL("../matched/controls.mjs", import.meta.url), join(dir, "index.js"))
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ name: "matched-controls", type: "module", exports: { ".": "./index.js" } }),
    )
    plugins.push({ package: dir, options: { method: arm, work: true } })
  }
  const settings = { apiKey, baseURL: "http://127.0.0.1:" + port + "/v1" }
  const config = {
    ...schedule(arm),
    plugins,
    permissions: rules,
    model: model.providerID + "/" + model.id,
    providers: {
      calibration: {
        package: "@opencode/ai/providers/openai-compatible",
        settings,
        models: { [model.id]: { limit: { context, output: 4096 } } },
      },
    },
  }
  writeFileSync(join(home, "opencode.json"), JSON.stringify(config))
}
const synthetic = (value, home, privateValues) => {
  const body = JSON.stringify(value)
    .replaceAll(home, "/project")
    .replaceAll("/private/tmp/opencode", "/tmp/opencode")
  if (
    privateValues.some((x) => body.includes(x)) ||
    /\/Users\/|\/home\/|\/private\/|\/var\/folders|sk-or-|BEGIN (RSA |OPENSSH )?PRIVATE KEY|https?:\/\/(127\.0\.0\.1|localhost)/i.test(
      body,
    )
  )
    throw Error("Unrecognized environment data in prompt")
  return JSON.parse(body)
}

export async function isolated({ binary, archive, arm, nine }, respond, run) {
  const model = { providerID: "calibration", id: nine ? "nine-local" : "deepseek-v4-pro-0813" }
  const home = realpathSync(mkdtempSync(join(tmpdir(), "briefcase-ticket-")))
  const key = randomUUID(),
    password = randomUUID()
  let proc, failure
  const proxy = createServer(async (request, res) => {
    try {
      if (failure) throw failure
      if (request.url !== "/v1/chat/completions" || request.headers.authorization !== "Bearer " + key)
        throw Error("Unknown origin")
      let body = ""
      for await (const chunk of request) body += chunk
      const parsed = JSON.parse(body)
      assert.equal(parsed.model, model.id)
      const { messages, tools } = synthetic({ messages: parsed.messages, tools: parsed.tools }, home, [
        key,
        password,
      ])
      const { delta, usage } = await respond(messages, tools)
      res.writeHead(200, { "Content-Type": "text/event-stream" })
      for (const part of [
        { choices: [{ index: 0, delta, finish_reason: null }] },
        {
          choices: [{ index: 0, delta: {}, finish_reason: delta.tool_calls ? "tool_calls" : "stop" }],
          usage,
        },
      ])
        res.write(
          "data: " +
            JSON.stringify({
              id: "chatcmpl-" + randomUUID(),
              model: model.id,
              object: "chat.completion.chunk",
              created: 1,
              ...part,
            }) +
            "\n\n",
        )
      res.end("data: [DONE]\n\n")
    } catch (e) {
      failure ??= e
      res.writeHead(400, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: { message: "Trial interrupted" } }))
    }
  })
  try {
    configure(home, arm, await listen(proxy), key, archive, model, nine ? 40960 : 1048576)
    const s = createServer(),
      port = await listen(s)
    s.close()
    const env = {
      HOME: home,
      PATH: process.env.PATH,
      XDG_DATA_HOME: home + "/data",
      XDG_STATE_HOME: home + "/state",
      XDG_CACHE_HOME: home + "/cache",
      XDG_CONFIG_HOME: home + "/config",
      OPENCODE_SERVER_PASSWORD: password,
      OPENCODE_DISABLE_MODELS_FETCH: "1",
    }
    proc = spawn(binary, ["serve", "--hostname", "127.0.0.1", "--port", String(port)], {
      cwd: home,
      env,
      stdio: "ignore",
    })
    async function api(path, data) {
      const res = await fetch("http://127.0.0.1:" + port + "/api/" + path, {
        method: data ? "POST" : "GET",
        headers: {
          authorization: "Basic " + Buffer.from("opencode:" + password).toString("base64"),
          "content-type": "application/json",
        },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(360000),
        redirect: "error",
      })
      const text = await res.text()
      if (failure) throw failure
      if (!res.ok) throw Error("OpenCode HTTP " + res.status)
      return text ? JSON.parse(text).data : null
    }
    for (let n = 0; n <= 200; n++) {
      try {
        await api("plugin")
        break
      } catch (e) {
        if (n === 200 || proc.exitCode !== null) throw e
      }
      await wait(100)
    }
    const session = "session/" + (await api("session", { title: "Production desk", model })).id + "/"
    return await run(home, async (text) => {
      if (text === null) await api(session + "compact", {})
      else await api(session + "prompt", { text })
      await api("experimental/" + session + "wait", {})
      const rows = await api(session + "context")
      assert.ok(!rows.some((r) => r.type === "idle" && r.error), "OpenCode error")
      return rows
    })
  } finally {
    if (proc && proc.exitCode === null && !proc.signalCode) {
      const complete = once(proc, "exit")
      proc.kill()
      const timer = setTimeout(() => proc.kill("SIGKILL"), 4000)
      await complete
      clearTimeout(timer)
    }
    proxy.close()
    proxy.closeAllConnections()
    rmSync(home, { recursive: true, force: true })
  }
}
