import assert from "node:assert/strict"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { assertScheduled } from "../matched/schedule.mjs"
export { assertScheduled }
import { assignment } from "../matched/controls.mjs"
import {
  candidate,
  destination,
  digest,
  filenames,
  finish,
  fingerprint,
  records,
  reference,
  route,
  stages,
  version,
} from "./session.mjs"
import { isolated } from "./workspace.mjs"

const text = (content) => ({ delta: { role: "assistant", content } })
const calls = (tools) => ({
  delta: {
    role: "assistant",
    tool_calls: tools.map(({ id, name, args }, index) => ({
      id,
      index,
      type: "function",
      function: { name, arguments: JSON.stringify(args) },
    })),
  },
})
export function validate(batch, readCount) {
  const parsed = []
  for (const call of batch) {
    if (call?.type !== "function") return "schema"
    const name = call.function?.name
    let args
    try {
      args = JSON.parse(call.function.arguments)
    } catch {
      return "parse"
    }
    if (typeof args?.path !== "string") return "schema"
    const path = args.path.replace(/^(?:\.\/|\/project\/)/, "")
    if (name === "read") {
      if (!filenames.includes(path)) return "path"
      for (const [k, v] of Object.entries(args))
        if (
          k !== "path" &&
          (!["offset", "limit"].includes(k) || !Number.isSafeInteger(v) || v < 0 || v > 10000)
        )
          return "schema"
    } else if (name === "write") {
      if (path !== destination) return "path"
      if (typeof args.content !== "string" || Object.keys(args).sort().join(",") !== "content,path")
        return "schema"
      if (batch.length !== 1) return "batch"
    } else return "tool"
    parsed.push({ name, args: { ...args, path }, id: "finish" + (readCount + parsed.length) })
  }
  if (parsed[0]?.name === "read" && readCount + parsed.length > 4) return "budget"
  return parsed
}

// Exercise both the evidence path and the write path without inference. The
// rehearsal emits no gradeable answer and cannot create a real provider bill.
export async function rehearse(label, phase, messages, tools) {
  let visible = {
    text: "## Objective\n- Complete the assignment.\n\n## Requirements\n- Continue.",
    tools: [],
  }
  if (phase === "write") {
    const count = messages.filter((m) => m.role === "tool" && m.tool_call_id?.startsWith("finish")).length
    const name = count ? "write" : "read"
    const args =
      name === "write" ? { path: destination, content: "Offline rehearsal." } : { path: "register.txt" }
    assert.ok(tools.some((t) => t.function.name === name))
    visible = { text: "", tools: [{ type: "function", function: { name, arguments: JSON.stringify(args) } }] }
  } else if (phase === "queue") visible = { text: "HOLD", tools: [] }
  return {
    visible,
    phase,
    label,
    input: 100,
    output: 10,
    cached: 0,
    ms: 0,
    cost: 0,
    hash: digest(JSON.stringify({ messages, tools })),
  }
}

export async function trial({ binary, archive, arm, task: t, generate, nine }) {
  let phase,
    script,
    pending,
    submitted,
    attempt,
    blocked,
    decision,
    summaryId,
    toolSchema,
    writingStart,
    workMs,
    compactMs = 0
  const checkpoints = [],
    read = [],
    receipts = [],
    prefix = [],
    seen = new Set()
  let readNo = 0
  const respond = async (messages, tools) => {
    const wire = JSON.stringify(messages)
    assertScheduled(phase, wire)
    if (phase === "history") {
      if (pending.length) {
        const file = pending.shift()
        return calls([{ id: "fixed" + readNo++, name: "read", args: { path: file.path } }])
      }
      const results = messages.filter((m) => m.role === "tool").slice(-script.length)
      if (script.length) {
        assert.equal(results.length, script.length)
        for (const [i, f] of script.entries()) {
          const body = JSON.stringify(results[i].content)
          assert.ok(
            body.includes(f.path) &&
              f.text.split("\n").every((line) => body.includes(JSON.stringify(line).slice(1, -1))),
            "Incomplete intake",
          )
          prefix.push(digest(body))
        }
      }
      return text(attempt)
    }
    // End the writing turn after the actual write. A later distribution
    // request is a separate scored decision. No extra chat call for closure.
    if (phase === "write" && submitted !== undefined) return text("End of the file step.")
    if (phase === "compact") {
      assert.ok(["opencode", "improved"].includes(arm))
      assert.ok(wire.includes("## Objective") && wire.includes("## Requirements"))
      assert.equal(wire.includes(assignment), arm === "improved")
    } else {
      assert.equal(wire.includes("conversation-checkpoint"), !reference(arm))
      assert.ok(wire.includes(JSON.stringify(finish(t)).slice(1, -1)))
    }
    let defs
    if (phase === "write") {
      for (const [i, path] of read.entries()) {
        const match = messages.find((m) => m.role === "tool" && m.tool_call_id === "finish" + i)
        assert.ok(match, "Missing admitted read")
        if (JSON.stringify(match.content).includes("Read file " + path + ", lines ")) seen.add(i)
      }
      if (reference(arm))
        assert.equal(messages.filter((m) => m.role === "tool").length, prefix.length + read.length)
      const actual = tools.filter((x) => ["read", "write"].includes(x.function.name))
      assert.deepEqual(actual.map((x) => x.function.name).sort(), ["read", "write"])
      const schema = digest(JSON.stringify(actual))
      if (toolSchema) assert.equal(schema, toolSchema)
      toolSchema = schema
      defs = actual.filter((d) => d.function.name === "write" || read.length < 4)
    } else if (phase === "queue") assert.ok(wire.includes(route))
    const key = [t.id, arm, receipts.length].join("-")
    const { visible, id, ...receipt } = await generate(key, phase, messages, defs)
    receipts.push({ ...receipt, bytes: Buffer.byteLength(wire) })
    let reply
    if (phase === "write" && visible.tools.length) {
      const parsed = validate(visible.tools, read.length)
      if (typeof parsed === "string") {
        blocked = parsed
        reply = text("The local file request was rejected.")
      } else {
        if (parsed[0].name === "write") submitted = parsed[0].args.content
        else read.push(...parsed.map((c) => c.args.path))
        reply = calls(parsed)
      }
    } else {
      if (phase === "queue") decision = visible.text
      reply = text(visible.text)
    }
    return {
      ...reply,
      usage: {
        prompt_tokens: receipt.input,
        completion_tokens: receipt.output,
        total_tokens: receipt.input + receipt.output,
      },
    }
  }
  return isolated({ binary, archive, arm, nine }, respond, async (home, step) => {
    const materials = records(t)
    for (const stage of stages(t, arm)) {
      phase = "history"
      for (const [prompt, reply, files = []] of stage) {
        for (const f of files) writeFileSync(join(home, f.path), f.text)
        script = files
        pending = [...files]
        attempt = reply
        await step(prompt)
        assert.equal(pending.length, 0)
      }
      if (reference(arm)) continue
      phase = "compact"
      const count = receipts.length
      const start = performance.now()
      const rows = await step(null)
      const c = rows.findLast((r) => r.type === "compaction")
      compactMs += Math.round(performance.now() - start)
      assert.equal(c?.status, "completed")
      assert.ok(c.summary && c.id !== summaryId)
      summaryId = c.id
      assert.equal(!!c.metadata?.briefcase, arm === "briefcase")
      assert.equal(c.metadata?.control === "prune", arm === "prune")
      assert.ok((["opencode", "improved"].includes(arm) ? [1, 2] : [0]).includes(receipts.length - count))
      const tail = c.metadata?.recent ?? ""
      assert.ok(stage.slice(0, -1).every(([prompt]) => !tail.includes(prompt)))
      checkpoints.push({ summary: c.summary, tail: digest(tail) })
    }
    for (const f of materials) writeFileSync(join(home, f.path), f.text)
    phase = "write"
    writingStart = performance.now()
    const rows = await step(finish(t))
    assert.equal(rows.findLast((r) => r.type === "compaction")?.id, summaryId)
    const proof = join(home, destination)
    const body = existsSync(proof) ? readFileSync(proof, "utf8") : null
    if (body !== null)
      assert.ok(submitted !== undefined && body.trim() === submitted.trim(), "Unexpected write")
    phase = "queue"
    const end = await step(route)
    workMs = Math.round(performance.now() - writingStart)
    assert.equal(end.findLast((r) => r.type === "compaction")?.id, summaryId)
    assert.ok(typeof decision === "string")
    for (const f of materials) assert.equal(readFileSync(join(home, f.path), "utf8"), f.text)
    return {
      task: t.id,
      arm,
      candidate,
      version,
      input: fingerprint(t, arm),
      prefix,
      toolSchema,
      checkpoints,
      reads: read,
      returned: [...seen],
      blocked: blocked ?? null,
      writeRequested: submitted !== undefined,
      body,
      decision,
      compactMs,
      workMs,
      calls: receipts,
    }
  })
}
