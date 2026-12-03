"""OpenJarvis upstream SimpleAgent execution with a deterministic synthetic inference engine.

This executes REAL upstream agent code but NOT a real model/inference backend.
No network, secrets, tools, case files, or host shell are required by this test.
"""
import json
import os
import sys
from importlib.metadata import version
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from openjarvis.agents.simple import SimpleAgent
from experiments.openjarvis_adapter.boundary import Request, AuthenticatedPrincipal, BoundaryError
from experiments.openjarvis_adapter.safe_runner import run_experimental_synthetic, run_openjarvis

class SyntheticInferenceEngine:
    engine_id = "synthetic-no-model"
    def __init__(self):
        self.calls = 0
    def generate(self, messages, *, model, **kwargs):
        self.calls += 1
        if model != "synthetic-no-model":
            raise AssertionError("unexpected model")
        if not any(getattr(message, "text", "") == "SYNTHETIC_TEST: ping" for message in messages):
            raise AssertionError("unexpected prompt")
        return {"content": "SYNTHETIC_OK", "finish_reason": "stop", "usage": {}}

class SyntheticACL:
    def is_synthetic_case(self, case_id):
        return case_id == "synthetic-1"
    def can_read_case(self, subject, case_id):
        return subject == "ci-synthetic" and case_id == "synthetic-1"

def main():
    if os.getenv("FABLE_OPENJARVIS_REAL_AGENT_TEST") != "true":
        raise RuntimeError("explicit synthetic test gate required")
    engine = SyntheticInferenceEngine()
    agent = SimpleAgent(engine=engine, model="synthetic-no-model", temperature=0, max_tokens=16)
    principal = AuthenticatedPrincipal(subject="ci-synthetic", authenticated=True)
    acl = SyntheticACL()
    def inference(prompt):
        return agent.run(prompt).content
    result = run_experimental_synthetic(
        Request(case_id="synthetic-1", content="SYNTHETIC_TEST: ping"),
        principal=principal, authorization=acl, inference=inference, enabled=True)
    assert result.output == "SYNTHETIC_OK"
    assert engine.calls == 1
    try:
        run_experimental_synthetic(
            Request(case_id="real-1", content="SYNTHETIC_TEST: ping"),
            principal=principal, authorization=acl, inference=inference, enabled=True)
    except BoundaryError:
        pass
    else:
        raise AssertionError("real case was not denied")
    assert engine.calls == 1
    try:
        run_openjarvis()
    except BoundaryError:
        pass
    else:
        raise AssertionError("main runner unexpectedly enabled")
    print(json.dumps({"result": "PASS", "openjarvis_version": version("OpenJarvis"),
                      "upstream_agent": "SimpleAgent", "inference_backend": "deterministic-stub",
                      "model_executed": False, "agent_calls": engine.calls,
                      "real_case_rejected": True, "main_runner_blocked": True,
                      "ready_for_cases": False}, sort_keys=True))
if __name__ == "__main__":
    main()
