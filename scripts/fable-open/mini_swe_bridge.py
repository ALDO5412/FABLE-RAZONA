"""FABLE OPEN: one declarative mini-SWE-agent action over the existing private Llama gate.

Candidate only; existing workflow must independently validate the returned envelope.
No shell, file editing, external provider, credential, fallback, retry or publication.
"""
import http.client
import importlib.metadata
import json
import sys

from strict_json import strict_loads
from minisweagent.models.utils.actions_text import parse_regex_actions

HOST = "127.0.0.1"
PORT = 18081
MODEL = "fable-llama"
PATH = "/v1/chat/completions"
MAX_REQUEST = 7200
MAX_OUTPUT = 1200
MAX_RESPONSE = 65536
SYS = ("## Care\nOnly reviewed synthetic/technical source. No confidential data. "
       "Return exactly one JSON object, no Markdown.\n"
       "## Sandbox\nNo tools or commands. No network or file access. "
       "All edits are proposals for the independent FABLE mediator.")

class BridgeError(ValueError):
    pass

def require(ok, reason):
    if not ok:
        raise BridgeError(reason)

def query(request):
    require(importlib.metadata.version("mini-swe-agent") == "3.1.0", "MINI_VERSION")
    require(type(request) is str and 0 < len(request.encode("utf8")) <= MAX_REQUEST-len(SYS.encode("utf8")), "REQUEST_LIMIT")
    body = json.dumps({"model": MODEL, "messages": [
        {"role": "system", "content": SYS}, {"role": "user", "content": request}],
        "max_tokens": 256, "n": 1, "stream": False, "temperature": 0}).encode("utf8")
    require(len(body) <= 32768, "REQUEST_BYTES")
    conn = http.client.HTTPConnection(HOST, PORT, timeout=350)
    try:
        conn.request("POST", PATH, body, {"Content-Type": "application/json"})
        response = conn.getresponse()
        require(response.status == 200, "GATE_HTTP_STATUS")
        raw = response.read(MAX_RESPONSE + 1)
        require(0 < len(raw) <= MAX_RESPONSE, "RESPONSE_LIMIT")
    finally:
        conn.close()
    result = strict_loads(raw.decode("utf8", "strict"))
    require(type(result) is dict and result.get("model") == MODEL, "MODEL_ID")
    choices = result.get("choices")
    require(type(choices) is list and len(choices) == 1 and type(choices[0]) is dict, "CHOICES")
    choice = choices[0]
    require(choice.get("finish_reason") == "stop", "FINISH_REASON")
    message = choice.get("message")
    require(type(message) is dict and message.get("role") == "assistant" and not message.get("tool_calls") and not message.get("function_call"), "MESSAGE_ROLE_OR_TOOLS")
    text = message.get("content")
    require(type(text) is str and 0 < len(text.encode("utf8")) <= MAX_OUTPUT, "CONTENT_LIMIT")
    usage = result.get("usage")
    require(type(usage) is dict and type(usage.get("completion_tokens")) is int and 1 <= usage["completion_tokens"] <= 256, "TOKEN_COUNT")
    # Real upstream mini-SWE parser; parse the whole JSON action, never execute it.
    action = parse_regex_actions(text, action_regex=r"\A\s*(\{[\s\S]*\})\s*\Z",
                                 format_error_template="{{ error }}")
    plan = strict_loads(action[0]["command"])
    require(type(plan) is dict, "DECLARATIVE_OBJECT")
    # Existing validators remain the sole authority for schema, path, edit, tests and publication.
    return {"meta": {"stopReason": "stop", "aborted": False, "agentMeta": {
        "provider": "fable-local", "model": MODEL, "usage": {"output": usage["completion_tokens"]}}},
        "payloads": [{"text": action[0]["command"]}]}

def main():
    try:
        raw = sys.stdin.buffer.read(MAX_REQUEST+1)
        require(0 < len(raw) <= MAX_REQUEST, "REQUEST_LIMIT")
        print(json.dumps(query(raw.decode("utf8", "strict")), ensure_ascii=False))
        return 0
    except Exception as exc:
        # Do not echo prompts, credentials, arbitrary provider response or exception details.
        reason = str(exc) if isinstance(exc, BridgeError) else type(exc).__name__
        print("MINI_SWE_BRIDGE_REJECTED:"+reason, file=sys.stderr)
        return 42

if __name__ == "__main__":
    sys.exit(main())

