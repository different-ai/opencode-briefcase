// A second plugin for the isolated runtime test. Keep the candidate pending
// until the test has interrupted the active request. Report only its coverage.
export default {
  id: "fixture-gate",
  async setup(ctx) {
    let count = 0
    await ctx.session.hook("compaction", async (event) => {
      const state = event.result?.metadata?.briefcase?.state
      if (!state) return
      event.result.metadata.fixtureProposal = ++count
      if (count > 1) return
      const url = new URL(ctx.options.endpoint)
      if (url.hostname !== "127.0.0.1") throw Error("Local fixture only")
      await fetch(url, {
        method: "POST",
        body: JSON.stringify({
          coverage: state.coverage,
          hasFirst: state.items.some((i) => i.text === "Use February for the report."),
        }),
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      })
    })
  },
}
