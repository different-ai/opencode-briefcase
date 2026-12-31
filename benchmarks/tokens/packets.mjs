import { compact, estimate } from "opencode-briefcase/core"
import { replay } from "../work/replay.mjs"
import { load } from "../work/protocol.mjs"
import assert from "node:assert/strict"

function corpora() {
  const rows = Array.from({ length: 180 }, (_, n) => ({
    id: "XJ-" + (3000 + n),
    total: 1750 + n * 11,
    lat: (51.5128 + n / 1000).toFixed(6),
    unit: "USD",
    active: n % 4 === 1,
    due: "2026-04-" + String((n % 29) + 1).padStart(2, "0"),
  }))
  const sample = (f) => rows.map((r, n) => f(r, n)).join("\n")
  return {
    correspondence: sample(
      (r, n) =>
        "Request " +
        r.id +
        " concerns the " +
        ["upper", "lower", "northern", "western"][n % 4] +
        " office. Keep the entrance open while the team moves the filing cabinets. The contractor can begin work on " +
        r.due +
        ".",
    ),
    ledger: sample((r, n) =>
      [
        r.id,
        r.due,
        r.total,
        r.total + 5,
        n * (r.total + 1),
        r.unit,
        "=SUM(C" + (n + 1) + ":D" + (n + 1) + ")",
      ].join(" | "),
    ),
    connector: JSON.stringify({ data: rows }),
    ids: sample((r, n) =>
      [
        "Invoice",
        r.id,
        (314159265358979n + BigInt(n) * 899n).toString(),
        "Receipt",
        r.total * 6789212,
        r.due,
      ].join(" "),
    ),
    french: sample(
      (r) =>
        "Dossier " +
        r.id +
        " — À l’entrée, l’équipe vérifie les horaires annoncés pour le " +
        r.due +
        ". Les chèques doivent être signés.",
    ),
    arabic: sample(
      (r) => "ملف " + r.id + " — يُرجى مراجعة نفقات الشهر في التقرير المرفق. سيصل الرد بعد موافقة الإدارة.",
    ),
    japanese: sample(
      (r) =>
        r.id + " の見積もり金額は " + r.total + " 米ドルです。資料は承認されるまで送付しないでください。",
    ),
    han: sample(
      (r) =>
        "申请编号 " + r.id + "，预计交付时间为 " + r.due + "。请先检查合同的修订日期，再更新项目时间表。",
    ),
  }
}
export function calibration(core = { compact }, method = "ordinary") {
  const samples = []
  for (const t of load("dev")) {
    const summaries = replay(t, core.compact, method === "weighted" ? { tokenEstimate: "weighted" } : {})
    for (const [i, text] of summaries.entries())
      samples.push({ label: t.id + "-" + i, group: "work", text, budget: 2400 })
  }
  for (const [group, body] of Object.entries(corpora())) {
    const turns = [
      {
        id: "request",
        role: "user",
        text: "Check the latest approved register for XJ-3141 and cite the exact entry. Keep the memo internal.",
      },
      { id: "export", role: "tool", text: body },
    ]
    for (const budget of [640, 1200, 2400]) {
      const r = compact(turns, { targetTokens: budget })
      assert.ok(r.ok && estimate(r.summary) <= budget)
      samples.push({ label: group + "-" + budget, group, text: r.summary, budget, turns })
    }
  }
  return samples
}
