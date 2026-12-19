# scripts/agent-hooks/ — shared hook runtime

Shared Claude and Codex hook runtime, imported by both `.claude/hooks/**` and `.codex/hooks/**`. Bare imports must be declared repository dependencies; the isolated session-lifecycle closure remains limited to its explicit `node:` builtin set and relative runtime files (enforced by `check-hook-import-graph.mts`).

## Contents

- `hook-entrypoint.mts` — shared stdin, runtime, output, and input-error handling
- `hook-runtime.mts` — shared runtime identity and entrypoint selection
- `session-lifecycle.mts` — resume-safe verification state and session cleanup
- `runner.mts` — non-lifecycle event dispatcher (parser-backed Bash safety, comment-free source, and verification conflicts)
- `command-evidence.mts` — shell-AST outcome attribution and digest-bound verification evidence
- `comment-free-source.mts` — write-time JS/TS comment classifier wired into the PreToolUse runner; shares `scripts/lib/source-comments.mts` with the push guard
- `response-evidence.mts` — structured tool-outcome parsing only
- `response-claims.mts` — parser-driven success claims checked against current successful results
- `state.mts` — private session evidence, write attribution and file digests
- `hook-output.mts` — event output shaping and failure diagnostics

## Dependency topology

- `.claude/settings.json` registers canonical `.claude/hooks/context-*.mts` entrypoints. Session lifecycle entrypoints delegate only to `session-lifecycle.mts`; all other context entrypoints delegate to `runner.mts`.
- `runner.mts` owns source-repo dispatch and composes the shared runtime modules above plus `.claude/hooks/guards/bash-policy-checks.mts` and `comment-free-source.mts`, which imports the shared comment detector and code-file classifier from `scripts/lib/source-comments.mts` (the same owner the push-time `check-change-discipline.mts` guard uses).
- `scripts/skills/sync-llm.mts` byte-mirrors canonical hook sources into `.codex/hooks/**`, renders `.codex/hooks.json`, and generates the package-manager-specific consumer configs under `agent-bundle/**`.
- `.claude/hooks/supaschema-source-hook.mts` bootstraps `dist/cli.js`, whose canonical source hook workflow is `src/hooks/**`.
- No hook runs `npm run sync:llm`. Agent-surface synchronization is an explicit command owned by `npm run guard:agent` and the `scripts/guards/check-all.mts` drift gate.
- Consumer hook templates invoke only the compiled Supaschema generated-artifact and schema-write hooks on actual edit tools; the source-repository Bash policy remains private to `runner.mts`.
- `check-hook-import-graph.mts` parses static import, re-export, and literal dynamic-import edges with the TypeScript AST and resolves every relative target. The two command/runtime edges above are intentionally non-import edges and are enforced by the hook registration, sync, package, and focused runtime tests.

## Owners

- Deterministic hook enforcement boundaries: `.claude/rules/12-skill-loading-enforcement.md`
- Generated agent-surface sync ownership: `.claude/rules/22-agent-surface-sync-ownership.md`
- Verify: `npm run guard:agent`, focused tests in `tests/agent-hooks/agent-hook-core.test.ts` and `tests/agent-hooks/agent-hooks.test.ts`
