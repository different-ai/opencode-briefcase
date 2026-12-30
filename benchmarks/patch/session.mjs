// Assemble only the two permitted OpenCode definitions in an isolated
// project. A path outside the three fixtures never reaches the runtime.
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { digest } from "../reports/protocol.mjs"
import { request } from "./tasks.mjs"

export const permissions = [
  { action: "external_directory", resource: "*", effect: "deny" },
  { action: "read", resource: "*", effect: "deny" },
  ...["population.txt", "rates.txt", "rota.txt", "proof.txt"].map((resource) => ({
    action: "read",
    resource,
    effect: "allow",
  })),
  { action: "edit", resource: "*", effect: "deny" },
  { action: "edit", resource: "proof.txt", effect: "allow" },
]

const allowed = ["population.txt", "rates.txt", "proof.txt"]
export class Session {
  constructor(home) {
    this.home = home
    this.tools = []
    this.schema = null
    this.rejected = null
    this.chat = ""
  }
  parse(call) {
    if (call?.type !== "function" || !call.function) return "schema"
    const { name } = call.function
    if (!["read", "edit"].includes(name)) return "tool"
    let args
    try {
      args = JSON.parse(call.function.arguments)
    } catch {
      return "parse"
    }
    if (typeof args?.path !== "string" || Array.isArray(args)) return "schema"
    const path = args.path.startsWith(this.home + "/")
      ? args.path.slice(this.home.length + 1)
      : args.path.replace(/^\.\//, "")
    if (!(name === "read" ? allowed.includes(path) : path === "proof.txt")) return "path"
    if (name === "edit") {
      if (
        !["oldString", "newString"].every((k) => typeof args[k] === "string" && args[k].length <= 8192) ||
        Object.keys(args).some((k) => !["path", "oldString", "newString", "replaceAll"].includes(k)) ||
        ("replaceAll" in args && typeof args.replaceAll !== "boolean")
      )
        return "schema"
    } else if (
      Object.entries(args).some(
        ([k, v]) =>
          k !== "path" &&
          (!["limit", "offset"].includes(k) || !Number.isSafeInteger(v) || v < 0 || v > 10000),
      )
    )
      return "schema"
    return { name, path, args: { ...args, path } }
  }
  remaining(name) {
    return 3 - this.tools.filter((t) => t.name === name).length
  }
  options(body, payload) {
    const tools = body.tools.filter((t) => ["read", "edit"].includes(t.function.name))
    assert.deepEqual(tools.map((t) => t.function.name).sort(), ["edit", "read"])
    const schema = digest(JSON.stringify(tools).replaceAll(this.home, "<home>"))
    if (this.schema) assert.equal(schema, this.schema)
    this.schema = schema
    for (const [n, t] of this.tools.entries()) {
      const message = body.messages.find((m) => m.role === "tool" && m.tool_call_id === "patch" + n)
      assert.ok(message, "Missing result for admitted tool")
      const contents = JSON.stringify(message.content)
      const ok = contents.includes((t.name === "read" ? "Read file " : "Edited ") + t.path)
      if (t.ok !== undefined) assert.equal(t.ok, ok)
      t.ok = ok
    }
    const available = tools.filter((t) => this.remaining(t.function.name) > 0)
    if (available.length) payload.tools = available
    payload.max_tokens = 1024
  }
  answer(reply) {
    if (!reply.tools?.length) {
      this.chat = reply.text ?? ""
      return { role: "assistant", content: this.chat }
    }
    const proposed = reply.tools.map((t) => this.parse(t))
    this.rejected = proposed.find((t) => typeof t === "string") ?? null
    if (
      !this.rejected &&
      ["read", "edit"].some((name) => proposed.filter((t) => t.name === name).length > this.remaining(name))
    )
      this.rejected = "budget"
    if (this.rejected) return { role: "assistant", content: "The local editing request was rejected." }
    const tool_calls = proposed.map(({ name, path, args }, index) => {
      const id = "patch" + this.tools.length
      this.tools.push({ name, path })
      return { id, index, type: "function", function: { name, arguments: JSON.stringify(args) } }
    })
    return { role: "assistant", tool_calls }
  }
}
export function options(state, body, payload) {
  const text = JSON.stringify(body.messages)
  assert.equal(state.phase, "patch")
  assert.ok(text.includes(request))
  const plain = ["clean", "full"].includes(state.arm)
  assert.equal(text.includes("conversation-checkpoint"), !plain)
  if (plain)
    assert.equal(
      body.messages.filter((r) => r.role === "tool").length,
      state.totalReads + state.session.tools.length,
    )
  state.session.options(body, payload)
}

export async function deliver({
  state,
  step,
  home,
  name,
  out,
  checkpoints,
  version,
  inputDigest,
  compactMs,
}) {
  const task = state.task
  const start = readFileSync(join(home, task.draft.path), "utf8")
  assert.equal(start, task.draft.text)
  const session = new Session(home)
  state.phase = "patch"
  state.session = session
  const started = performance.now()
  const rows = await step("prompt", { text: request })
  const workMs = Math.round(performance.now() - started)
  assert.equal(rows.findLast((r) => r.type === "compaction")?.id, checkpoints.at(-1).id)
  for (const src of task.sources) assert.equal(readFileSync(join(home, src.path), "utf8"), src.text)
  const body = readFileSync(join(home, task.draft.path))
  const answer = body.toString("utf8")
  assert.deepEqual(Buffer.from(answer), body)
  writeFileSync(join(out, name + ".txt"), body, { flag: "wx" })
  return {
    id: task.id,
    arm: state.arm,
    version,
    inputDigest,
    checkpoints,
    compactMs,
    workMs,
    calls: state.calls,
    schema: session.schema,
    initial: digest(start),
    answer,
    decision: start === answer ? "unchanged" : "edited",
    tools: session.tools,
    rejected: session.rejected,
    chat: session.chat,
  }
}
