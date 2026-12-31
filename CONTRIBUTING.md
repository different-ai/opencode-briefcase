# Contributing

A useful contribution starts with a concrete failure. A two-line correction that drops a prior restriction or a spreadsheet row that disappears at a specific budget is enough. Include only synthetic or redistributable material. Use [private reporting](SECURITY.md) for security issues.

## Local development

Use Node 22.12+ or 24+ and npm. The package is ESM. There are no production dependencies. The OpenCode SDK is used for types.

```sh
npm ci --ignore-scripts
npm test
npm run format:check
npm run benchmark
node examples/report.mjs
npm run test:pack
```

After building, `npm run test:pack` checks the exact file list, installs a tarball offline in an empty consumer project, runs a strict TypeScript example against the core and loads the server entry point without an SDK runtime. Use `npm pack` to keep a copy. If you remove a source file, check for obsolete compiled files under `dist/`. The compiler leaves them behind. A clean checkout avoids this problem.

After changing the adapter, run `npm run test:runtime -- /absolute/path/to/opencode` after building. The test creates temporary directories, serves a local synthetic provider and installs a packed copy offline. Never point the test at a real user's session. CI verifies the three pinned Linux binaries against release checksums.

## Add a scenario

Start with an entry in [scenarios.json](benchmarks/scenarios.json). Define the turns first, then annotate the expected active indices, holds, old/current pairs, artifacts for review, exact values with source indices, documents and unanswered questions. Add an expected choice, next verb and a genuinely unknown detail. Keep the answer key separate from inputs. Use `npm run benchmark -- --scenario your-id --cycles 5 --show` to inspect failures. Update fixture-count expectations and publish results with raw denominators when changing the dataset.

## Review expectations

Keep the change focused and include a regression test. Explain the behavior before and after, conditions under which the algorithm falls back, any additional retained data and the checks you ran. Preserve difficult examples and distinguish text presence from real task completion. Keep new model-backed experiments explicitly opt-in.
