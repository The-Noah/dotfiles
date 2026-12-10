// Runtime half of the eval-patterns extension for the JavaScript eval kernel. The extension prepends
// `await (await import("<this file>")).cell("<config>")` to every JavaScript cell: the first import
// wraps each way a cell starts a process, and `cell` loads that call's rules and approvals.
//
// Wrapped: Bun.spawn and Bun.spawnSync (node:child_process runs on them), Bun.$, and the `sh` bridge
// (`__omp_call_tool__("__shell__")`). Workers are refused because they start with fresh, unwrapped
// globals. Checks see the final argv, so string building and argv lists do not hide a command. This
// raises the cost of routing around bash.patterns; it is not a sandbox against code written to
// defeat it (FFI, the raw IPC channel), which the extension's static checks flag instead.

import { readFileSync, rmSync } from "node:fs";
import { dirname } from "node:path";
// The CommonJS object behind node:worker_threads; its named ESM export cannot be reassigned.
import workerThreads from "node:worker_threads";

import { candidates, decide, executedTexts } from "./command-policy.mjs";

let rules = [];
let approved = [];
let configDir;

function shown(text) {
  const flat = text.replaceAll(/\s+/g, " ").trim();
  return flat.length > 300 ? `${flat.slice(0, 300)}…` : flat;
}

function check(input, cwd) {
  const dir = typeof cwd === "string" && cwd ? cwd : process.cwd();
  const line = Array.isArray(input) ? input.map(String).join(" ") : String(input);
  const items = [{ label: "", text: line, mode: "command" }, ...executedTexts(input, dir)];
  const verdicts = items.map((item) => ({ item, verdict: decide(rules, candidates(item.text), item.mode, approved) }));
  const hit = verdicts.find((entry) => entry.verdict.approval === "deny") ?? verdicts.find((entry) => entry.verdict.approval === "prompt");
  if (!hit) {
    return;
  }
  const where = hit.item.label ? ` (in ${hit.item.label})` : "";
  const rule = hit.verdict.rule;
  const error =
    hit.verdict.approval === "deny"
      ? new Error(
          `[eval-guard] blocked: \`${shown(line)}\`${where} matches the bash.patterns deny rule \`${rule.match}\`.` +
            (rule.reason ? ` ${rule.reason}` : "") +
            " bash refuses it and so does eval. Do not retry it through eval, a script file, or another tool; if the user wants it run, they run it."
        )
      : new Error(
          `[eval-guard] needs approval: \`${shown(line)}\`${where} matches the bash.patterns prompt rule \`${rule.match}\`.` +
            " Eval cannot ask the user. Run this exact command with the bash tool, where the user is asked; do not retry it through eval, a script file, or another tool."
        );
  error.name = "EvalGuardError";
  throw error;
}

function blocked(what) {
  return function refuse() {
    const error = new Error(`[eval-guard] blocked: ${what} start without the guard. Run the work in the cell, or as a script through the bash tool.`);
    error.name = "EvalGuardError";
    throw error;
  };
}

function templateText(args) {
  const [strings, ...values] = args;
  if (!Array.isArray(strings)) {
    return String(strings);
  }
  const value = (item) => (Array.isArray(item) ? item.map(value).join(" ") : item && typeof item === "object" && "raw" in item ? String(item.raw) : String(item));
  const parts = strings.raw ?? strings;
  return parts.reduce((text, part, i) => text + part + (i < values.length ? value(values[i]) : ""), "");
}

const spawn = Bun.spawn;
const spawnSync = Bun.spawnSync;
const shell = Bun.$;

function spawnTarget(args) {
  const [first, options] = args;
  if (Array.isArray(first)) {
    return { argv: first.map(String), cwd: options?.cwd };
  }
  if (first && typeof first === "object") {
    return { argv: (first.cmd ?? []).map(String), cwd: first.cwd };
  }
  return { argv: [String(first)], cwd: options?.cwd };
}

Bun.spawn = function guardedSpawn(...args) {
  const { argv, cwd } = spawnTarget(args);
  check(argv, cwd);
  return spawn.apply(Bun, args);
};
Bun.spawnSync = function guardedSpawnSync(...args) {
  const { argv, cwd } = spawnTarget(args);
  check(argv, cwd);
  return spawnSync.apply(Bun, args);
};
const guardedShell = new Proxy(shell, {
  apply(target, thisArg, args) {
    check(templateText(args));
    return Reflect.apply(target, thisArg, args);
  },
  get(target, key) {
    const value = Reflect.get(target, key, target);
    const own = Object.getOwnPropertyDescriptor(target, key);
    // Pinned members (Shell, escape, ...) must come back unchanged under the Proxy invariants.
    if (typeof value !== "function" || (own && !own.configurable && !own.writable)) {
      return value;
    }
    // `$.cwd()`, `$.nothrow()` and friends return `$` itself; hand back the guarded one.
    return (...args) => {
      const result = Reflect.apply(value, target, args);
      return result === target ? guardedShell : result;
    };
  }
});
Bun.$ = guardedShell;

const NoWorker = blocked("Workers");
globalThis.Worker = NoWorker;
workerThreads.Worker = NoWorker;

let bridge;
function guardBridge() {
  const current = globalThis.__omp_call_tool__;
  if (typeof current !== "function" || current === bridge) {
    return;
  }
  bridge = function guardedCallTool(name, args, ...rest) {
    if (name === "__shell__") {
      check(String(args?.command ?? ""), args?.cwd);
    }
    return current.call(this, name, args, ...rest);
  };
  globalThis.__omp_call_tool__ = bridge;
}

/** Loads one cell's rules and approvals; the config file is single-use and must stay in one directory. */
export function cell(configPath) {
  const dir = dirname(configPath);
  if (configDir !== undefined && dir !== configDir) {
    throw new Error("[eval-guard] blocked: config outside the guard directory");
  }
  let config;
  try {
    config = JSON.parse(readFileSync(configPath, "utf8"));
  } finally {
    rmSync(configPath, { force: true });
  }
  configDir = dir;
  rules = Array.isArray(config.rules) ? config.rules : [];
  approved = Array.isArray(config.approved) ? config.approved : [];
  guardBridge();
}
