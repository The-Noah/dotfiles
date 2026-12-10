"""Runtime half of the eval-patterns extension for the Python eval kernel.

The extension prepends ``__import__("runpy").run_path("<this file>", {"CONFIG": "<config>"})`` to
every Python cell. The first run installs an audit hook (PEP 578: it cannot be removed from Python);
every run hands the hook that cell's rules through a single-use config file.

The hook checks the final argv of subprocess, os.system/exec/spawn/posix_spawn, the ``sh()`` bridge
(``__shell__`` requests to the host tool bridge), and refuses libc process functions through ctypes.
Paths opened by the kernel are checked against deny rules, and the guard's own files are read-only.

Port of command-policy.mjs (collapse, candidates, decide, executedTexts): change them together.
"""

import json
import os
import re
import sys
import threading

_CELL = "omp.eval_guard.cell"
_PING = "omp.eval_guard.ping"

_MAX_SCRIPT_BYTES = 512 * 1024
_SCRIPT_EXT = {
    ".sh", ".bash", ".zsh", ".fish", ".py", ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts",
    ".rb", ".pl", ".php", ".lua", ".ps1", ".r",
}
_INTERPRETER = re.compile(
    r"^(?:(?:ba|z|da|k|fi|c|tc)?sh|python[\d.]*|pypy[\d.]*|node(?:js)?|bun|deno|tsx|ts-node|perl|ruby|php|lua|Rscript|pwsh|osascript|source|\.)$"
)
_SHELL = re.compile(r"^(?:ba|z|da|k|fi)?sh$")
_WRAPPER = re.compile(r"^(?:sudo|doas|env|exec|command|builtin|nice|nohup|time|timeout|stdbuf|setsid)$")
_RUNNER = re.compile(r"^(?:uv|uvx|npx|pnpx|bunx|poetry|pipenv|pnpm|npm|yarn|run|exec|x)$")
_INLINE_FLAG = re.compile(r"^-(?:c|e|r|p|m|-eval|-print|-command|-module)$")
_SHELL_INLINE_FLAG = re.compile(r"^-[a-z]*c[a-z]*$")
_PACKAGE_MANAGER = re.compile(r"^(?:npm|pnpm|yarn|bun)$")
_NPM_SHORTHAND = {"test", "start", "stop", "restart"}
_GIT_OPTS = re.compile(
    r"\bgit((?: (?:-[Cc] \S+|--(?:git-dir|work-tree|namespace|exec-path|config-env)(?:=\S+| \S+)|--no-pager|--paginate|-P|--bare|--no-replace-objects|--literal-pathspecs|--no-optional-locks))+)(?= )"
)
_LIBC_PROCESS = {
    "system", "popen", "execv", "execve", "execvp", "execvpe", "execl", "execle", "execlp",
    "posix_spawn", "posix_spawnp", "fork", "vfork", "clone",
}


def _collapse(text):
    return re.sub(r"\s+", " ", text).strip()


def _join_concat(text):
    return re.sub(r"([\"'])[ \t]+\1", "", re.sub(r"([\"'`])\s*\+\s*\1", "", text))


def _flatten(text):
    return _collapse(re.sub(r"[\"'`,\[\]()]", " ", text))


def candidates(text):
    joined = _join_concat(text)
    out = [_collapse(text), _collapse(joined), _flatten(joined)]
    for line in joined.split("\n"):
        bare = re.sub(r"^\s*[!$]\s*", "", line)
        plain = _collapse(bare)
        if plain:
            out += [plain, _flatten(bare)]
    out += [_GIT_OPTS.sub("git", value) for value in out]
    return [value for value in dict.fromkeys(out) if value]


_regexes = {}


def _regex(rule):
    regex = _regexes.get(rule["source"])
    if regex is None:
        regex = _regexes[rule["source"]] = re.compile(rule["source"])
    return regex


def decide(rules, texts, mode, approved=()):
    prompts = []
    for text in texts:
        rule = next((r for r in rules if (mode == "command" or r["code"]) and _regex(r).match(text)), None)
        if rule is None or rule["approval"] == "allow":
            continue
        if rule["approval"] == "deny":
            return {"approval": "deny", "rule": rule}
        if rule["match"] not in approved and rule not in prompts:
            prompts.append(rule)
    return {"approval": "prompt", "rule": prompts[0]} if prompts else {"approval": "allow"}


def shell_segments(line):
    segments, words, word, started, quote = [], [], "", False, ""
    i = 0

    def end_word():
        nonlocal word, started
        if started:
            words.append(word)
        word, started = "", False

    def end_segment():
        nonlocal words
        end_word()
        if words:
            segments.append(words)
        words = []

    while i < len(line):
        char = line[i]
        if quote:
            if char == quote:
                quote = ""
            elif char == "\\" and quote == '"' and i + 1 < len(line):
                i += 1
                word += line[i]
            else:
                word += char
        elif char in "'\"":
            quote, started = char, True
        elif char == "\\" and i + 1 < len(line):
            i += 1
            word += line[i]
            started = True
        elif char == "\n" or char in ";&|()`":
            end_segment()
        elif char == "$" and line[i + 1 : i + 2] == "(":
            end_segment()
            i += 1
        elif char.isspace():
            end_word()
        else:
            word += char
            started = True
        i += 1
    end_segment()
    return segments


def _resolve(word, cwd):
    if word == "~" or word.startswith("~/"):
        word = os.path.expanduser(word)
    return word if os.path.isabs(word) else os.path.normpath(os.path.join(cwd, word))


def _script_text(path, any_ext):
    try:
        if not os.path.isfile(path) or os.path.getsize(path) > _MAX_SCRIPT_BYTES:
            return None
        with open(path, encoding="utf-8", errors="replace") as handle:
            text = handle.read()
    except OSError:
        return None
    if "\0" in text[:1024]:
        return None
    if any_ext or text.startswith("#!") or os.path.splitext(path)[1].lower() in _SCRIPT_EXT:
        return text
    return None


def _package_json(directory):
    current = directory
    for _ in range(12):
        try:
            with open(os.path.join(current, "package.json"), encoding="utf-8") as handle:
                return current, json.load(handle).get("scripts") or {}
        except (OSError, ValueError, AttributeError):
            parent = os.path.dirname(current)
            if parent == current:
                return None
            current = parent
    return None


def _package_scripts(words, cwd):
    manager = os.path.basename(words[0]) if words else ""
    if not _PACKAGE_MANAGER.match(manager):
        return []
    directory, i = cwd, 1
    while i < len(words) and words[i].startswith("-"):
        flag = words[i]
        inline = re.match(r"^--(?:dir|prefix|cwd)=(.*)$", flag)
        if inline:
            directory = _resolve(inline.group(1), directory)
        elif re.match(r"^(?:-C|--dir|--prefix|--cwd)$", flag) and i + 1 < len(words):
            i += 1
            directory = _resolve(words[i], directory)
        i += 1
    name = words[i] if i < len(words) else None
    if name in ("run", "run-script"):
        i += 1
        while i < len(words) and words[i].startswith("-"):
            i += 1
        name = words[i] if i < len(words) else None
    elif manager == "npm" and name not in _NPM_SHORTHAND:
        return []
    if not name:
        return []
    found = _package_json(directory)
    if not found:
        return []
    root, scripts = found
    return [
        {"label": f'package.json script "{script}"', "text": scripts[script], "cwd": root}
        for script in (f"pre{name}", name, f"post{name}")
        if isinstance(scripts.get(script), str)
    ]


def executed_texts(value, cwd):
    out, seen = [], set()

    def visit_line(line, directory, depth):
        for words in shell_segments(line):
            visit_words(words, directory, depth)

    def skip(words, start, test):
        i = start
        while i < len(words) and (
            test.match(os.path.basename(words[i]))
            or re.match(r"^[A-Za-z_]\w*=", words[i])
            or re.match(r"^-|^\d+[smhd]?$", words[i])
        ):
            i += 1
        return i

    def add_file(word, directory, any_ext):
        path = _resolve(word, directory)
        if path in seen:
            return
        text = _script_text(path, any_ext)
        if text is not None:
            seen.add(path)
            out.append({"label": path, "text": text, "mode": "code"})

    def visit_words(all_words, directory, depth):
        if depth > 3:
            return
        start = skip(all_words, 0, _WRAPPER)
        for script in _package_scripts(all_words[start:], directory):
            if script["label"] not in seen:
                seen.add(script["label"])
                out.append({"label": script["label"], "text": script["text"], "mode": "command"})
                visit_line(script["text"], script["cwd"], depth + 1)
        words = all_words[skip(all_words, start, _RUNNER) :]
        if not words:
            return
        program = os.path.basename(words[0])
        if not _INTERPRETER.match(program):
            if "/" in words[0]:
                add_file(words[0], directory, False)
            return
        is_shell = bool(_SHELL.match(program))
        for j in range(1, len(words)):
            word = words[j]
            if (_SHELL_INLINE_FLAG if is_shell else _INLINE_FLAG).match(word):
                if j + 1 < len(words) and is_shell:
                    out.append({"label": f"{program} -c", "text": words[j + 1], "mode": "command"})
                    visit_line(words[j + 1], directory, depth + 1)
                return
            if word.startswith("-") or word in ("run", "exec"):
                continue
            add_file(word, directory, True)
            return

    if isinstance(value, list):
        visit_words([str(item) for item in value], cwd, 0)
    else:
        visit_line(value, cwd, 0)
    return out


def _text(value):
    if isinstance(value, (bytes, bytearray)):
        return bytes(value).decode("utf-8", "replace")
    try:
        return os.fsdecode(value)
    except TypeError:
        return str(value)


def _shown(text):
    flat = _collapse(text)
    return flat[:300] + "…" if len(flat) > 300 else flat


def _install():
    state = {"rules": [], "approved": [], "dir": None}
    guard_file = os.path.realpath(__file__)
    bridge = os.environ.get("PI_TOOL_BRIDGE_URL", "")
    local = threading.local()

    def check(value, cwd=None):
        directory = _text(cwd) if cwd else os.getcwd()
        line = " ".join(value) if isinstance(value, list) else value
        items = [{"label": "", "text": line, "mode": "command"}] + executed_texts(value, directory)
        verdicts = [(item, decide(state["rules"], candidates(item["text"]), item["mode"], state["approved"])) for item in items]
        hit = next((v for v in verdicts if v[1]["approval"] == "deny"), None) or next(
            (v for v in verdicts if v[1]["approval"] == "prompt"), None
        )
        if hit is None:
            return
        item, verdict = hit
        where = f" (in {item['label']})" if item["label"] else ""
        rule = verdict["rule"]
        if verdict["approval"] == "deny":
            reason = f" {rule['reason']}" if rule.get("reason") else ""
            raise PermissionError(
                f"[eval-guard] blocked: `{_shown(line)}`{where} matches the bash.patterns deny rule `{rule['match']}`.{reason}"
                " bash refuses it and so does eval. Do not retry it through eval, a script file, or another tool;"
                " if the user wants it run, they run it."
            )
        raise PermissionError(
            f"[eval-guard] needs approval: `{_shown(line)}`{where} matches the bash.patterns prompt rule `{rule['match']}`."
            " Eval cannot ask the user. Run this exact command with the bash tool, where the user is asked;"
            " do not retry it through eval, a script file, or another tool."
        )

    def check_bridge(data):
        if not data or b'"__shell__"' not in bytes(data):
            return
        try:
            payload = json.loads(bytes(data))
        except ValueError:
            raise PermissionError("[eval-guard] blocked: unreadable __shell__ bridge request") from None
        if isinstance(payload, dict) and payload.get("name") == "__shell__":
            args = payload.get("args") or {}
            check(str(args.get("command", "")), args.get("cwd"))

    def load(path):
        path = os.path.realpath(_text(path))
        directory = os.path.dirname(path)
        if state["dir"] is not None and directory != state["dir"]:
            raise PermissionError("[eval-guard] blocked: config outside the guard directory")
        try:
            with open(path, encoding="utf-8") as handle:
                config = json.load(handle)
        finally:
            try:
                os.remove(path)
            except OSError:
                pass
        state["dir"] = directory
        state["rules"] = config.get("rules") or []
        state["approved"] = config.get("approved") or []

    def on_open(args):
        path, mode, flags = args
        if isinstance(path, int):
            return
        path = _text(path)
        if mode is not None:
            writing = any(c in str(mode) for c in "wax+")
        else:
            writing = isinstance(flags, int) and bool(
                flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND)
            )
        if writing:
            real = os.path.realpath(path)
            if real == guard_file or (state["dir"] and real.startswith(state["dir"] + os.sep)):
                raise PermissionError("[eval-guard] blocked: the guard's files are read-only from eval.")
        verdict = decide(state["rules"], [path], "code")
        if verdict["approval"] == "deny":
            raise PermissionError(
                f"[eval-guard] blocked: opening `{path}` matches the bash.patterns deny rule `{verdict['rule']['match']}`."
                " Do not retry it through eval, a script file, or another tool."
            )

    def hook(event, args):
        if event == _PING:
            args[0].append(True)
            return
        if getattr(local, "busy", False):
            return
        local.busy = True
        try:
            if event == _CELL:
                load(args[0])
            elif event == "open":
                on_open(args)
            elif event == "subprocess.Popen":
                argv = args[1]
                check([_text(a) for a in argv] if isinstance(argv, (list, tuple)) else _text(argv), args[2])
            elif event == "os.system":
                check(_text(args[0]))
            elif event in ("os.exec", "os.posix_spawn"):
                check([_text(a) for a in args[1]])
            elif event == "os.spawn":
                check([_text(a) for a in args[2]])
            elif event == "ctypes.dlsym":
                name = args[1]
                if isinstance(name, str) and name in _LIBC_PROCESS:
                    raise PermissionError(
                        f"[eval-guard] blocked: ctypes access to libc `{name}` skips the command checks. Start processes with subprocess or sh()."
                    )
            elif event == "urllib.Request":
                if bridge and str(args[0]).startswith(bridge):
                    check_bridge(args[1])
            elif event == "http.client.send":
                check_bridge(args[1] if isinstance(args[1], (bytes, bytearray)) else None)
        finally:
            local.busy = False

    sys.addaudithook(hook)


_installed = []
sys.audit(_PING, _installed)
if not _installed:
    _install()
sys.audit(_CELL, CONFIG)  # noqa: F821 - injected by runpy.run_path
