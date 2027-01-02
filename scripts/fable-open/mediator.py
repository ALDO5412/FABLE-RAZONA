"""Trusted FABLE OPEN mediation kernel: no network, model credentials or commit authority.

Call only in a disposable isolated source checkout. A trusted host supplies reviewed
paths, model adapter and fixed sandbox test callback. Model output is data, never a command.
"""
import hashlib
import json
import re
import unicodedata
from pathlib import Path

from strict_json import StrictJSONError, strict_loads

MAX_ROUNDS = 3
MAX_FILES = 8
MAX_EDITS = 16
MAX_FILE_BYTES = 200_000
MAX_TEXT_BYTES = 16_384
PATH = re.compile(r"^(?:src/|plugin-candidate/runtime/fable_runtime/)[A-Za-z0-9_./-]+\.(?:py|ts|js|mjs)$")
SENSITIVE = re.compile(r"(?:^|/)(?:\.|.*(?:secret|credential|token|password|keyfile|auth|guard|policy|security|mediation))", re.I)
SECRET_VALUE = re.compile(r"-----BEGIN |gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{20,}\.", re.I)

class Rejected(Exception):
    pass

def require(ok, reason):
    if not ok:
        raise Rejected(reason)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def safe_text(value, limit, multiline=False, allow_empty=False):
    if type(value) is not str:
        return False
    try:
        size = len(value.encode("utf-8", "strict"))
    except UnicodeEncodeError:
        return False
    if size > limit or (size == 0 and not allow_empty) or SECRET_VALUE.search(value):
        return False
    for char in value:
        if unicodedata.category(char) in ("Cc", "Cs", "Cf") and char not in ("\n", "\r", "\t"):
            return False
        if not multiline and char in ("\n", "\r", "\t"):
            return False
        if char in ("\u2028", "\u2029"):
            return False
    return True

def read_source(root, path):
    require(isinstance(path, str) and PATH.fullmatch(path) and not SENSITIVE.search(path), "PATH_DENIED")
    parts = Path(path).parts
    require(all(p not in (".", "..") for p in parts), "PATH_DENIED")
    file = root / path
    require(not any(p.is_symlink() for p in (file, *file.parents) if p != root.parent), "SYMLINK_DENIED")
    require(file.is_file() and file.resolve().is_relative_to(root), "SOURCE_DENIED")
    require(file.stat().st_size <= MAX_FILE_BYTES, "FILE_SIZE")
    data = file.read_bytes()
    try:
        text = data.decode("utf-8", "strict")
    except UnicodeDecodeError:
        raise Rejected("SOURCE_ENCODING") from None
    require(safe_text(text, MAX_FILE_BYTES, multiline=True), "SENSITIVE_SOURCE")
    return file, data

def snapshot(root, approved):
    root = Path(root).resolve()
    require(1 <= len(approved) <= MAX_FILES, "SCOPE")
    files = {}
    for name, expected in approved.items():
        file, data = read_source(root, name)
        require(digest(data) == expected, "BASE_MISMATCH")
        files[name] = (file, data)
    return files

def candidate(files, plan):
    require(type(plan) is dict and set(plan) == {"edits"}, "SCHEMA")
    edits = plan["edits"]
    require(type(edits) is list and 1 <= len(edits) <= MAX_EDITS, "EDIT_COUNT")
    changes = {name: [] for name in files}
    for edit in edits:
        require(type(edit) is dict and set(edit) == {"path", "before", "after"}, "EDIT_SCHEMA")
        path, before, after = (edit[k] for k in ("path", "before", "after"))
        require(type(path) is str and path in files, "SCOPE")
        require(type(before) is str and type(after) is str, "EDIT_TYPE")
        require(safe_text(before, MAX_TEXT_BYTES, multiline=True)
                and safe_text(after, MAX_TEXT_BYTES, multiline=True, allow_empty=True), "EDIT_DENIED")
        b, a = before.encode(), after.encode()
        original = files[path][1]
        require(original.count(b) == 1, "MATCH_NOT_UNIQUE")
        start = original.find(b)
        if before == after:
            continue
        changes[path].append((start, start + len(b), a))

    out = {name: data for name, (_, data) in files.items()}
    for path, spans in changes.items():
        spans.sort()
        require(all(left[1] <= right[0] for left, right in zip(spans, spans[1:])), "EDIT_OVERLAP")
        for start, end, replacement in reversed(spans):
            out[path] = out[path][:start] + replacement + out[path][end:]
        require(len(out[path]) <= MAX_FILE_BYTES, "FILE_SIZE")
    require(any(out[p] != files[p][1] for p in out), "NO_CHANGE")
    return out

def repair_loop(root, approved, instruction, generate, sandbox_test, rounds=MAX_ROUNDS):
    """Generate receives reviewed source and fixed reason codes; sandbox_test returns bool.
    No model-controlled command, path outside scope, network, or commit operation.
    """
    require(type(rounds) is int and 1 <= rounds <= MAX_ROUNDS, "ROUND_LIMIT")
    require(safe_text(instruction, 2000, multiline=True), "INSTRUCTION")
    files = snapshot(root, approved)
    history = []
    feedback = "INITIAL"
    for number in range(1, rounds + 1):
        try:
            payload = generate({"instruction": instruction, "feedback": feedback,
                                "sources": {p: d.decode() for p, (_, d) in files.items()},
                                "schema": {"edits": [{"path": "approved path", "before": "exact text", "after": "replacement"}]}})
            require(type(payload) is str and len(payload.encode()) <= 32_768, "RESPONSE_LIMIT")
            try:
                plan = strict_loads(payload)
            except (StrictJSONError, ValueError, TypeError):
                raise Rejected("INVALID_JSON") from None
            out = candidate(files, plan)
            for p, (file, data) in files.items():
                require(file.read_bytes() == data, "BASE_CHANGED")
            try:
                for p, (file, _) in files.items():
                    file.write_bytes(out[p])
                require(sandbox_test() is True, "TEST_FAILED")
                require(all(file.read_bytes() == out[p] for p, (file, _) in files.items()), "TEST_MUTATED_SOURCE")
            except BaseException:
                for file, data in files.values():
                    file.write_bytes(data)
                raise
            history.append({"round": number, "result": "PASS"})
            return {"status": "TEST_PASS_CANDIDATE", "history": history,
                    "changes": {p: {"before_sha256": digest(files[p][1]), "after_sha256": digest(out[p])}
                                for p in out if out[p] != files[p][1]},
                    "commit_authorized": False, "ready_for_cases": False}
        except Rejected as exc:
            feedback = str(exc)
            history.append({"round": number, "result": feedback})
            if feedback in {"BASE_CHANGED", "TEST_MUTATED_SOURCE"}:
                break
    return {"status": "REJECTED", "history": history, "commit_authorized": False, "ready_for_cases": False}
