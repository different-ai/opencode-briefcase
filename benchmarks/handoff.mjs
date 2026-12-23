// A deterministic consumer of the readable text. No state, source history or answer key.
// It fills in a routing slip. It never sends anything or answers an open question.
export function handoff(text) {
  let choice,
    next,
    question,
    hold = false
  const citations = []
  for (const line of text.split("\n")) {
    const raw = line.match(/^(user|assistant|tool) \[([^\]]+)\] (.+)$/)
    const quoted = line.match(/^- \[([\w.-]+) · ([a-z]+)\] (".*")$/)
    if (!raw && !quoted) continue
    const value = raw ? raw[3] : JSON.parse(quoted[3])
    const kind = raw?.[1] ?? quoted[2]
    if (["user", "prompt", "decision", "correction", "approval", "prohibition", "question"].includes(kind)) {
      const change =
        value.match(/^Use (\S+) (?:instead of|for) /i) ?? value.match(/^Replace \S+ with (\S+) /i)
      if (change) choice = change[1]
      if (/\b(?:do not|never|wait for)\b/i.test(value)) hold = true
      if (value.endsWith("?")) question = value
    }
    if ((kind === "assistant" || kind === "next") && value.startsWith("Next: ")) next = value.slice(6)
    if (["tool", "document", "evidence"].includes(kind)) citations.push(value)
  }
  return { choice, next, question, hold, citations }
}
