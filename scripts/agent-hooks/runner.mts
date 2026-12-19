import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateBashPolicy } from "../../.claude/hooks/guards/bash-policy-checks.mts";
import { stringAt } from "../lib/json.mts";
import { isJsTsCodeFile } from "../lib/source-comments.mts";
import { recordToolEvidence } from "./command-evidence.mts";
import { commentFreeSource, patchCodeTargets } from "./comment-free-source.mts";
import { type HookEntrypointOptions, runHookEntrypoint } from "./hook-entrypoint.mts";
import {
  type HookCheckResult,
  mergeResult,
  runChecks,
  type ShapedHookResult,
  shapeHookResult,
  shapeSessionStateFailure,
} from "./hook-output.mts";
import type { HookPayload, HookRuntime } from "./hook-runtime.mts";
import { verificationClaimConflict } from "./response-claims.mts";
import { finalMessage } from "./response-evidence.mts";
import { parseShellCommand } from "./shell-command.mts";
import { beginTurnState, type SessionState, selectTurnState, withSessionState } from "./state.mts";

interface RunnerContext {
  hookPath: string;
  mcpWrite: boolean;
  root: string;
  runtime: HookRuntime;
  state: SessionState;
}

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function runAgentHookEvent(eventName: string, options: HookEntrypointOptions = {}): void {
  runHookEntrypoint(eventName, handleAgentHookEvent, { root, ...options });
}

export function handleAgentHookEvent(
  eventName: string,
  payload: HookPayload,
  options: HookEntrypointOptions = {}
): ShapedHookResult {
  const runtime = options.runtime ?? "claude";
  const hookPath = options.hookPath ?? "scripts/agent-hooks/runner.mts";
  const hookRoot = options.root ?? root;
  try {
    const shaped = withSessionState(payload, (state, metadata) => {
      let result: HookCheckResult = {};
      const name = stringAt(payload, "tool_name") ?? "";
      const operation = name.split("__").at(-1)?.toLowerCase().split("_");
      const mcpWrite =
        name.startsWith("mcp__") &&
        operation?.some((word) =>
          [
            "write",
            "edit",
            "patch",
            "publish",
            "refactor",
            "replace",
            "move",
            "delete",
            "create",
            "append",
          ].includes(word)
        ) === true;
      const context: RunnerContext = { hookPath, mcpWrite, root: hookRoot, runtime, state };

      if (eventName === "UserPromptSubmit") {
        beginTurnState(payload, state);
      } else if (eventName === "PreToolUse") {
        selectTurnState(payload, state);
        result = runChecks(eventName, payload, [bashSafety, commentFreeSource], context);
      } else if (eventName === "PostToolUse" || eventName === "PostToolUseFailure") {
        selectTurnState(payload, state);
        result = runChecks(eventName, payload, [toolEvidence], context);
      } else if (eventName === "Stop" || eventName === "SubagentStop") {
        selectTurnState(payload, state);
        result = runChecks(eventName, payload, [verificationConflict], context);
      }

      if (metadata.warning) {
        mergeResult(result, { systemMessage: metadata.warning });
      }
      return {
        state: context.state,
        value: shapeHookResult(eventName, result, runtime),
      };
    });
    if (shaped === undefined) {
      throw new Error(`${eventName} produced no hook result`);
    }
    return shaped;
  } catch (error) {
    return shapeSessionStateFailure(eventName, error, { hookPath, runtime });
  }
}

function bashSafety(payload: HookPayload, context: RunnerContext): HookCheckResult {
  if (
    context.mcpWrite &&
    !["path", "file", "file_path"].some((key) => stringAt(payload, "tool_input", key)?.trim())
  ) {
    return {
      deny: "Cannot attribute an opaque MCP mutation. Use a tool with an explicit file path.",
    };
  }
  if (payload?.tool_name !== "Bash") {
    return {};
  }
  const result = evaluateBashPolicy(payload, process.env, { root: context.root });
  return result.action === "block" ? { deny: result.message } : {};
}

function toolEvidence(payload: HookPayload, context: RunnerContext): HookCheckResult {
  const tool = stringAt(payload, "tool_name") ?? "";
  const input = payload.tool_input;
  const cwd = typeof payload.cwd === "string" ? payload.cwd : context.root;
  const targets = new Set<string>();
  const command = stringAt(input, "command");
  if (command && tool === "apply_patch") {
    for (const edit of patchCodeTargets(command, cwd)) {
      targets.add(edit.rel);
      targets.add(edit.moveDest ?? edit.rel);
    }
  } else if (command && tool === "Bash") {
    parseShellCommand(command, targets);
  } else if (context.mcpWrite || ["Write", "Edit", "MultiEdit"].includes(tool)) {
    const file = stringAt(input, "file_path") ?? stringAt(input, "path") ?? stringAt(input, "file");
    if (file) {
      targets.add(file);
    }
  }
  for (const file of targets) {
    const absolute = path.resolve(cwd, file);
    const rel = path.relative(context.root, absolute).split(path.sep).join("/");
    if (isJsTsCodeFile(rel) && !context.state.edits.includes(absolute)) {
      context.state.edits.push(absolute);
    }
  }
  return recordToolEvidence(payload, context.state, {
    root: context.root,
    runtime: context.runtime,
  });
}

function verificationConflict(payload: HookPayload, context: RunnerContext): HookCheckResult {
  const conflict = verificationClaimConflict(finalMessage(payload), context.state);
  return conflict ? { block: conflict.message } : {};
}
