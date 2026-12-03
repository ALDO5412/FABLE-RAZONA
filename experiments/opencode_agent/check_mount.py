"""Read-only preflight. Does not launch, install or configure OpenCode."""
import json
import shutil
import subprocess
from pathlib import Path

def check():
    executable = shutil.which("opencode")
    policy = Path(__file__).with_name("AGENT_POLICY.md").is_file()
    result = {"agent": "OpenCode", "policy_present": policy,
              "binary_found": bool(executable), "runtime_verified": False,
              "status": "NOT_READY"}
    if executable:
        try:
            completed = subprocess.run([executable, "--version"], timeout=5,
                                       capture_output=True, text=True, check=True)
            result["version"] = completed.stdout.strip()[:120]
            result["runtime_verified"] = True
            result["status"] = "BINARY_DETECTED_NOT_AUTHORIZED"
        except (OSError, subprocess.SubprocessError) as exc:
            result["error"] = type(exc).__name__
    return result

if __name__ == "__main__":
    print(json.dumps(check(), sort_keys=True))
