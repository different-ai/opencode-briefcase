# Integrating a downstream client

OpenWork's [public constants at the inspected development revision](https://github.com/different-ai/openwork/blob/5c0b34530048f5fd8efe5dca487fe89bf0dccad6/constants.json) select OpenCode v2.4.6. Briefcase also passed the [compatibility checks](../opencode-integration.md#compatibility) on 2.6.7. No OpenWork dependency is needed.

1. Offer a workspace opt-in. Register the installed directory through OpenCode's `plugins` array. Keep the model's ordinary summary mode and one compaction owner. Remove the entry to disable.
2. Trigger a manual checkpoint with `POST /api/session/{sessionID}/compact`. Wait for completion. Read the latest completed compaction from `GET /api/session/{sessionID}/context`, including newer messages. Consult the [tagged API](https://github.com/anomalyco/opencode/blob/v2.4.6/packages/protocol/openapi.json) for authentication, event shapes and location routing.
3. Validate `message.metadata.briefcase.state` with `validate` from `opencode-briefcase/core`. Present selected requirements, scope, historical decisions, evidence and review flags as a snapshot. Treat missing or unknown metadata as an ordinary OpenCode checkpoint. It cannot identify the cause of a fallback.
4. If `metadata.recent` is present and `metadata.keepID` is absent from `metadata.briefcase.covered`, show newer history separately. Any `unverifiedTails` or later message also means the card may be stale. Never infer approval from this view.
5. Render [diagnostics](../algorithm.md#diagnostics-v1) as estimates and counts. Use OpenCode's experimental session context usage endpoint for current window utilization. Treat both excerpts and source references as session-private content. Respect access controls when reopening a source. No API here reconstructs dropped rows.

A useful first experiment is a read-only comparison of the accepted summary, current requirements and evidence after a manual compact. Follow with repeated compactions and a mid-flight correction before considering automatic enablement.
