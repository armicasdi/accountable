import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

function mentionsEnv(input) {
  if (typeof input === "string") {
    return /(?<![\w.-])\.env(?![\w.-])/i.test(input);
  }
  return (
    input !== null &&
    typeof input === "object" &&
    Object.values(input).some(mentionsEnv)
  );
}

function editTargetsEnv(input) {
  // Patch contents can mention .env without targeting the file.
  const paths = (input?.command ?? "").matchAll(
    /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm,
  );
  for (const [, path] of paths) {
    if (path.trim().split(/[\\/]/).at(-1)?.toLowerCase() === ".env")
      return true;
  }
  return false;
}

function preToolUse(event) {
  const targetsEnv =
    event.tool_name === "apply_patch"
      ? editTargetsEnv(event.tool_input)
      : mentionsEnv(event.tool_input);
  if (!targetsEnv) return {};
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason:
        "Accountable protects the local .env file. Use .env.example to document configuration.",
    },
  };
}

function stop(event) {
  // Codex sets this on the follow-up it creates from a blocking Stop response.
  if (event.stop_hook_active) return {};

  const check = spawnSync("npm run check:quick", {
    cwd: root,
    encoding: "utf8",
    shell: true,
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (check.status === 0) return {};

  const output = [check.stdout, check.stderr, check.error?.message]
    .filter(Boolean)
    .join("\n");
  const path = join(root, "logs", `codex-check-${randomUUID()}.log`);
  let details = "";
  try {
    mkdirSync(join(root, "logs"), { recursive: true });
    writeFileSync(path, output);
    details = ` Open ${path} for the full check output.`;
  } catch (error) {
    details = ` Could not save the check output: ${error.message}`;
  }
  return {
    decision: "block",
    reason: `npm run check:quick failed (exit ${check.status ?? check.signal ?? "unknown"}).${details} Fix the failures and rerun the quick checks before finishing.\n\n${output.slice(0, 2500)}\n\n${output.slice(2500).slice(-1800)}`,
  };
}

const event = JSON.parse(readFileSync(0, "utf8"));
const result =
  event.hook_event_name === "Stop" ? stop(event) : preToolUse(event);
console.log(JSON.stringify(result));
