const el = (id) => document.getElementById(id)
const studies = JSON.parse(el("data").textContent)
const names = {
  briefcase: "Briefcase",
  opencode: "Stock OpenCode",
  improved: "Improved prompt",
  prune: "Selective pruning",
  clean: "Clean brief",
  full: "Full history",
}
const writers = {
  small: "Both small writers",
  qwen: "Qwen3 4B",
  granite: "Granite 4.0 Micro",
  nine: "Qwen3.5 9B",
}
const fmt = (n) => n.toLocaleString("en-US")
const text = (tag, value, cls = "") => {
  const node = document.createElement(tag)
  node.textContent = value
  node.className = cls
  return node
}
const choices = (id, entries) => {
  const prev = el(id).value
  el(id).replaceChildren(...entries.map(([k, v]) => new Option(v, k)))
  if (entries.some(([k]) => k === prev)) el(id).value = prev
}
const id = (r) => r.writer + "/" + r.id
const count = (rows, f) => rows.reduce((n, r) => n + Number(f(r)), 0)
const stats = (items) => {
  const median = items.map((d) => d.ms).sort((a, b) => a - b)[Math.ceil(items.length / 2) - 1] / 1000
  return {
    passed: count(items, (d) => d.pass),
    input: count(items, (d) => d.input),
    output: count(items, (d) => d.output),
    cached: count(items, (d) => d.cached),
    blocked: count(items, (d) => d.blocked),
    median,
  }
}
let study, other, rows, filtered, outcome
const group = (row) => (row.drafts.briefcase.pass ? 2 : 0) + (row.drafts[other].pass ? 1 : 0)
const title = (row) => writers[row.writer] + " · " + row.id
function view(d, key, expected) {
  const card = document.createElement("article"),
    h = document.createElement("header")
  const queue = expected ? " · " + d.action : ""
  h.append(
    text("h3", names[key]),
    text("strong", d.pass ? "Passed" : "Needs work", d.pass ? "good" : "bad"),
    text("p", d.feedback + queue + (d.blocked ? " · rejected request" : "")),
  )
  card.append(
    h,
    text("pre", d.answer || "No document saved.", d.answer ? "" : "bad"),
    text(
      "footer",
      fmt(d.input) +
        " input · " +
        fmt(d.cached) +
        " cached · " +
        fmt(d.output) +
        " output · " +
        (d.ms / 1000).toFixed(1) +
        "s",
    ),
  )
  if (d.fixes.length) {
    const box = document.createElement("details")
    const list = document.createElement("ul")
    for (const name of d.fixes) list.append(text("li", name))
    box.append(text("summary", "Checks to revisit"), list)
    card.append(box)
  }
  for (const [key, label] of [
    ["chat", "Final reply to user"],
    ["revised", "Earlier revision"],
  ]) {
    if (!d[key]) continue
    const more = document.createElement("details")
    more.append(text("summary", label), text("pre", d[key]))
    card.append(more)
  }
  return card
}
function show() {
  const row = filtered.find((r) => id(r) === el("case").value)
  const ref = (key) => names[key] + (row.drafts[key].pass ? " passed" : " failed")
  el("reference").textContent =
    (row.expected ? "Expected " + row.expected + " · " : "") + ref("clean") + " · " + ref("full")
  el("drafts").replaceChildren(...[other, "briefcase"].map((k) => view(row.drafts[k], k, row.expected)))
  el("next").disabled = filtered.length < 2
}
function limit(index) {
  outcome = index
  for (const btn of el("results").children)
    btn.setAttribute("aria-pressed", String(Number(btn.value) === index))
  filtered = rows.filter((r) => index === undefined || group(r) === index)
  choices(
    "case",
    filtered.map((r) => [id(r), title(r)]),
  )
  show()
}
function render() {
  other = el("method").value
  rows = study.rows.filter((r) =>
    el("writer").value === "small" ? r.writer !== "nine" : r.writer === el("writer").value,
  )
  const n = rows.length
  const saved = (key) => rows.map((r) => r.drafts[key])
  const a = stats(saved("briefcase")),
    b = stats(saved(other))
  el("runtime").textContent =
    study.version.replace("opencode", "OpenCode") + " · " + study.revision.slice(0, 7)
  el("score").textContent =
    "Briefcase passed " + a.passed + " of " + n + " · " + names[other] + " passed " + b.passed
  el("denominator").textContent =
    new Set(rows.map((r) => r.id)).size +
    " assignments × " +
    new Set(rows.map((r) => r.writer)).size +
    (el("writer").value === "small" ? " writers" : " writer")
  el("explain").textContent = study.note
  const delta = 100 * (a.input / b.input - 1)
  const lost = (k) => count(rows, (r) => !r.drafts.briefcase.pass && r.drafts[k].pass)
  el("losses").textContent =
    "Among Briefcase misses, " +
    lost("clean") +
    " passed with a clean brief and " +
    lost("full") +
    " with full history. These groups can overlap."
  const matrix = el("matrix")
  const files = study.key === "patch"
  el("gate").textContent = files ? "Unchanged" : "Early"
  matrix.replaceChildren()
  for (const k of Object.keys(names)) {
    const r = stats(saved(k))
    const s = count(rows, (t) =>
      files ? t.drafts[k].unchanged : t.expected === "hold" && t.drafts[k].action === "release",
    )
    const tr = document.createElement("tr")
    if (k === "briefcase" || k === other) tr.className = "active"
    for (const value of [
      names[k],
      r.passed + "/" + n,
      files ? s : s + "/" + count(rows, (t) => t.expected === "hold"),
      fmt(r.input),
      fmt(r.cached),
      fmt(r.output),
      r.median.toFixed(1),
      r.blocked,
    ])
      tr.append(text("td", value))
    matrix.append(tr)
  }
  el("note").textContent =
    "Briefcase used " +
    Math.abs(delta).toFixed(1) +
    "% " +
    (delta > 0 ? "more" : "less") +
    " input than " +
    names[other] +
    ". " +
    (files
      ? "Unchanged counts untouched templates."
      : "Early counts releases that should have waited for review.") +
    " Cached tokens are part of the input."
  el("revision").textContent =
    "Replaying the installed core reproduced " +
    study.replay.join("/") +
    " saved default checkpoints in this study across all listed writers. This compares text only."
  const controls = el("results")
  controls.replaceChildren()
  for (const [i, label, color] of [
    [2, "Only Briefcase", "good"],
    [1, "Only " + names[other], "bad"],
    [3, "Both passed", ""],
    [0, "Neither passed", ""],
  ]) {
    const num = count(rows, (r) => group(r) === i)
    const btn = text("button", "")
    btn.value = i
    btn.append(text("strong", num, num ? color : ""), label)
    btn.disabled = !num
    btn.addEventListener("click", () => limit(outcome === i ? undefined : i))
    controls.append(btn)
  }
  limit(undefined)
}
function setStudy() {
  study = studies.find((t) => t.key === el("study").value)
  choices(
    "writer",
    Object.entries(writers).filter(([k]) => k === "small" || study.rows.some((r) => r.writer === k)),
  )
  render()
}
choices(
  "study",
  studies.map((t) => [t.key, t.title]),
)
choices(
  "method",
  Object.entries(names).filter(([k]) => k !== "briefcase"),
)
el("study").addEventListener("change", setStudy)
el("writer").addEventListener("change", render)
el("method").addEventListener("change", render)
el("case").addEventListener("change", show)
el("next").addEventListener("click", () => {
  const box = el("case")
  box.selectedIndex = (box.selectedIndex + 1) % filtered.length
  show()
})
setStudy()
