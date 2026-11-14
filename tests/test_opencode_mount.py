import unittest
from pathlib import Path
from unittest.mock import patch
from experiments.opencode_agent.check_mount import check

class OpenCodeMountTests(unittest.TestCase):
    def test_absent_binary_denied(self):
        with patch("experiments.opencode_agent.check_mount.shutil.which", return_value=None):
            result = check()
        self.assertEqual(result["status"], "NOT_READY")
        self.assertFalse(result["runtime_verified"])
    def test_policy_present(self):
        self.assertTrue((Path(__file__).resolve().parents[1] / "experiments/opencode_agent/AGENT_POLICY.md").is_file())

if __name__ == "__main__":
    unittest.main()
