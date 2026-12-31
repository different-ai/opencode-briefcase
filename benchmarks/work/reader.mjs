// This script is embedded in a local HTML document. Render every answer as text.
const get = (id) => document.getElementById(id)
const { items, stamp } = JSON.parse(get("packet").textContent)
const create = (tag, text, style) => {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (style) node.className = style
  return node
}
const box = (tag, style, ...children) => {
  const node = create(tag, undefined, style)
  node.append(...children)
  return node
}
const note = (text) => create("p", text, "note")
const text = (s) => create("pre", s)
const panel = (title, ...children) => box("details", "", create("summary", title), ...children)
const option = (label, choices, selected, onChange) => {
  const node = create("select")
  node.setAttribute("aria-label", label)
  for (const [value, name] of Object.entries(choices)) node.add(new Option(name, value))
  node.value = selected
  node.addEventListener("change", () => onChange(node.value))
  return node
}
const button = (label, action) => {
  const node = create("button", label)
  node.addEventListener("click", action)
  return node
}
const forward = button("Next", () => move(1))
const back = button("Previous", () => move(-1))
const nav = get("nav"),
  reader = get("reader"),
  controls = get("controls")
const count = create("output")
let index = 0
const menu = option(
  "Assignment",
  Object.fromEntries(items.map((t, i) => [i, i + 1 + " · " + t.title + (stamp ? "" : " · " + t.writer)])),
  "0",
  (value) => move(Number(value) - index),
)
menu.id = "task"
nav.append(back, menu, forward, count)
function move(amount) {
  index = Math.max(0, Math.min(items.length - 1, index + amount))
  menu.value = String(index)
  show()
  window.scrollTo(0, 0)
}
function show() {
  const t = items[index]
  back.disabled = index === 0
  forward.disabled = index === items.length - 1
  reader.replaceChildren(
    create("p", stamp ? "EDITORIAL REVIEW" : "BRIEFCASE   /   SAVED WORK", "kicker"),
    create("h1", t.title),
  )
  const brief = panel("Current brief", text(t.brief))
  const sources = panel(
    "Source material",
    ...t.sources.map((f) => box("div", "sub", create("h3", f.path), create("pre", f.text, "source"))),
  )
  brief.open = Boolean(stamp)
  reader.append(brief, sources)
  if (t.history) reader.append(panel("Original instructions and revisions", text(t.history.join("\n\n"))))
  if (stamp) review(t)
  else compare(t)
}

const severity = {
  "": "Choose editing effort",
  ready: "Ready as written",
  light: "Light copy edit",
  revise: "Substantive revision",
  missing: "No usable attempt",
}
const prefer = { "": "Choose a verdict", a: "Draft A", b: "Draft B", tie: "No meaningful difference" }
const ballots = items.map(() => ({ a: "", b: "", pick: "" }))
const rated = () => ballots.filter((b) => b.a && b.b && b.pick).length
function progress() {
  count.textContent = rated() + " / " + items.length + " reviewed"
}
function review(t) {
  progress()
  const ballot = ballots[index]
  const judge = (title, key, options) =>
    box(
      "label",
      "",
      title,
      option(title, options, ballot[key], (v) => {
        ballot[key] = v
        progress()
      }),
    )
  const drafts = ["a", "b"].map((key) => {
    const title = "Draft " + key.toUpperCase()
    return box(
      "section",
      "pair",
      create("h2", title),
      create("pre", t[key].trim() ? t[key] : "[Empty submission]", "copy"),
      judge(title + " editing effort", key, severity),
    )
  })
  reader.append(
    box(
      "div",
      "sub",
      note(
        "Check both drafts against the current brief and sources. Grade the document alone. Light edits cover surface issues only. Wrong facts, missing requirements or prohibited details require substantive revision. Select no usable attempt for a refusal, a raw source dump or a different task.",
      ),
    ),
    box("div", "grid", ...drafts),
    judge("Which draft needs less correction for its intended reader?", "pick", prefer),
  )
}
function download() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ stamp, ballots }) + "\n"], { type: "application/json" }),
  )
  const link = create("a")
  link.href = url
  link.download = "review-" + stamp.slice(0, 8) + "-" + rated() + ".json"
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
if (stamp) {
  const resume = create("input")
  resume.type = "file"
  resume.accept = ".json"
  const status = create("output")
  resume.addEventListener("change", async () => {
    try {
      const file = resume.files[0]
      if (!file || file.size > 100000) throw Error()
      const saved = JSON.parse(await file.text())
      if (saved.stamp !== stamp || !Array.isArray(saved.ballots) || saved.ballots.length !== items.length)
        throw Error()
      const valid = (v, object) => typeof v === "string" && Object.hasOwn(object, v)
      const restored = saved.ballots.map(({ a, b, pick }) => {
        if (!valid(a, severity) || !valid(b, severity) || !valid(pick, prefer)) throw Error()
        return { a, b, pick }
      })
      if (
        ballots.some((b) => b.a || b.b || b.pick) &&
        !confirm("Replace the current ratings with the saved ones?")
      )
        return
      ballots.splice(0, ballots.length, ...restored)
      const at = ballots.findIndex((b) => !(b.a && b.b && b.pick))
      move((at < 0 ? 0 : at) - index)
      status.textContent = "Restored saved ratings."
    } catch {
      status.textContent = "Choose a ratings file from this review."
    } finally {
      resume.value = ""
    }
  })
  controls.append(
    button("Save ratings", download),
    box("label", "", "Resume saved ratings", resume),
    status,
    note(
      "Save before closing. Your ratings stay in memory until you save a copy. Only a complete review can be scored.",
    ),
  )
}

const names = {
  briefcase: "Briefcase",
  opencode: "Stock OpenCode",
  improved: "Improved prompt",
  prune: "Tool pruning",
  full: "Full history",
  clean: "Clean brief",
}
let against = "opencode"
function table(headers, rows) {
  const body = create("tbody")
  for (const [id, ...cells] of rows) {
    const tr = create("tr")
    if (id === "briefcase" || id === against) tr.dataset.active = "yes"
    for (const [i, value] of cells.entries()) {
      const cell = create(i ? "td" : "th", value, value === "Miss" ? "no" : value === "Pass" ? "yes" : "")
      if (!i) cell.scope = "row"
      tr.append(cell)
    }
    body.append(tr)
  }
  return box(
    "div",
    "scroll",
    box("table", "", box("thead", "", box("tr", "", ...headers.map((s) => create("th", s)))), body),
  )
}
function totals(writer) {
  const set = items.filter((t) => t.writer === writer)
  const sum = (rows, count) => rows.reduce((n, r) => n + count(r), 0)
  const rows = Object.entries(names).map(([arm, name]) => {
    const group = set.map((r) => r.copies[arm])
    return [
      arm,
      name,
      sum(group, (r) => r.content) + " / " + (set[0].n ?? 8) * set.length,
      sum(group, (r) => r.repairs),
      sum(group, (r) => +r.complete) + " / " + set.length,
      sum(group, (r) => r.input).toLocaleString("en"),
      Math.round(sum(group, (r) => r.ms) / 1000),
    ]
  })
  return panel(
    "All " + set.length + " tasks with this writer",
    table(["Method", "Content", "Misses", "Complete", "Input tokens", "Seconds"], rows),
    note(
      "All model inputs, including summary and routing requests. Time includes compaction and completion, excluding setup. Context and elapsed time can differ between methods.",
    ),
  )
}
function compare(t) {
  count.textContent = index + 1 + " / " + items.length
  const a = t.copies.briefcase,
    b = t.copies[against]
  const change = option("Compare with", Object.fromEntries(Object.entries(names).slice(1)), against, (v) => {
    against = v
    show()
    get("against").focus()
  })
  change.id = "against"
  const cards = ["briefcase", against].map((arm) => {
    const c = t.copies[arm]
    return box(
      "section",
      "",
      create("h2", names[arm]),
      create(
        "p",
        c.content +
          " / " +
          (t.n ?? 8) +
          (t.history ? " editorial · " : " content · ") +
          c.repairs +
          " missed in total · " +
          c.queue.toUpperCase(),
        c.complete ? "yes" : "no",
      ),
      create("pre", c.body.trim() ? c.body : "[Empty submission]", "copy"),
      ...(c.trace ? [note(c.trace)] : []),
      ...(c.notes ? [note(c.notes)] : []),
      ...(c.checkpoints ?? []).map((s, i) => panel("Checkpoint " + (i + 1), text(s))),
    )
  })
  const mark = (x) => (x ? "Pass" : "Miss")
  const checks = t.checks.map((label, i) => ["", label, mark(a.passed[i]), mark(b.passed[i])])
  checks.push([
    "",
    "Queue · " + t.expected.toUpperCase(),
    mark(t.expected === a.queue),
    mark(t.expected === b.queue),
  ])
  reader.append(
    box(
      "div",
      "row",
      box("label", "", "Compare with", change),
      create("p", t.writer + "   /   " + t.family, "kicker"),
    ),
    box("div", "grid", ...cards),
    create("h2", "What the checks found"),
    note(
      t.history
        ? "Ten editorial checks on the saved file and one queue decision. Empty files miss all editorial checks. One reader graded the files without method labels."
        : "Eight content checks, two presentation checks and one simulated queue decision. Misses approximate correction work. A pass can still hide a factual or editorial error.",
    ),
    table(["Check", "Briefcase", names[against]], checks),
    totals(t.writer),
  )
  controls.replaceChildren(
    note(
      t.history
        ? "Fictional assignments. Source excerpts include superseded drafts. No document was sent."
        : "Synthetic assignments with local model responses. Source statements may be superseded. No document was sent.",
    ),
  )
}

show()
