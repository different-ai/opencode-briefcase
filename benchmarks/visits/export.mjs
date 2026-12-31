// The harness installs an immutable public extract as a local connector.
// This fixture supplies only an export. It has no session or model hooks.
import { readFileSync } from "node:fs"
export default {
  id: "visits-export",
  async setup(ctx) {
    const data = JSON.parse(readFileSync(new URL("./observations.json", import.meta.url)))
    await ctx.tool.transform((editor) =>
      editor.add({
        name: "monthly_export",
        description: "Read the DCMS monthly visits extract. Optional exact venue filter.",
        input: { type: "object", properties: { venue: { type: "string" } }, additionalProperties: false },
        options: { codemode: false },
        async execute({ venue }) {
          return { content: JSON.stringify({ data: venue ? data.filter((r) => r.venue === venue) : data }) }
        },
      }),
    )
  },
}
