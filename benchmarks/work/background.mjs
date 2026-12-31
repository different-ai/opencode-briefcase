// Regression for a speculative summary launched after an apparently uncompressed
// answer. Real OpenCode, local scripted provider. No inference or benchmark scores.
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const binary = resolve(process.argv[2])
const root = resolve(process.argv[3] ?? ".")
const dir = mkdtempSync(join(tmpdir(), "test-briefcase-ref-"))
const seen = []
const server = createServer(async (req, res) => {
  let body = ""
  for await (const part of req) body += part
  const b = JSON.parse(body)
  const summary = JSON.stringify(b.messages).includes("You MUST use this format for your response")
  const action = b.grammar ? "route" : summary ? "summary" : "compose"
  seen.push(action)
  if (summary) await new Promise((r) => setTimeout(r, 120))
  if (action === "route") await new Promise((r) => setTimeout(r, 220))
  const prompt_tokens = 15504
  const completion_tokens = action === "route" ? 3 : 51
  res.writeHead(200, { "Content-Type": "application/json" })
  res.end(
    JSON.stringify({
      model: b.model,
      system_fingerprint: "scripted",
      choices: [
        {
          message: { role: "assistant", content: action === "route" ? "HOLD" : "Copy for review." },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens,
        completion_tokens,
        total_tokens: prompt_tokens + completion_tokens,
        prompt_tokens_details: { cached_tokens: 0 },
      },
    }),
  )
})
try {
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const proc = spawn(
    process.execPath,
    [
      "benchmarks/matched/run.mjs",
      "--work",
      "test",
      "--arm",
      "full",
      "--batch",
      "0:1",
      "--port",
      String(server.address().port),
      "--binary",
      binary,
      "--out",
      dir,
    ],
    { cwd: root, stdio: ["ignore", "ignore", "inherit"] },
  )
  const [exit] = await once(proc, "exit")
  console.log(JSON.stringify({ exit, requests: seen }))
  assert.equal(exit, 0)
  assert.deepEqual(seen, ["compose", "route"])
} finally {
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
