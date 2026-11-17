"""Real (non-stub) tiny GPT-2 inference through upstream OpenJarvis SimpleAgent.

Only for ephemeral CI container with --network none, read-only rootfs, no secrets.
"""
import hashlib
import json
import os
import sys
from pathlib import Path
from importlib.metadata import version

sys.path.insert(0, "/fable")
from experiments.openjarvis_adapter.boundary import Request, AuthenticatedPrincipal, BoundaryError
from experiments.openjarvis_adapter.safe_runner import run_experimental_synthetic, run_openjarvis
from openjarvis.agents.simple import SimpleAgent
from transformers import AutoModelForCausalLM, AutoTokenizer
import torch

MODEL_DIR = "/model"

class RealLocalEngine:
    engine_id = "transformers-local-cpu"
    def __init__(self):
        self.calls = 0
        self.tokenizer = AutoTokenizer.from_pretrained(MODEL_DIR, local_files_only=True)
        self.model = AutoModelForCausalLM.from_pretrained(MODEL_DIR, local_files_only=True).eval()
    def generate(self, messages, *, model, **kwargs):
        assert model == "local-tiny-gpt2"
        self.calls += 1
        prompt = "\n".join(m.text for m in messages)
        tokens = self.tokenizer(prompt, return_tensors="pt")
        with torch.inference_mode():
            output = self.model.generate(**tokens, max_new_tokens=8, do_sample=False,
                                         pad_token_id=self.tokenizer.eos_token_id)
        generated = output[0][tokens["input_ids"].shape[1]:]
        return {"content": self.tokenizer.decode(generated, skip_special_tokens=True),
                "usage": {"completion_tokens": len(generated)}, "finish_reason": "stop"}

class SyntheticACL:
    def is_synthetic_case(self, case_id):
        return case_id == "synthetic-1"
    def can_read_case(self, subject, case_id):
        return subject == "ci-synthetic" and case_id == "synthetic-1"

def main():
    assert os.environ.get("FABLE_OPENJARVIS_REAL_MODEL_TEST") == "true"
    assert os.environ.get("READY_FOR_CASES", "false").lower() == "false"
    assert Path("/proc/self/status").exists()
    engine = RealLocalEngine()
    agent = SimpleAgent(engine=engine, model="local-tiny-gpt2", temperature=0, max_tokens=8)
    principal = AuthenticatedPrincipal(subject="ci-synthetic", authenticated=True)
    acl = SyntheticACL()
    inference = lambda prompt: agent.run(prompt).content
    result = run_experimental_synthetic(
        Request("synthetic-1", "SYNTHETIC_TEST: respond with one short word"),
        principal=principal, authorization=acl, inference=inference, enabled=True)
    assert isinstance(result.output, str) and engine.calls == 1
    try:
        run_experimental_synthetic(Request("institutional-1", "SYNTHETIC_TEST: forbidden"),
                                   principal=principal, authorization=acl,
                                   inference=inference, enabled=True)
    except BoundaryError:
        pass
    else:
        raise AssertionError("institutional case was accepted")
    assert engine.calls == 1
    try:
        run_openjarvis()
    except BoundaryError:
        pass
    else:
        raise AssertionError("main runner unexpectedly enabled")
    try:
        import socket
        socket.create_connection(("1.1.1.1", 53), timeout=1)
    except OSError:
        network_blocked = True
    else:
        network_blocked = False
    assert network_blocked, "network isolation failed"
    evidence = {
        "result": "PASS", "model_executed": True, "engine": engine.engine_id,
        "model": "sshleifer/tiny-gpt2", "model_revision": Path("/model/revision.txt").read_text().strip(),
        "openjarvis_version": version("OpenJarvis"), "agent": "SimpleAgent",
        "agent_calls": engine.calls, "output_length": len(result.output),
        "output_sha256": hashlib.sha256(result.output.encode()).hexdigest(),
        "network_blocked": network_blocked, "institutional_case_rejected": True,
        "main_runner_blocked": True, "ready_for_cases": False,
    }
    print(json.dumps(evidence, sort_keys=True))

if __name__ == "__main__":
    main()
