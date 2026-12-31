// Separate local reference. No credentials, provider routing or network fallback.
import assert from "node:assert/strict"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { digest } from "./session.mjs"
import { budget } from "./router.mjs"

export function local(dir, post = fetch) {
  return async function run(label, phase, messages, tools) {
    assert.match(label, /^[a-z0-9-]+$/)
    const file = join(dir, label + ".local")
    const body = JSON.stringify({
      model: "nine-local",
      temperature: 0,
      seed: 17,
      max_tokens: budget(phase),
      stream: false,
      messages,
      ...(tools?.length ? { tools } : {}),
    })
    const hash = digest(body)
    if (existsSync(file)) {
      const prior = JSON.parse(readFileSync(file, "utf8"))
      assert.equal(prior.hash, hash, "Cannot replay a changed local input")
      return prior
    }
    const started = performance.now()
    const response = await post("http://127.0.0.1:48651/v1/chat/completions", {
      method: "POST",
      body,
      headers: { "content-type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(330000),
    })
    if (!response.ok) throw Error("Local writer HTTP " + response.status)
    const { model, choices, usage, system_fingerprint: build } = await response.json()
    assert.equal(model, "nine-local")
    const { message, finish_reason: stop } = choices[0]
    const visible = {
      text: message.content ?? "",
      tools:
        message.tool_calls?.map(({ type, function: f }) => ({
          type,
          function: { name: f.name, arguments: f.arguments },
        })) ?? [],
    }
    assert.ok(phase === "write" || visible.tools.length === 0)
    assert.ok(!/<(?:think|analysis)>/i.test(JSON.stringify(visible)))
    const row = {
      visible,
      phase,
      label,
      model,
      ...(build ? { build } : {}),
      stop,
      hash,
      cost: 0,
      input: usage.prompt_tokens,
      output: usage.completion_tokens,
      cached: usage.prompt_tokens_details?.cached_tokens ?? 0,
      ms: Math.round(performance.now() - started),
    }
    writeFileSync(file, JSON.stringify(row), { mode: 0o600, flag: "wx", flush: true })
    return row
  }
}
