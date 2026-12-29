// Vocabulary only. No model generation, server or remote API.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { realpathSync } from "node:fs"
export function count(texts, name, program, file) {
  const separator = name === "granite" ? "<|end_of_text|>" : "<|endoftext|>"
  assert.ok(texts.length && texts.every((s) => s && !s.includes("<|")))
  const raw = execFileSync(
    realpathSync(program),
    ["--offline", "--stdin", "--ids", "--no-bos", "-m", realpathSync(file)],
    {
      input: separator + texts.join(separator) + separator,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    },
  )
  const ids = JSON.parse(raw)
  const boundary = ids[0]
  const starts = ids.flatMap((token, i) => (token === boundary ? [i] : []))
  assert.equal(starts.at(-1), ids.length - 1, "Tokenizer did not recognize the separator as a single token")
  assert.equal(starts.length, texts.length + 1, "Wrong delimiter count")
  return texts.map((_, i) => starts[i + 1] - starts[i] - 1)
}
