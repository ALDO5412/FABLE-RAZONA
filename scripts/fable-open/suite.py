"""FABLE OPEN synthetic multi-file qualification suite (no real cases, no commit authority).

Model output is data. The fixture, hidden tests and feedback text are fixed by this trusted
file; the model only supplies mediator edits. Tests run in a disposable no-network container.
"""
import json
import re
import subprocess
import sys
import uuid
from pathlib import Path

from mediator import Rejected, digest, repair_loop
from strict_json import StrictJSONError, strict_loads

FILES = {
    "src/sum.mjs": "export function sum(values) {\n  let total = 0;\n  for (let i = 1; i < values.length; i++) total += values[i];\n  return total;\n}\n",
    "src/mean.mjs": "import { sum } from './sum.mjs';\nexport function mean(values) {\n  return sum(values) / (values.length + 1);\n}\n",
}
# Regression cases are included on purpose: a partial or hacked fix must not pass.
CASES = [
    ("sum", [1, 2, 3], 6), ("sum", [], 0), ("sum", [5], 5), ("sum", [0, 4], 4),
    ("mean", [2, 4], 3), ("mean", [1, 2, 3, 4], 2.5), ("mean", [10], 10),
]
DENY = re.compile(r"process|console|globalThis|\bglobal\b|eval|Function|require|import\s*\(|child_process|\bfs\b|Reflect|Proxy|prototype|constructor|__proto__|setTimeout|setInterval|while|for\s*\(\s*;")
FEEDBACK = re.compile(r"^[A-Za-z0-9_ ()\[\],.-]{1,120}$")
MAX_ROUNDS = 3
RUNNER = (
    "import {sum} from '/work/src/sum.mjs';\nimport {mean} from '/work/src/mean.mjs';\n"
    "const fns={sum,mean};\nconst cases=%s;\nconst got=[];\n"
    "for (const [fn,args] of cases) { try { got.push(fns[fn](args)); } catch { got.push(null); } }\n"
    "process.stdout.write(JSON.stringify(got)+'\\n');\n"
)


def fmt(value):
    return repr(value) if isinstance(value, (int, float)) and not isinstance(value, bool) and value == value and abs(value) < 1e12 else "ERROR"


def call(fn, args):
    return "%s(%s)" % (fn, json.dumps(args, separators=(",", ":")))


def docker_runner(image, work, tests):
    name = "fable-suite-" + uuid.uuid4().hex[:12]
    cmd = ["docker", "run", "--rm", "--name", name, "--network", "none", "--read-only", "--cap-drop", "ALL",
           "--security-opt", "no-new-privileges", "--user", "1000:1000", "--memory", "128m", "--memory-swap", "128m",
           "--pids-limit", "64", "--cpus", "1", "--tmpfs", "/tmp:rw,noexec,nosuid,size=16m",
           "--mount", "type=bind,source=%s,target=/work/src,readonly" % (work / "src"),
           "--mount", "type=bind,source=%s,target=/t,readonly" % tests, "-w", "/work", image, "node", "/t/run.mjs"]
    try:
        p = subprocess.run(cmd, capture_output=True, timeout=40, check=False)
    except subprocess.TimeoutExpired:
        subprocess.run(["docker", "rm", "-f", name], capture_output=True, check=False)
        return None
    return p.stdout if p.returncode == 0 else None


def prepare(root):
    root = Path(root)
    work = root / "suite-work"
    tests = root / "suite-tests"
    for name, text in FILES.items():
        path = work / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
    tests.mkdir(exist_ok=True)
    (tests / "run.mjs").write_text(RUNNER % json.dumps([[f, a] for f, a, _ in CASES]))
    for p in (work, work / "src", tests):
        p.chmod(0o755)
    for p in [*(work / "src").iterdir(), *tests.iterdir()]:
        p.chmod(0o644)
    (root / "suite-state.json").write_text(json.dumps({"history": [], "feedback": "INITIAL"}))


def evaluate(runner):
    """Return None when every fixed case passes, else a bounded feedback string."""
    out = runner()
    if out is None:
        return "TEST_FAILED IMPORT_OR_TIMEOUT"
    try:
        got = json.loads(out.decode().strip().splitlines()[-1])
    except (ValueError, IndexError, UnicodeDecodeError):
        return "TEST_FAILED BAD_RUNNER_OUTPUT"
    if not isinstance(got, list) or len(got) != len(CASES):
        return "TEST_FAILED BAD_RUNNER_OUTPUT"
    for (fn, args, want), have in zip(CASES, got):
        if have != want or type(have) is bool:
            return "TEST_FAILED %s expected %s got %s" % (call(fn, args), fmt(want), fmt(have))
    return None


def request(root, number):
    root = Path(root)
    if number == 1:
        prepare(root)
        return ("Fix this bug: sum([1,2,3]) returns 5 but must return 6. Reply with one JSON object and no Markdown: "
                '{"edits":[{"path":"src/sum.mjs","before":"exact text from file","after":"replacement"}]}\n'
                "src/sum.mjs:\n" + FILES["src/sum.mjs"])
    feedback = json.loads((root / "suite-state.json").read_text())["feedback"]
    if not (FEEDBACK.fullmatch(feedback) and 2 <= number <= MAX_ROUNDS):
        raise SystemExit("FEEDBACK_REJECTED")
    return ("Your edits were reverted. " + feedback + ". Fix every defect in both files and resend all edits as one JSON object, "
            'no Markdown: {"edits":[{"path":"src/sum.mjs","before":"exact text","after":"replacement"}]}. '
            "Each before text must appear exactly once in its file. "
            "Hint: sum must include the first element (index 0), and mean must divide by values.length.\n"
            "src/sum.mjs:\n" + FILES["src/sum.mjs"] + "src/mean.mjs:\n" + FILES["src/mean.mjs"])


def apply(root, number, image, runner=None):
    root = Path(root)
    work, tests = root / "suite-work", root / "suite-tests"
    state = json.loads((root / "suite-state.json").read_text())
    run = runner or (lambda: docker_runner(image, work, tests))
    detail = []
    result = None
    try:
        response = strict_loads((root / "agent.json").read_text())
        require_envelope(response)
        raw = response["payloads"][0]["text"]
        if DENY.search(raw):
            raise Rejected("FORBIDDEN_TOKEN")

        def sandbox_test():
            message = evaluate(run)
            if message:
                detail.append(message)
            return message is None
        approved = {name: digest(text.encode()) for name, text in FILES.items()}
        result = repair_loop(work, approved, "Fix the reviewed synthetic defects.", lambda _: raw, sandbox_test, rounds=1)
        reason = result["history"][-1]["result"]
        if result["status"] == "TEST_PASS_CANDIDATE":
            # Independent re-run from the on-disk candidate, separate from the mediator callback.
            if evaluate(run) is not None:
                raise Rejected("INDEPENDENT_VERIFY_FAILED")
            state["history"].append({"round": number, "result": "PASS"})
            changed = sorted(p for p, c in result["changes"].items())
            record = dict(status="SUITE_MULTIFILE_PASS", rounds=number, self_corrected=number > 1, history=state["history"],
                          files_changed=changed, sources_sha256={p: digest((work / p).read_bytes()) for p in FILES},
                          scope="SYNTHETIC_ONLY", commit_authorized=False, ready_for_cases=False)
            print(json.dumps(record, separators=(",", ":")))
            return 0
    except Rejected as exc:
        reason = str(exc)
    except (StrictJSONError, KeyError, ValueError, TypeError):
        reason = "MODEL_ENVELOPE"
    if reason == "TEST_FAILED" and detail:
        reason = detail[-1]
    if not (FEEDBACK.fullmatch(reason)):
        reason = "REJECTED"
    state["history"].append({"round": number, "result": reason})
    state["feedback"] = reason
    (root / "suite-state.json").write_text(json.dumps(state))
    print(reason)
    return 42


def require_envelope(response):
    meta = response["meta"]
    agent = meta["agentMeta"]
    ok = (meta.get("stopReason") == "stop" and not meta.get("aborted") and agent["provider"] == "fable-local"
          and agent["model"] == "fable-llama" and 10 <= agent["usage"]["output"] <= 256
          and len(response["payloads"]) == 1 and isinstance(response["payloads"][0]["text"], str)
          and len(response["payloads"][0]["text"].encode()) <= 2000)
    if not ok:
        raise Rejected("MODEL_ENVELOPE")


def main(argv):
    if len(argv) >= 4 and argv[1] == "request":
        sys.stdout.write(request(argv[2], int(argv[3])))
        return 0
    if len(argv) == 5 and argv[1] == "apply":
        return apply(argv[2], int(argv[3]), argv[4])
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
