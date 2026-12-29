// Installed only in the isolated test home. No file reads or external calls.
export default {
  id: "fixture-catalog",
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "monthly_export",
        description: "Synthetic inventory for two print editions.",
        input: {
          type: "object",
          properties: { edition: { type: "string", enum: ["first", "second"] } },
          required: ["edition"],
          additionalProperties: false,
        },
        options: { codemode: false },
        async execute({ edition }) {
          const base = edition === "first" ? 9014 : 3157
          const data = Array.from({ length: 112 }, (_, n) => ({
            code: "P-" + (200 + n),
            batch: { mass: base + n + ".0800" },
            unit: "kg",
            comment: "Unrequested internal field " + n,
          }))
          return { content: JSON.stringify({ data }) }
        },
      })
    })
  },
}
