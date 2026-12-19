---
name: verify
description: Verify a Supaschema change through the CLI, agent hooks, or FastMCP service with local fixtures and observable failure cases.
user-invocable: true
---

# Verify Supaschema

Use the requested behavior and full diff to identify what should change and what must stay unchanged. Include untracked files. If the task is a reproduction, use the reported inputs even on a clean branch.

## Project checks

Install the locked dependencies with `npm ci` in a fresh checkout. Run the focused tests for the change, then `npm run typecheck` and `npm test`. A tests-only change still needs its test run. For cross-cutting agent changes run `npm run guard:agent` and `npm run guard` after authorized generation. Both guards run the writer. Preserve unrelated edits and use a disposable checkout for mutation probes.

## Runtime evidence

- [CLI and migration replay](examples/cli.md) covers the package boundary, caller-visible diagnostics and a failing input.
- For agent changes, run `npm test -- tests/agent-hooks`. Exercise the registered commands with valid and malformed input on disposable files. Confirm a rejected edit has no effect. Recheck a broken second edit and verify that only fresh passing results for the repaired files clear the block.
- [FastMCP service](examples/server.md) covers the local server and read-only tools.
- When a change has no runtime effect, explain why and report the applicable static or test evidence separately.

Use only local synthetic data. Do not deploy, publish, write to a hosted database or run a mutating workflow to establish a verification claim.

Report the exact commands, exits, expected and observed result, a negative probe and any unverified boundary. Redact secrets. A passing runtime probe establishes only the path it exercised.
