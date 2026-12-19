import fs from "node:fs";
import {
  type ShapedHookResult,
  shapeHookResult,
  unexpectedFailureResult,
  writeHookResult,
} from "./hook-output.mts";
import { type HookPayload, type HookRuntime, hookRuntime } from "./hook-runtime.mts";

export interface HookEntrypointOptions {
  hookPath?: string;
  root?: string;
  runtime?: HookRuntime;
  validatePayload?: (payload: HookPayload, runtime: HookRuntime, eventName: string) => void;
}

export type HookHandler = (
  eventName: string,
  payload: HookPayload,
  options: HookEntrypointOptions
) => ShapedHookResult;

export function runHookEntrypoint(
  eventName: string,
  handler: HookHandler,
  options: HookEntrypointOptions = {}
): never {
  const runtime = options.runtime ?? hookRuntime();
  const hookPath = options.hookPath ?? process.argv[1] ?? "unknown";
  let shaped: ShapedHookResult;
  try {
    const payload = readStdinJson();
    if (
      payload.hook_event_name !== eventName ||
      typeof payload.session_id !== "string" ||
      !payload.session_id.trim()
    ) {
      throw new Error("Expected the registered event and a nonempty session_id");
    }
    if (
      (eventName === "PreToolUse" ||
        eventName === "PostToolUse" ||
        eventName === "PostToolUseFailure") &&
      (typeof payload.tool_name !== "string" ||
        !payload.tool_name.trim() ||
        !isHookPayload(payload.tool_input))
    ) {
      throw new Error("Expected a tool name and structured input");
    }
    options.validatePayload?.(payload, runtime, eventName);
    shaped = handler(eventName, payload, {
      ...options,
      hookPath,
      runtime,
    });
  } catch (error) {
    shaped = shapeHookResult(
      eventName,
      unexpectedFailureResult(eventName, error, "hookInput", {
        hookPath,
        remediation: `Send one valid JSON object on stdin matching the ${eventName} hook schema.`,
        runtime,
      }),
      runtime
    );
  }
  writeHookResult(shaped);
  process.exit(shaped.exitCode);
}

function readStdinJson(): HookPayload {
  const raw = fs.readFileSync(0, "utf8");
  if (raw.trim().length === 0) {
    throw new Error("hook stdin was empty");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch (error) {
    throw new Error("hook stdin is not valid JSON", { cause: error });
  }
  if (!isHookPayload(payload)) {
    throw new Error("hook stdin must contain one JSON object");
  }
  return payload;
}

function isHookPayload(value: unknown): value is HookPayload {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
