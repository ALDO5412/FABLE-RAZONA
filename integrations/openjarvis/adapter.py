"""Opt-in OpenJarvis bridge for synthetic, non-sensitive validation only.

No credentials, expediente content, or privileged tools are transmitted.
"""
import json
import os
from urllib.parse import urlparse
from urllib.request import Request, urlopen

class OpenJarvisDisabled(RuntimeError):
    pass

def run_synthetic(prompt: str, *, endpoint: str = "http://127.0.0.1:8000", timeout: int = 10) -> dict:
    if os.getenv("FABLE_OPENJARVIS_ENABLED") != "true":
        raise OpenJarvisDisabled("OpenJarvis is disabled by default")
    if os.getenv("FABLE_OPENJARVIS_SYNTHETIC_ONLY") != "true":
        raise OpenJarvisDisabled("Synthetic-only gate is required")
    if not isinstance(prompt, str) or not prompt.startswith("SYNTHETIC_TEST:"):
        raise ValueError("Only explicitly marked synthetic test prompts are accepted")
    if len(prompt) > 2000:
        raise ValueError("Synthetic prompt exceeds length limit")
    u = urlparse(endpoint)
    if u.scheme != "http" or u.hostname not in ("127.0.0.1", "localhost") or u.username or u.password or u.query or u.fragment or u.path not in ("", "/"):
        raise ValueError("Only loopback HTTP endpoint is permitted")
    payload = json.dumps({"model": os.getenv("FABLE_OPENJARVIS_MODEL", "default"),
                          "messages": [{"role": "user", "content": prompt}],
                          "stream": False}).encode()
    request = Request(endpoint.rstrip("/") + "/v1/chat/completions", data=payload,
                      headers={"Content-Type": "application/json"}, method="POST")
    with urlopen(request, timeout=timeout) as response:
        if response.status != 200:
            raise RuntimeError("OpenJarvis returned an unsuccessful status")
        return json.load(response)
