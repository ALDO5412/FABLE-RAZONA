"""Package the exact canonical policy bytes for the Python Workers sandbox."""
from hashlib import sha256
from pathlib import Path
import re

root = Path(__file__).resolve().parent
data = (root / "policy.json").read_bytes()
contract = root.parents[1] / "src/d06-context.mjs"
expected = re.search(r'D06_POLICY_SHA256 = "([0-9a-f]{64})"', contract.read_text())
if expected is None or sha256(data).hexdigest() != expected[1]:
    raise SystemExit("D06 policy bytes do not match the canonical contract")
(root / "fable_runtime/_d06_policy.py").write_text(
    "# Generated from policy.json; do not edit.\n" + f"POLICY_BYTES = {data!r}\n"
)
