// Works offline. Every variable string is an untrusted quotation.
const el = (id) => document.getElementById(id)
const packet = JSON.parse(el("data").textContent)
const names = {
  opencode: "OpenCode default",
  prune: "Selective pruning",
  improved: "Improved prompt",
  full: "Full history",
  clean: "Clean brief",
  briefcase: "Briefcase",
}
const writers = { qwen: "Qwen3 4B", granite: "Granite 4 Micro", nine: "Qwen3.5 9B" }
const studies = { edit: "Revision cards", patch: "Native file edits" }
const study = el("study"),
  writer = el("writer"),
  other = el("other"),
  task = el("task")
const label = (type, txt, cls) => {
  const e = document.createElement(type)
  e.textContent = txt
  if (cls) e.className = cls
  return e
}
const box = (tag, cls, ...children) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  e.append(...children)
  return e
}
const panel = (name, body) => box("details", "", label("summary", name), label("pre", body || "(empty)"))
const set = (control, pairs, selected) => {
  control.replaceChildren(...pairs.map(([k, v]) => new Option(v, k)))
  if (pairs.some(([k]) => k === selected)) control.value = selected
}
const plural = (n, thing) => n + " " + thing + (n === 1 ? "" : "s")
const num = (n) => n.toLocaleString("en-US")
function load() {
  const s = packet[study.value]
  set(
    writer,
    s.writers.map((w) => [w, writers[w]]),
    writer.value,
  )
  set(
    task,
    s.tasks.map((t, i) => [t.id, i + 1 + " · " + t.label]),
    task.value,
  )
  render()
}
const lines = (from, to, kind) => {
  const row = (txt, mark, cls, title) => {
    const e = label("span", mark, "glyph")
    e.setAttribute("aria-label", title)
    return box("div", "line " + cls, e, label("pre", txt === "" ? "(empty line)" : txt.replaceAll("\r", "␍")))
  }
  if (kind === "keep") return [row(from, "✓", "", "Matches")]
  const entries = []
  if (from !== null) entries.push(row(from, "−", "received", "In the submission"))
  if (to !== null) entries.push(row(to, "+", "needed", "Required instead"))
  return entries
}
function card(method, r, isFile) {
  const head = box(
    "header",
    "",
    box(
      "div",
      "title",
      label("h3", names[method]),
      label("span", r.complete ? "Complete" : "Needs correction", r.complete ? "verdict pass" : "verdict"),
    ),
  )
  if (isFile) {
    head.append(
      label(
        "p",
        r.filled + "/2 values correct · " + (r.preserved ? "Surrounding text intact" : "Other text changed"),
        "status",
      ),
    )
    head.append(
      label("p", plural(r.operations.length, "tool call") + " · " + num(r.input) + " input tokens", "detail"),
    )
  } else {
    head.append(
      label(
        "p",
        plural(r.cost, "line edit") +
          " · Decision " +
          r.decision +
          (r.handed ? " ✓" : " · wrong") +
          (r.queue === "invalid" ? " · No valid file" : ""),
        "status",
      ),
    )
    head.append(
      label(
        "p",
        r.protected +
          "/3 protected lines · " +
          r.fields +
          "/2 factual lines · " +
          num(r.input) +
          " input tokens",
        "detail",
      ),
    )
  }
  if (r.rejected) head.append(label("p", "Tool limit or rejected request · " + r.rejected, "alert"))
  if (!r.raw.trim()) head.append(label("p", "No text was submitted.", "alert"))
  if (r.after !== null && r.after !== undefined)
    head.append(
      label(
        "p",
        "Removing the seven line labels would leave " + plural(r.after, "line edit") + ".",
        "detail",
      ),
    )
  const article = box("article", "", head, ...r.diff.flatMap(([op, from, to]) => lines(from, to, op)))
  if (isFile) article.append(panel("Writer’s reply", r.chat), panel("Tool record", r.operations.join("\n")))
  article.append(panel("Actual saved text", r.raw))
  return article
}
function render() {
  const s = packet[study.value],
    file = study.value === "patch",
    key = writer.value,
    m = other.value
  const current = s.tasks.find((t) => t.id === task.value)
  el("description").textContent = file
    ? "The writer had to replace two placeholders in an existing file using OpenCode’s edit tool. Only a byte-for-byte match passes. The reply in chat is graded separately."
    : "Each seven-line card had new data, an accepted edit and protected wording. A complete card has every line right and goes to the correct local queue."
  const methods = [m, "briefcase"]
  const aggregate = methods.map((arm) => {
    const rows = s.tasks.map((t) => t[key][arm])
    const sum = (field) => rows.reduce((n, r) => n + Number(r[field]), 0)
    const stats = [
      sum("complete") + " of " + rows.length + " complete",
      file ? sum("filled") + "/" + rows.length * 2 + " values correct" : plural(sum("cost"), "line edit"),
      num(sum("input")) + " input tokens",
    ]
    return box(
      "div",
      "",
      label("div", names[arm] + " · All " + s.tasks.length + " assignments", "metric"),
      label("p", stats.join(" · "), "detail"),
    )
  })
  el("overall").replaceChildren(...aggregate)
  el("name").textContent = current.label
  el("target").textContent =
    task.selectedIndex +
    1 +
    " of " +
    s.tasks.length +
    " · " +
    (file ? "proof.txt · Preserve all other bytes" : "Required queue · " + current.expected)
  el("pair").replaceChildren(...methods.map((k) => card(k, current[key][k], file)))
  el("sources").replaceChildren(
    panel("Expected final text", current.target),
    panel("Starting document", current.draft),
    panel(file ? "Current assignment" : "User instructions and revisions", current.brief),
    panel(file ? "Requested source rows" : "Source notes and suggestions", current.records),
  )
  el("notes").textContent =
    (file
      ? "An empty last line represents a final newline. The value checks allow differences in notation. The exact file check does not."
      : "Corrections count entire inserted, removed or changed lines. The original score includes copied numbering and extra commentary. Labels under a submission show a separate cleanup estimate.") +
    " The clean brief and full history have no compactions. Token totals include the comparison’s own summary calls. These exercises used historical public records and local simulations."
  el("stamp").textContent =
    s.version +
    " · Briefcase " +
    s.revision.slice(0, 7) +
    " · " +
    current.id +
    " · Matched comparison with " +
    writers[key]
}
set(
  study,
  Object.keys(packet).map((k) => [k, studies[k]]),
)
set(
  other,
  Object.entries(names).filter(([k]) => k !== "briefcase"),
)
study.onchange = load
writer.onchange = task.onchange = other.onchange = render
for (const [id, amount] of [
  ["prev", -1],
  ["next", 1],
])
  el(id).onclick = () => {
    task.selectedIndex = (task.selectedIndex + amount + task.length) % task.length
    render()
  }
load()
