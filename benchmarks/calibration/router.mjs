// Explicit opt-in only. Neither this code nor credentials ship with the plugin.
import assert from "node:assert/strict"
import { existsSync, readFileSync, writeFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { digest } from "./session.mjs"

const host = "https://openrouter.ai/api/v1"
export const model = "deepseek/deepseek-v4-pro-0813"
const aliases = [model, "deepseek/deepseek-v4-pro-20260813"]
const max_price = { prompt: 1.32, completion: 3.96, request: 0 }
const context = 1048576
const nano = 1e9
export const limit = 25 * nano
// Even a full context at the maximum prompt rate + the largest completion
// costs less than $1.41. Reserve $1.70 before every POST, no tokenizer needed.
export const reserve = 1700000000
export const budget = (phase) => ({ compact: 4096, write: 2048, queue: 48 })[phase]
export const usd = (amount) => (amount / nano).toFixed(9)

function requirePrice(amount, max) {
  assert.ok(amount !== undefined && amount !== null && +amount > 0 && +amount <= max / 1e6, "Unexpected rate")
}
export function verifyEndpoint(result) {
  const endpoint = result.data.endpoints.find((e) => e.tag === "deepseek")
  assert.equal(endpoint?.model_id, model)
  assert.equal(endpoint.status, 0)
  assert.equal(endpoint.context_length, context)
  assert.ok(endpoint.max_completion_tokens >= budget("compact"))
  for (const p of ["reasoning", "max_tokens", "tools", "temperature"])
    assert.ok(endpoint.supported_parameters.includes(p))
  const { pricing } = endpoint
  for (const rates of [pricing, ...(pricing.overrides ?? [])]) {
    requirePrice(rates.prompt, max_price.prompt)
    requirePrice(rates.completion, max_price.completion)
    if (rates.input_cache_read) requirePrice(rates.input_cache_read, max_price.prompt)
    for (const k of ["request", "internal_reasoning", "input_cache_write"]) assert.equal(+(rates[k] ?? 0), 0)
  }
  return { input: pricing.prompt, output: pricing.completion, cache: pricing.input_cache_read }
}

export function payload(phase, messages, tools) {
  assert.ok(budget(phase))
  assert.ok(
    !tools?.length || (phase === "write" && tools.every((t) => ["read", "write"].includes(t.function.name))),
  )
  return {
    model,
    temperature: 0,
    stream: false,
    reasoning: { effort: "none" },
    provider: { only: ["deepseek"], allow_fallbacks: false, require_parameters: true, max_price },
    max_tokens: budget(phase),
    messages,
    ...(tools?.length ? { tools } : {}),
  }
}

function authorize(cost) {
  assert.ok(
    Number.isSafeInteger(cost) && cost >= 0 && cost + reserve <= limit,
    "Insufficient headroom. Stop.",
  )
}
export function inspect(reply, phase) {
  const u = reply.usage,
    c = reply.choices?.[0]
  assert.ok(aliases.includes(reply.model) && reply.provider === "DeepSeek", "Unexpected model or provider")
  assert.ok(typeof reply.id === "string" && reply.id.startsWith("gen-"))
  assert.ok(
    typeof u?.cost === "number" && u.cost >= 0 && u.cost * nano <= reserve,
    "Missing or invalid usage cost",
  )
  assert.ok(Number.isSafeInteger(u.prompt_tokens) && u.prompt_tokens > 0 && u.prompt_tokens <= context)
  assert.ok(
    Number.isSafeInteger(u.completion_tokens) &&
      u.completion_tokens >= 0 &&
      u.completion_tokens <= budget(phase),
  )
  assert.ok(c && !c.error && c.message && (phase === "write" || !c.message.tool_calls?.length))
  const reasoning = u.completion_tokens_details?.reasoning_tokens ?? 0
  assert.equal(reasoning, 0, "Reasoning unexpectedly enabled")
  // Record only visible output and accounting. Never retain reasoning or headers.
  return {
    id: reply.id,
    visible: {
      text: c.message.content ?? "",
      tools:
        c.message.tool_calls?.map(({ type, function: f }) => ({
          type,
          function: { name: f.name, arguments: f.arguments },
        })) ?? [],
    },
    cost: Math.ceil(u.cost * nano),
    model: reply.model,
    provider: reply.provider,
    input: u.prompt_tokens,
    output: u.completion_tokens,
    cached: u.prompt_tokens_details?.cached_tokens ?? 0,
    stop: c.finish_reason,
    phase,
  }
}
function write(path, row) {
  writeFileSync(path, JSON.stringify(row), { mode: 0o600, flag: "wx", flush: true })
}
const read = (path) => JSON.parse(readFileSync(path, "utf8"))
export function receipts(dir) {
  return readdirSync(dir)
    .filter((p) => p.endsWith(".reserved"))
    .sort()
    .map((p) => {
      const f = join(dir, p)
      const bill = read(f)
      const settled = existsSync(f + ".paid") ? read(f + ".paid") : null
      if (settled) {
        assert.equal(bill.hash, settled.hash)
        assert.ok(Number.isSafeInteger(settled.cost) && settled.cost >= 0 && settled.cost <= reserve)
      }
      return { bill, settled, cost: settled?.cost ?? reserve }
    })
}

const http = async (path, token, body) => {
  const r = await fetch(host + path, {
    ...(body ? { method: "POST", body } : {}),
    headers: { ...(token ? { Authorization: "Bearer " + token } : {}), "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(150000),
  })
  if (!r.ok) throw Error("OpenRouter HTTP " + r.status)
  return r.json()
}

// One directory, one sequential producer. Keep each debit after a timeout
// and refuse another inference while any bill is unresolved.
export function router(dir, token, request = http) {
  assert.ok(token.startsWith("sk-or-") && !/\s/.test(token), "Provide a single key on standard input")
  let busy = false
  return async function run(label, phase, messages, tools) {
    assert.ok(!busy && /^[a-z0-9-]+$/.test(label))
    busy = true
    try {
      const body = JSON.stringify(payload(phase, messages, tools))
      const hash = digest(body)
      const key = join(dir, label + ".reserved")
      if (existsSync(key + ".paid")) {
        const receipt = read(key + ".paid")
        assert.ok(existsSync(key) && receipt.hash === hash, "Cannot replay a changed input")
        return receipt
      }
      const rates = verifyEndpoint(await request("/models/" + model + "/endpoints"))
      const rows = receipts(dir)
      assert.ok(
        rows.every((row) => row.settled),
        "An earlier request remains unresolved. Stop.",
      )
      authorize(rows.reduce((s, r) => s + r.cost, 0))
      write(key, { label, phase, hash, rates, reserve, started: new Date().toISOString() })
      const t = performance.now()
      const response = await request("/chat/completions", token, body)
      const row = { ...inspect(response, phase), ms: Math.round(performance.now() - t), label, hash }
      assert.ok(!JSON.stringify(row).includes(token), "Unexpected credential in result")
      write(key + ".paid", row)
      return row
    } finally {
      busy = false
    }
  }
}

export async function reconcile(dir, token, request = http) {
  const rows = receipts(dir)
  let total = 0
  const ids = new Set()
  for (const { settled: r, bill } of rows) {
    assert.ok(r && !ids.has(r.id), "Missing or duplicated generation")
    ids.add(r.id)
    const file = join(dir, bill.label + ".confirmed")
    const data = existsSync(file)
      ? read(file)
      : (await request("/generation?id=" + encodeURIComponent(r.id), token)).data
    const { id, total_cost, provider_name, model: resolved } = data
    assert.equal(id, r.id)
    assert.ok(aliases.includes(resolved) && provider_name === "DeepSeek")
    assert.ok(typeof total_cost === "number" && Math.abs(total_cost * nano - r.cost) <= 2, "Cost mismatch")
    if (!existsSync(file)) write(file, { id, total_cost, provider_name, model: resolved })
    total += r.cost
  }
  assert.ok(total <= limit)
  return { matched: ids.size, usd: usd(total) }
}
