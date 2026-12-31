import { readFileSync } from "node:fs"
import { join } from "node:path"
import { digest } from "../reports/protocol.mjs"

export const feeds = {
  debt: { label: "Debt to the Penny", key: "record_date", values: ["tot_pub_debt_out_amt"], array: "data" },
  fx: {
    label: "Treasury reporting rates",
    key: "country_currency_desc",
    values: ["exchange_rate", "effective_date"],
    array: "data",
  },
  event: { label: "Earthquake catalog", key: "id", values: ["mag"], array: "features" },
  solar: { label: "Solar activity", key: "time-tag", values: ["observed_swpc_ssn"] },
}
export function read(dir, name) {
  const config = feeds[name]
  const response = JSON.parse(readFileSync(join(dir, name + ".json"), "utf8"))
  const rows = config.array
    ? response[config.array]
    : response.filter((r) => r["time-tag"] >= "1997-01" && r["time-tag"] <= "2024-12")
  // Hold volatile metadata outside the exercise. Model the minified payload
  // obtained when a connector returns structured records in one tool call.
  const packet = JSON.stringify(config.array ? { [config.array]: rows } : rows)
  return { name, rows, packet, hash: digest(packet), bytes: Buffer.byteLength(packet), ...config }
}
