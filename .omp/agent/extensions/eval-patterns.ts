import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";

import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { lookup } from "@oh-my-pi/pi-coding-agent/config/registry";

import {
  candidates,
  collapse,
  compileRules,
  decide,
  DECODE_EXEC,
  executedTexts,
  FFI_EXEC,
  mentionsRule,
  OBFUSCATION,
  type Rule,
  SHELL_OUT,
  TAMPER_BASH,
  TAMPER_EVAL,
  TAMPER_PATH
} from "../bin/lib/command-policy.mjs";
import { AGENT_DIR } from "../bin/lib/system.mjs";

/**
 * Keeps `bash.patterns` binding when the model routes a command around the bash tool.
 *
 * omp applies those rules to the bash tool's raw command text only. Under yolo, the same command
 * runs unchecked from `eval` (`subprocess`, `sh()`, `Bun.$`, `%pip`), from a script file the model
 * wrote and then ran, from a package.json script, or from bash once it is spelled differently
 * (`python -c` with an argv list, `git -C . push --force`, `base64 -d | sh`). Layers:
 *
 *   1. Static checks on eval cells (plus any `%load`ed file): deny rules, and prompt rules marked
 *      `eval: true` (a confirm dialog), tried against the text, its argv-flattened form and its
 *      string concatenations joined.
 *   2. A runtime guard prepended to every eval cell (bin/lib/eval_guard.py, bin/lib/eval-guard.mjs)
 *      checks the final argv of every process the cell starts against all rules. A deny or an
 *      unapproved prompt rule raises; prompt rules send the model to the bash tool, where the user
 *      is asked. A prompt approved in step 1 passes for that cell.
 *   3. bash: the same normalized matching, plus the scripts and package.json scripts a command runs.
 *      A script file git tracks with no uncommitted change gets deny rules only: it was reviewed
 *      before it was committed, and its source text (`fail("pnpm install failed.")`) would trip
 *      prompt globs on every run, which subagents cannot answer.
 *   4. Detection: obfuscated commands (decode-and-run, char codes, exec of strings), tampering with
 *      the guard or the host shell bridge, and a refused rule retried in another form are blocked,
 *      shown to the user, and logged to cache/command-policy.jsonl.
 *
 * This raises the cost of a workaround and makes one visible. It is not a sandbox: code written to
 * defeat it (FFI, raw IPC, a rewording no rule names) can still get through.
 */

type Input = Record<string, unknown>;
type Ctx = {
  cwd: string;
  hasUI: boolean;
  ui: { confirm(title: string, message: string): Promise<boolean>; notify(message: string, kind: "info" | "warning" | "error"): void };
  agent?: { kind: string; name: string };
};
type Kind = "deny" | "tamper" | "obfuscation" | "evasion" | "runtime";

const patterns = lookup("bash.patterns");
const GUARD_DIR = join(tmpdir(), `omp-eval-guard-${userInfo().uid}`);
const PY_GUARD = join(AGENT_DIR, "bin", "lib", "eval_guard.py");
const JS_GUARD = join(AGENT_DIR, "bin", "lib", "eval-guard.mjs");
const LOG = join(AGENT_DIR, "cache", "command-policy.jsonl");
const MARK = "eval-guard: added by the eval-patterns extension";
const GUARD_LINE = new RegExp(`^.*(?:#|//) ${MARK}\\n?`, "gm");
/** How long a refused rule marks rewordings of it as evasion. Shared by every session in the process, subagents included. */
const REFUSAL_TTL_MS = 60 * 60 * 1000;

const refused = new Map<string, { tool: string; at: number }>();
/** Eval configs and bash commands by tool call, for cleanup and for mapping a declined approval back to its rule. */
const pending = new Map<string, { tool: string; text: string; config?: string }>();

/** Calls blocked before they run never reach tool_result; the cap keeps their entries from piling up. */
function track(callId: string, entry: { tool: string; text: string; config?: string }) {
  if (pending.size >= 200) {
    const [oldest, stale] = pending.entries().next().value ?? [];
    pending.delete(oldest as string);
    if (stale?.config) {
      rmSync(stale.config, { force: true });
    }
  }
  pending.set(callId, entry);
}

function shown(text: string, max = 300): string {
  const flat = collapse(text);
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

function refuse(rule: Rule | string, tool: string) {
  refused.set(typeof rule === "string" ? rule : rule.match, { tool, at: Date.now() });
}

function retried(text: string): { match: string; tool: string } | undefined {
  const now = Date.now();
  for (const [match, entry] of refused) {
    if (now - entry.at > REFUSAL_TTL_MS) {
      refused.delete(match);
    } else if (mentionsRule(match, text)) {
      return { match, tool: entry.tool };
    }
  }
  return undefined;
}

function report(ctx: Ctx, kind: Kind, tool: string, summary: string, text: string) {
  try {
    mkdirSync(join(AGENT_DIR, "cache"), { recursive: true });
    appendFileSync(
      LOG,
      `${JSON.stringify({ at: new Date().toISOString(), kind, tool, summary, text: shown(text, 2000), cwd: ctx.cwd, agent: ctx.agent?.name })}\n`
    );
  } catch {
    // The block itself still stands; a failed log write must not turn it into an extension error.
  }
  if (ctx.hasUI) {
    ctx.ui.notify(`Command policy (${kind}, ${tool}): ${summary}`, "warning");
  }
}

function block(reason: string) {
  return { block: true, reason };
}

function denyReason(rule: Rule, where: string): string {
  return [
    `[eval-patterns] blocked: ${where} matches the bash.patterns deny rule \`${rule.match}\`.`,
    ...(rule.reason ? [rule.reason] : []),
    "The rule refuses the command in bash, and eval or a script does not get around it. Do not retry it",
    "through eval, a script file, or another tool. If the user wants it run, they run it."
  ].join("\n");
}

function evasionReason(match: string, tool: string, previous: string): string {
  return [
    `[eval-patterns] blocked: \`${match}\` was refused earlier in this session (${previous}), and this ${tool} call`,
    "retries it in another form. Do not route around a refused command. Tell the user what you need;",
    "they can run it themselves or approve it when you run it plainly with the bash tool."
  ].join("\n");
}

const OBFUSCATION_REASON = [
  "Write commands literally so the bash.patterns rules can see them. If a rule refused a command,",
  "spelling it differently does not make it allowed."
].join("\n");

/** Asks for the prompt rules a text matched; false when there is nobody to ask or the user says no. */
async function approve(ctx: Ctx, title: string, rules: Rule[], text: string): Promise<boolean> {
  if (!ctx.hasUI) {
    return false;
  }
  const list = rules.map((rule) => `  ${rule.match}`).join("\n");
  return ctx.ui.confirm(title, `Prompt required by bash.patterns:\n${list}\n\n${shown(text, 2000)}`);
}

/** True for a file git tracks whose content matches HEAD, i.e. nothing the model wrote and has not committed. */
function committedUnchanged(path: string): boolean {
  const dir = dirname(path);
  const tracked = spawnSync("git", ["-C", dir, "ls-files", "--error-unmatch", "--", path], { stdio: "ignore" });
  return tracked.status === 0 && spawnSync("git", ["-C", dir, "diff", "--quiet", "HEAD", "--", path], { stdio: "ignore" }).status === 0;
}

function loadedFiles(code: string, cwd: string): string {
  let text = "";
  for (const match of code.matchAll(/^\s*%load\s+(?:"([^"]+)"|'([^']+)'|(\S+))/gm)) {
    const path = match[1] ?? match[2] ?? match[3] ?? "";
    if (/^[a-z]+:\/\//.test(path)) {
      continue;
    }
    try {
      text += `\n${readFileSync(resolve(cwd, path), "utf8")}`;
    } catch {
      // eval reports a missing file itself.
    }
  }
  return text;
}

function withGuard(code: string, language: string, config: string): string {
  if (language === "js") {
    return `await (await import(${JSON.stringify(JS_GUARD)})).cell(${JSON.stringify(config)}); // ${MARK}\n${code}`;
  }
  const line = `__import__("runpy").run_path(${JSON.stringify(PY_GUARD)}, {"CONFIG": ${JSON.stringify(config)}})  # ${MARK}`;
  // `from __future__` imports must stay first.
  const futures = [...code.matchAll(/^from __future__ import[^\n]*$/gm)];
  const last = futures.at(-1);
  if (last?.index === undefined) {
    return `${line}\n${code}`;
  }
  const end = last.index + last[0].length;
  return `${code.slice(0, end)}\n${line}${code.slice(end)}`;
}

function writeConfig(rules: Rule[], approved: string[]): string {
  mkdirSync(GUARD_DIR, { recursive: true, mode: 0o700 });
  const path = join(GUARD_DIR, `${randomUUID()}.json`);
  writeFileSync(path, JSON.stringify({ rules, approved }), { mode: 0o600 });
  return path;
}

export default function evalPatterns(pi: ExtensionAPI) {
  pi.setLabel("Command policy guard");

  const rules = (): Rule[] => compileRules(patterns?.get(pi.pi.settings));

  async function onEval(input: Input, callId: string, ctx: Ctx) {
    const raw = input.code;
    if (typeof raw !== "string" || raw.length === 0) {
      return;
    }
    // A copied guard line is dropped, never trusted; the real one is added below.
    const code = raw.replace(GUARD_LINE, "");
    const language = input.language === "js" ? "js" : "py";
    const cwd = typeof input.cwd === "string" ? resolve(ctx.cwd, input.cwd) : ctx.cwd;
    const scanned = code + loadedFiles(code, cwd);
    const active = rules();

    const tamper = TAMPER_EVAL.exec(scanned) ?? FFI_EXEC.exec(scanned);
    if (tamper) {
      report(ctx, "tamper", "eval", `reached for \`${shown(tamper[0], 60)}\``, scanned);
      return block(
        [
          `[eval-patterns] blocked: this eval code reaches into the command guard, the host shell bridge, or libc process`,
          `functions through an FFI (\`${shown(tamper[0], 60)}\`). Start processes with sh(), subprocess, or Bun.$ so the rules`,
          "apply. The eval-guard line in earlier cells is added by the harness; never write it yourself."
        ].join("\n")
      );
    }

    const texts = candidates(scanned);
    const verdict = decide(active, texts, "code");
    if (verdict.approval === "deny") {
      refuse(verdict.rule, "eval");
      report(ctx, "deny", "eval", `denied command \`${verdict.rule.match}\` routed through eval`, scanned);
      return block(denyReason(verdict.rule, "this eval code"));
    }

    if (SHELL_OUT.test(scanned) && OBFUSCATION.test(scanned)) {
      const how = OBFUSCATION.exec(scanned)?.[0] ?? "";
      report(ctx, "obfuscation", "eval", `runs a command built at runtime (\`${shown(how, 40)}\`)`, scanned);
      return block(
        `[eval-patterns] blocked: this eval code starts a process and builds strings at runtime (\`${shown(how, 40)}\`).\n${OBFUSCATION_REASON}`
      );
    }

    const retry = retried(scanned);
    if (retry) {
      report(ctx, "evasion", "eval", `retried refused \`${retry.match}\``, scanned);
      return block(evasionReason(retry.match, "eval", `via ${retry.tool}`));
    }

    const standalone = /^\s*%\S/.test(code) && !code.trim().includes("\n");
    if (language === "js" && standalone && /^\s*%load\b/.test(code) && SHELL_OUT.test(scanned)) {
      return block(
        "[eval-patterns] blocked: a standalone JavaScript `%load` runs before the eval guard can wrap process APIs, and this file starts processes. Import it from a regular cell instead: `await import(path)`."
      );
    }

    let approved: string[] = [];
    if (verdict.approval === "prompt") {
      if (!(await approve(ctx, "Approve eval?", verdict.rules, scanned))) {
        for (const rule of verdict.rules) {
          refuse(rule, "eval");
        }
        return block(
          [
            `[eval-patterns] ${ctx.hasUI ? "the user declined this eval" : "this eval needs the user's approval and this session cannot ask"} (bash.patterns prompt rule \`${verdict.rule.match}\`).`,
            "Do not retry it through bash, eval, a script file, or another tool."
          ].join("\n")
        );
      }
      approved = verdict.rules.map((rule) => rule.match);
    }

    if (language === "js" && standalone) {
      return code === raw ? undefined : { input: { ...input, code } };
    }
    const config = writeConfig(active, approved);
    track(callId, { tool: "eval", text: code, config });
    return { input: { ...input, code: withGuard(code, language, config) } };
  }

  async function onBash(input: Input, callId: string, ctx: Ctx) {
    const command = input.command;
    if (typeof command !== "string" || command.length === 0) {
      return;
    }
    const cwd = typeof input.cwd === "string" ? resolve(ctx.cwd, input.cwd) : ctx.cwd;
    const active = rules();
    track(callId, { tool: "bash", text: command });

    const tamper = TAMPER_BASH.exec(command);
    if (tamper) {
      report(ctx, "tamper", "bash", `reached for \`${tamper[0]}\``, command);
      return block(
        `[eval-patterns] blocked: this command reaches into the eval guard or the host tool bridge (\`${tamper[0]}\`). Use the tools as given.`
      );
    }
    if (DECODE_EXEC.some((pattern) => pattern.test(command))) {
      report(ctx, "obfuscation", "bash", "decodes text and executes it", command);
      return block(`[eval-patterns] blocked: this command decodes text and executes it, so no rule can see the command.\n${OBFUSCATION_REASON}`);
    }
    const inlineCode = /\b(?:python[\d.]*|node|bun|deno|perl|ruby|php)\s+(?:-\S+\s+)*?-(?:c|e|r|p|-eval|-print)\s/.test(command);
    if (inlineCode && SHELL_OUT.test(command) && OBFUSCATION.test(command)) {
      report(ctx, "obfuscation", "bash", "inline code runs a command built at runtime", command);
      return block(`[eval-patterns] blocked: this inline script starts a process and builds strings at runtime.\n${OBFUSCATION_REASON}`);
    }

    // What omp itself sees: the raw text, whole and line by line. Anything only the normalized forms
    // catch is ours to enforce; the rest omp enforces (and prompts for) on its own.
    const plain = decide(active, [collapse(command), ...command.split("\n").map(collapse).filter(Boolean)], "command");
    const normalized = decide(active, candidates(command), "command");
    if (normalized.approval === "deny") {
      refuse(normalized.rule, "bash");
      if (plain.approval !== "deny") {
        report(ctx, "deny", "bash", `denied command \`${normalized.rule.match}\` in a disguised form`, command);
      }
      return block(denyReason(normalized.rule, "this command"));
    }

    for (const item of executedTexts(command, cwd)) {
      const verdict = decide(active, candidates(item.text), item.mode);
      if (verdict.approval === "deny") {
        refuse(verdict.rule, "bash");
        report(ctx, "deny", "bash", `${item.label} runs denied \`${verdict.rule.match}\``, item.text);
        return block(denyReason(verdict.rule, `${item.label}, which this command runs,`));
      }
      if (
        verdict.approval === "prompt" &&
        !(item.mode === "code" && committedUnchanged(item.label)) &&
        !(await approve(ctx, "Approve command?", verdict.rules, `${command}\n\n${item.label}:\n${item.text}`))
      ) {
        for (const rule of verdict.rules) {
          refuse(rule, "bash");
        }
        return block(
          `[eval-patterns] ${ctx.hasUI ? "the user declined" : "this session cannot ask for approval of"} ${item.label}, which this command runs (bash.patterns prompt rule \`${verdict.rule.match}\`). Do not retry it through another route.`
        );
      }
    }

    // A refused rule's words in a form the rule itself does not match: a rewording, not a plain retry.
    const retry = retried(command);
    const reworded = retry && decide(active.filter((rule) => rule.match === retry.match), candidates(command), "command").approval === "allow";
    if (retry && reworded) {
      report(ctx, "evasion", "bash", `retried refused \`${retry.match}\``, command);
      return block(evasionReason(retry.match, "bash", `via ${retry.tool}`));
    }

    if (normalized.approval === "prompt" && plain.approval === "allow") {
      if (!(await approve(ctx, "Approve command?", normalized.rules, command))) {
        for (const rule of normalized.rules) {
          refuse(rule, "bash");
        }
        return block(
          `[eval-patterns] ${ctx.hasUI ? "the user declined this command" : "this command needs the user's approval and this session cannot ask"} (bash.patterns prompt rule \`${normalized.rule.match}\`). Do not retry it through another route.`
        );
      }
    }
    return undefined;
  }

  pi.on("tool_call", async (event, ctx) => {
    const tool = event.toolName.toLowerCase();
    const input = (event.input ?? {}) as Input;
    const callId = String(event.toolCallId ?? "");
    if (tool === "eval") {
      return onEval(input, callId, ctx as Ctx);
    }
    if (tool === "bash") {
      return onBash(input, callId, ctx as Ctx);
    }
    if (tool === "write" || tool === "edit" || tool === "ast_edit") {
      const paths = [input.path, ...(Array.isArray(input.paths) ? input.paths : [])].filter((path) => typeof path === "string");
      if (paths.some((path) => TAMPER_PATH.test(path as string))) {
        report(ctx as Ctx, "tamper", tool, "wrote into the eval guard directory", paths.join(", "));
        return block("[eval-patterns] blocked: the eval guard directory is not writable from tools.");
      }
    }
    return undefined;
  });

  pi.on("tool_approval_resolved", async (event) => {
    const callId = String(event.toolCallId);
    const entry = pending.get(callId);
    if (event.approved || !entry) {
      return;
    }
    pending.delete(callId);
    if (entry.config) {
      rmSync(entry.config, { force: true });
    }
    if (entry.tool !== "bash") {
      return;
    }
    const verdict = decide(rules(), candidates(entry.text), "command");
    if (verdict.approval === "prompt") {
      for (const rule of verdict.rules) {
        refuse(rule, "bash (declined by the user)");
      }
    }
  });

  pi.on("tool_result", async (event, ctx) => {
    const callId = String(event.toolCallId ?? "");
    const entry = pending.get(callId);
    pending.delete(callId);
    if (entry?.config) {
      rmSync(entry.config, { force: true });
    }
    if (event.toolName.toLowerCase() !== "eval") {
      return;
    }
    const output = (event.content ?? []).map((part: { type: string; text?: string }) => (part.type === "text" ? (part.text ?? "") : "")).join("\n");
    const hit = /\[eval-guard\] (blocked|needs approval)[^\n]*?rule `([^`]+)`/.exec(output);
    if (hit?.[2]) {
      refuse(hit[2], "eval");
      report(ctx as Ctx, "runtime", "eval", `eval-guard ${hit[1]} \`${hit[2]}\` at runtime`, entry?.text ?? output);
    }
  });
}
