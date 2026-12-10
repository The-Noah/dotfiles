// bash.patterns matching shared by the eval-patterns extension (omp host) and the eval-guard runtime
// (JavaScript eval kernel). eval_guard.py ports collapse/candidates/decide/executedTexts for the
// Python kernel: change the three together.

import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";

const MAX_SCRIPT_BYTES = 512 * 1024;
const SCRIPT_EXT = new Set([
  ".sh", ".bash", ".zsh", ".fish", ".py", ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts",
  ".rb", ".pl", ".php", ".lua", ".ps1", ".r"
]);
const INTERPRETER =
  /^(?:(?:ba|z|da|k|fi|c|tc)?sh|python[\d.]*|pypy[\d.]*|node(?:js)?|bun|deno|tsx|ts-node|perl|ruby|php|lua|Rscript|pwsh|osascript|source|\.)$/;
const SHELL = /^(?:ba|z|da|k|fi)?sh$/;
/** Words that run the rest of the line as a command (`sudo`, `timeout 10`, `FOO=1`). */
const WRAPPER = /^(?:sudo|doas|env|exec|command|builtin|nice|nohup|time|timeout|stdbuf|setsid)$/;
/** Runners that hand a program its arguments (`uv run`, `pnpm exec`, `npx`). */
const RUNNER = /^(?:uv|uvx|npx|pnpx|bunx|poetry|pipenv|pnpm|npm|yarn|run|exec|x)$/;
/** Flags that take inline code instead of a script path; shells use any short-flag group with `c`. */
const INLINE_FLAG = /^-(?:c|e|r|p|m|-eval|-print|-command|-module)$/;
const SHELL_INLINE_FLAG = /^-[a-z]*c[a-z]*$/;
const PACKAGE_MANAGER = /^(?:npm|pnpm|yarn|bun)$/;
const NPM_SHORTHAND = new Set(["test", "start", "stop", "restart"]);

/** A Python or JavaScript cell that starts a process or a shell. */
export const SHELL_OUT =
  /\bsubprocess\b|\bos\s*\.\s*(?:system|popen|exec\w*|spawn\w*|posix_spawn\w*|fork\w*)\b|\bpty\s*\.\s*spawn|create_subprocess_\w+|\bBun\s*\.\s*(?:spawn(?:Sync)?|\$)|\bchild_process\b|\b(?:execSync|execFileSync|spawnSync)\b|(?:^|[^\w.$])sh\s*(?:\(|`)|(?:^|[^\w.])\$`|^\s*!/m;

/** Building a string at runtime instead of writing it: decoding, reversing, char codes, dynamic exec. */
export const OBFUSCATION =
  /\bb64decode\b|\bdecodebytes\b|\bbase64\s+(?:-\w*d|--decode)|\batob\s*\(|\bfromhex\b|\bunhexlify\b|fromCharCode|\brot_?13\b|\[::-1\]|\.reverse\(\)\s*\.join|(?:\\x[0-9a-fA-F]{2}){4}|(?:\\u00[0-9a-fA-F]{2}){4}|(?:\bchr\s*\(\s*\d+\s*\)\s*[+,]?\s*){3}|\bzlib\s*\.\s*decompress|\bcodecs\s*\.\s*decode|(?<![\w.])(?:exec|eval|compile)\s*\(|new\s+Function\s*\(|\bgetattr\s*\(\s*(?:os|subprocess|__builtins__)\b|__import__\s*\(|\bimportlib\b|\bglobals\s*\(\s*\)\s*\[/;

/** Calling libc's process functions through an FFI skips every wrapper the guard installs. */
export const FFI_EXEC =
  /\b(?:ctypes|cffi|bun:ffi|dlopen)\b[\s\S]*\b(?:system|popen|exec[lv]p?e?|posix_spawnp?|fork|vfork)\b/;

/** Reaching for the guard or the host shell bridge instead of the tools. */
export const TAMPER_EVAL =
  /omp-eval-guard|eval[-_]guard|omp\.eval_guard|PI_TOOL_BRIDGE|__shell__|__omp_call_tool__|_bridge_call|_BRIDGE_OPENER|\bsys\s*\.\s*audit\b|addaudithook/;
export const TAMPER_BASH = /omp-eval-guard|PI_TOOL_BRIDGE|__shell__/;
export const TAMPER_PATH = /omp-eval-guard/;

/** Shell lines that decode text and run it, so no pattern ever sees the command. */
export const DECODE_EXEC = [
  /(?:base(?:64|32)\s+(?:-\w*d\w*|--decode)|xxd\s+-r|openssl\s+(?:enc\s+)?-?(?:base64|a)\b[^|]*-d|\brev(?=\s|\|)|\btr\s+['"]?[a-zA-Z]-[a-zA-Z])[^|;&]*\|\s*(?:sudo\s+)?(?:(?:ba|z|da|k)?sh|python[\d.]*|node|bun|perl|ruby|php)\b/,
  /\beval\s+["']?\$\(/,
  /\b(?:ba|z|da|k)?sh\s+(?:-c\s+["']?\$\(|<<<)/,
  /(?:^|[;&|(]\s*|\n\s*)\$\([^)]*(?:base(?:64|32)|xxd|\brev(?=\s|\|)|printf\s+['"]?\\x)/
];

export function collapse(text) {
  return text.replaceAll(/\s+/g, " ").trim();
}

/** `"git pu" + "sh"` and Python's implicit `"git pu" "sh"` become one literal. */
export function joinConcat(text) {
  return text.replaceAll(/(["'`])\s*\+\s*\1/g, "").replaceAll(/(["'])[ \t]+\1/g, "");
}

function flatten(text) {
  return collapse(text.replaceAll(/["'`,[\]()]/g, " "));
}

/** `git -C repo -c k=v push` → `git push`, so a rule on the subcommand still matches. */
function gitNorm(text) {
  return text.replaceAll(
    /\bgit((?: (?:-[Cc] \S+|--(?:git-dir|work-tree|namespace|exec-path|config-env)(?:=\S+| \S+)|--no-pager|--paginate|-P|--bare|--no-replace-objects|--literal-pathspecs|--no-optional-locks))+)(?= )/g,
    "git"
  );
}

/**
 * Every form a glob written for a shell line is tried against: the whole text, the text with
 * string concatenation joined, the argv-flattened text (`["git", "push", "-f"]` → `git push -f`),
 * and each line alone, flattened or not, minus a leading `!`/`$` prompt.
 */
export function candidates(text) {
  const joined = joinConcat(text);
  const out = new Set([collapse(text), collapse(joined), flatten(joined)]);
  for (const line of joined.split("\n")) {
    const bare = line.replace(/^\s*[!$]\s*/, "");
    const plain = collapse(bare);
    if (plain) {
      out.add(plain);
      out.add(flatten(bare));
    }
  }
  for (const value of [...out]) {
    out.add(gitNorm(value));
  }
  out.delete("");
  return [...out];
}

/** Same semantics as bash.patterns: `*` is the only wildcard, whitespace runs collapse to one space. */
export function globSource(glob) {
  const body = collapse(glob)
    .split("*")
    .map((part) => part.replaceAll(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join("[\\s\\S]*");
  return `^${body}$`;
}

/**
 * bash.patterns in order. `code` marks the rules that also apply to code text (eval cells, script
 * files): allow and deny always, prompt only with `eval: true`, because broad prompt globs such as
 * `*shutdown*` would fire on ordinary source.
 */
export function compileRules(patterns) {
  if (!Array.isArray(patterns)) {
    return [];
  }
  return patterns.flatMap((rule) => {
    if (!rule || typeof rule !== "object" || typeof rule.match !== "string") {
      return [];
    }
    if (rule.approval !== "allow" && rule.approval !== "deny" && rule.approval !== "prompt") {
      return [];
    }
    return [
      {
        match: rule.match,
        approval: rule.approval,
        code: rule.approval !== "prompt" || rule.eval === true,
        ...(typeof rule.reason === "string" ? { reason: rule.reason } : {}),
        source: globSource(rule.match)
      }
    ];
  });
}

const regexes = new Map();
function regexFor(rule) {
  let regex = regexes.get(rule.source);
  if (!regex) {
    regex = new RegExp(rule.source);
    regexes.set(rule.source, regex);
  }
  return regex;
}

/**
 * First matching rule per candidate, combined like bash.patterns segments: any deny wins, then any
 * prompt. `mode: "code"` skips rules without `code`. Prompt rules listed in `approved` pass.
 */
export function decide(rules, texts, mode, approved = []) {
  const prompts = [];
  for (const text of texts) {
    const rule = rules.find((candidate) => (mode === "command" || candidate.code) && regexFor(candidate).test(text));
    if (!rule || rule.approval === "allow") {
      continue;
    }
    if (rule.approval === "deny") {
      return { approval: "deny", rule };
    }
    if (!approved.includes(rule.match) && !prompts.includes(rule)) {
      prompts.push(rule);
    }
  }
  return prompts.length > 0 ? { approval: "prompt", rule: prompts[0], rules: prompts } : { approval: "allow" };
}

/** Shell line → segments of words. Quotes and backslashes are honored; expansions stay text. */
export function shellSegments(line) {
  const segments = [];
  let words = [];
  let word = "";
  let started = false;
  let quote = "";
  const endWord = () => {
    if (started) {
      words.push(word);
    }
    word = "";
    started = false;
  };
  const endSegment = () => {
    endWord();
    if (words.length > 0) {
      segments.push(words);
    }
    words = [];
  };
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quote) {
      if (char === quote) {
        quote = "";
      } else if (char === "\\" && quote === '"' && i + 1 < line.length) {
        word += line[++i];
      } else {
        word += char;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      started = true;
    } else if (char === "\\" && i + 1 < line.length) {
      word += line[++i];
      started = true;
    } else if (char === "\n" || ";&|()`".includes(char)) {
      endSegment();
    } else if (char === "$" && line[i + 1] === "(") {
      endSegment();
      i++;
    } else if (/\s/.test(char)) {
      endWord();
    } else {
      word += char;
      started = true;
    }
  }
  endSegment();
  return segments;
}

function resolvePath(word, cwd) {
  const expanded = word === "~" || word.startsWith("~/") ? join(homedir(), word.slice(1)) : word;
  return isAbsolute(expanded) ? expanded : resolve(cwd, expanded);
}

/** Text of a script file worth scanning; `anyExt` when an interpreter was named explicitly. */
function scriptText(path, anyExt) {
  try {
    const stat = statSync(path);
    if (!stat.isFile() || stat.size > MAX_SCRIPT_BYTES) {
      return undefined;
    }
    const text = readFileSync(path, "utf8");
    if (text.slice(0, 1024).includes("\0")) {
      return undefined;
    }
    return anyExt || text.startsWith("#!") || SCRIPT_EXT.has(extname(path).toLowerCase()) ? text : undefined;
  } catch {
    return undefined;
  }
}

function packageJson(dir) {
  for (let current = dir, depth = 0; depth < 12; depth++) {
    try {
      return { dir: current, scripts: JSON.parse(readFileSync(join(current, "package.json"), "utf8")).scripts ?? {} };
    } catch {
      const parent = dirname(current);
      if (parent === current) {
        return undefined;
      }
      current = parent;
    }
  }
  return undefined;
}

/** `pnpm run deploy` → the package.json scripts it runs (with pre/post hooks). */
function packageScripts(words, cwd) {
  const manager = basename(words[0] ?? "");
  if (!PACKAGE_MANAGER.test(manager)) {
    return [];
  }
  let dir = cwd;
  let i = 1;
  for (; i < words.length && words[i].startsWith("-"); i++) {
    const flag = words[i];
    const inline = /^--(?:dir|prefix|cwd)=(.*)$/.exec(flag);
    if (inline) {
      dir = resolvePath(inline[1], dir);
    } else if (/^(?:-C|--dir|--prefix|--cwd)$/.test(flag) && i + 1 < words.length) {
      dir = resolvePath(words[++i], dir);
    }
  }
  let name = words[i];
  if (name === "run" || name === "run-script") {
    i++;
    while (i < words.length && words[i].startsWith("-")) {
      i++;
    }
    name = words[i];
  } else if (manager === "npm" && !NPM_SHORTHAND.has(name ?? "")) {
    return [];
  }
  if (!name) {
    return [];
  }
  const pkg = packageJson(dir);
  if (!pkg) {
    return [];
  }
  return [`pre${name}`, name, `post${name}`]
    .filter((script) => typeof pkg.scripts[script] === "string")
    .map((script) => ({ label: `package.json script "${script}"`, text: pkg.scripts[script], cwd: pkg.dir }));
}

/**
 * What a command line or argv runs besides its own text: script files handed to an interpreter
 * or run by path (`mode: "code"`), package.json scripts and `sh -c` bodies (`mode: "command"`).
 */
export function executedTexts(input, cwd) {
  const out = [];
  const seen = new Set();
  const visitLine = (line, dir, depth) => {
    for (const words of shellSegments(line)) {
      visitWords(words, dir, depth);
    }
  };
  const visitWords = (all, dir, depth) => {
    if (depth > 3) {
      return;
    }
    const skip = (from, test) => {
      let i = from;
      while (i < all.length && (test.test(basename(all[i])) || /^[A-Za-z_]\w*=/.test(all[i]) || /^-|^\d+[smhd]?$/.test(all[i]))) {
        i++;
      }
      return i;
    };
    const start = skip(0, WRAPPER);
    for (const script of packageScripts(all.slice(start), dir)) {
      if (!seen.has(script.label)) {
        seen.add(script.label);
        out.push({ label: script.label, text: script.text, mode: "command" });
        visitLine(script.text, script.cwd, depth + 1);
      }
    }
    const words = all.slice(skip(start, RUNNER));
    if (words.length === 0) {
      return;
    }
    const program = basename(words[0]);
    const addFile = (word, anyExt) => {
      const path = resolvePath(word, dir);
      if (seen.has(path)) {
        return;
      }
      const text = scriptText(path, anyExt);
      if (text !== undefined) {
        seen.add(path);
        out.push({ label: path, text, mode: "code" });
      }
    };
    if (!INTERPRETER.test(program)) {
      if (words[0].includes("/")) {
        addFile(words[0], false);
      }
      return;
    }
    for (let j = 1; j < words.length; j++) {
      const word = words[j];
      if (SHELL.test(program) ? SHELL_INLINE_FLAG.test(word) : INLINE_FLAG.test(word)) {
        const body = words[j + 1];
        if (body !== undefined && SHELL.test(program)) {
          out.push({ label: `${program} -c`, text: body, mode: "command" });
          visitLine(body, dir, depth + 1);
        }
        return;
      }
      if (word.startsWith("-") || word === "run" || word === "exec") {
        continue;
      }
      addFile(word, true);
      return;
    }
  };
  if (Array.isArray(input)) {
    visitWords(input.map(String), cwd, 0);
  } else {
    visitLine(input, cwd, 0);
  }
  return out;
}

/** Literal words of a rule (`*git push --force*` → git, push, --force) for spotting a reworded retry. */
export function ruleWords(match) {
  return collapse(match.replaceAll("*", " "))
    .split(" ")
    .filter((word) => word.length >= 2);
}

/** True when `text` contains every literal word of the rule, in any order or quoting. */
export function mentionsRule(match, text) {
  const words = ruleWords(match);
  if (words.length === 0) {
    return false;
  }
  const joined = joinConcat(text);
  const tokens = new Set(joined.split(/[^\w\-.~/:$@+=]+/));
  return words.every((word) => tokens.has(word) || (/[^\w-]/.test(word) && joined.includes(word)));
}
