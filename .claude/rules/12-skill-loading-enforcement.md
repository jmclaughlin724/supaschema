---
description: Narrow parser-backed hook enforcement boundaries.
enforcement:
  type: enforced
paths:
  - ".claude/agents/**"
  - ".claude/hooks/**"
  - ".claude/settings*.json"
  - ".claude/skills/**"
  - ".agents/skills/**"
  - ".codex/agents/**"
  - ".codex/hooks*"
  - "scripts/agent-hooks/**"
  - "scripts/guards/agent-surface/**"
  - "tests/agent-hooks/**"
---

# Rule 12 - Hook enforcement boundaries

## Contract

Repository hooks are guardrails. They do not prove user authorization, confine filesystem access, establish complete command comprehension, or replace the platform permission model.

Reject unsafe shell commands, generated-artifact edits, invalid hook input and unsupported success claims. A prevention check that cannot establish safety denies the action.

`PreToolUse` fires on the `Skill` tool itself and carries the invoked name in `tool_input.skill`, so a hook can observe a skill load by recording it from its own stdin. Claude Code still has no native file-trigger mechanism (verified against https://code.claude.com/docs/en/hooks). Repository hooks here nonetheless do not gate tool use on skill presence, and do not consume skill `metadata.file-triggers` or `metadata.keywords`. That is a choice, not a platform limit. Skills deliver context on demand through normal platform matching; durable agent-surface policy lives in rules and in native `PreToolUse` hooks. The prior custom skill-loading gate (pending/loaded session state, observable-load detection, force-load denials) was removed because it reconstructed session state instead of reading the invoked name from the hook payload, which made its `Skill` recognition unreliable.

## Event behavior

- Both runtimes use their registered entrypoints. Codex hooks are enabled in `.codex/config.toml`. The selected entrypoint determines the host even in a nested shell.
- Session start keeps prior evidence on resume and compaction. Session end clears only disposable state.
- `UserPromptSubmit` only begins the turn; it does not match skills or persist prompt text.
- Context `PreToolUse` checks shell safety, edit payloads and attributable MCP mutations. Use explicit file paths for writes.
- Context `PostToolUse` records verification outcomes and source writes from Claude edit tools, Codex patches, MCP file operations and parsed shell targets. Claude also reports Bash failures through `PostToolUseFailure`.
- Only a structured or host-confirmed command outcome supplies evidence. An unrelated file, an ambiguous shell result or an earlier source digest cannot establish success.
- `Stop` and `SubagentStop` require successful evidence for each claimed domain and current test and typecheck evidence for session-owned JavaScript or TypeScript changes. A continuation repeats this check. Recheck the repaired files until the digest matches.

## Parser-backed Bash boundary

`scripts/agent-hooks/shell-command.mts` parses shell source with `unbash`; option structure is interpreted with Node's `parseArgs`. PostgreSQL literals are classified by the repository's libpg-query parser in `scripts/agent-hooks/postgres-ddl.mts`. Do not replace these owners with regular-expression scanning or command-text allowlists.

The Bash hook blocks only:

- literal secret values in argv or direct `cat` display of known secret-bearing files, excluding example, sample, default, and template files;
- recursive forced deletion whose parsed target is dynamic or resolves to `/`, the user home, the repository root, or an ancestor of the repository; and
- literal raw-DDL arguments passed directly to a known PostgreSQL command interface.

Unparseable shell input is denied. Literal SQL policy does not cover files or stdin. Native permissions still apply to every admitted operation.

## Comment-free source boundary

`scripts/agent-hooks/comment-free-source.mts` denies a `Write`/`Edit`/`MultiEdit`/`apply_patch` that adds a `//` or block comment to a tracked JS/TS source file. Comment detection and the code-file classifier are owned by `scripts/lib/source-comments.mts`, which parses proposed content with the TypeScript compiler API (`scripts/guards/lib/typescript-ast.mts`); this is the same detector the push-time guard uses, so the two boundaries cannot drift. Parsing is structural, which is why `//` inside a string literal is not flagged where a regex would false-positive.

- Edits compare comment multiplicity against current content. Patch operations use the same source parser. The push gate owns Python and shell comments.

## State

- The session keeps private evidence under `.tmp/agent-hooks` unless `STATE_DIR` specifies the isolated directory. Each process takes the session lock. Keep unresolved failures across prompts, compaction and resume. A SHA-256 digest binds results to session-owned paths and bytes. Never use the entire dirty checkout as the session's change list.

## Verification

```bash
npm run guard:agent
npm test -- tests/agent-hooks/agent-hook-core.test.ts tests/agent-hooks/agent-hooks.test.ts
```

## Failure behavior

Fix the canonical owner for the misbehaving check, then rerun the narrow hook test or `npm run guard:agent`. Do not weaken, skip, or hand-approve around a gate to close it out.

- Wrong Bash allow or deny: fix the parser-backed classification in `scripts/agent-hooks/shell-command.mts` or the PostgreSQL literal classifier in `scripts/agent-hooks/postgres-ddl.mts`. Do not add a text allowlist or regex carve-out.
- Wrong verification-domain evidence or a false completion conflict: fix `scripts/agent-hooks/command-evidence.mts` or `scripts/agent-hooks/response-claims.mts`.
- Wrong comment-free allow or deny: fix the classification in `scripts/agent-hooks/comment-free-source.mts` or the shared detector in `scripts/lib/source-comments.mts`. Do not add a text allowlist or regex carve-out.
- Malformed input, a failed state read or a policy exception requires a visible blocking decision for prevention and completion. Preserve corrupt evidence for diagnosis.

## Done means

- Bash safety rejects parser failures and prohibited commands.
- Comment-free denials come only from net-added comments in tracked JS/TS source; `//` inside string literals, Python, and shell are not denied at write time.
- Verification conflicts use only parser-attributed domains and outcomes.
- Generated registrations match the event contract. Prove both runtimes through their real command handlers.
- No hook denies a tool based on skill-loading state, and no skill `file-triggers`/`keywords` metadata is consumed by hooks.
