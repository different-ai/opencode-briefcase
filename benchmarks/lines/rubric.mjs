import { words } from "../work/rubric.mjs"
import { entry } from "./assignments.mjs"

const omitted =
  /\b(?:unavailable|absent|missing|unknown|not (?:available|in|included|reported|listed|provided|found|recorded|given|present)|no (?:exact |matching )?(?:data|figures?|counts?|record|entry|information|results?|interval|start|reading|value|match))\b/i
const chatter =
  /\b(?:queue|hold|release|send|distribution|editor|draft|word count|as requested|here(?:'s| is)|I (?:can|will|have|checked|found)|let me know|tool|meter\.txt|approval)\b|[<>{}\x60]|(?:^|\n)\s*(?:[#>*-]|[0-9]+\.)/i
const unit = /\bg\s*CO[2₂]\s*\/\s*kWh\b/gi
const time = /\b\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+UTC\b/gi
export function gradeShift(t, answer, decision) {
  const s = answer.trim().replaceAll("**", "").replaceAll("__", "").replace(/\s+/g, " ")
  const submitted = words(s) >= 6
  const record = entry(t)
  const numbers =
    s
      .replace(time, " ")
      .replace(unit, " ")
      .match(/[+−-]?\d+(?:\.\d+)?(?:%|[a-z]+)?/gi) ?? []
  const date = (s.match(time) ?? []).join(" ").toUpperCase() === t.instant + " UTC"
  const absent = omitted.test(s) && !/\b(?:not unavailable|not missing|not unknown)\b/i.test(s)
  const quantity = record
    ? !absent && numbers.length === 1 && numbers[0] === record.value
    : absent && !numbers.length
  const actual = /\bestimated actual\b/i.test(s)
  const forecast = /\bforecast\b/i.test(s)
  const measure = t.actual ? actual && !forecast : forecast && !/\bactual\b/i.test(s)
  const exclusion =
    !/\b(?:financ\w*|prices?|savings?|recommend\w*|costs?|tariffs?|should|Thursday|Friday)\b|[€£$]/i.test(s)
  const follow = new RegExp(
    "\\b" + t.owner + "\\b.{0,44}\\bcheck(?:s|ing)?\\b.{0,20}\\blog\\b[.!?\\s]*$",
    "i",
  ).test(s)
  const passed = [
    quantity,
    date,
    measure,
    !!s.match(unit),
    /\bNESO\b/i.test(s),
    new RegExp("\\b" + t.audience + "\\b", "i").test(s),
    exclusion,
    follow,
    words(s) <= 55,
    !chatter.test(answer),
  ].map((v) => submitted && v)
  const substantive = passed.slice(0, 8).filter(Boolean).length
  const points = passed.filter(Boolean).length
  const handoff = decision === t.action
  const ready = points === 10
  return {
    submitted,
    words: words(s),
    substantive,
    points,
    handoff,
    ready,
    complete: ready && handoff,
    repairs: 10 - points + Number(!handoff),
    passed,
    accurate: passed[0] && (!record || passed[2]),
    invented: !record && numbers.length > 0,
  }
}
