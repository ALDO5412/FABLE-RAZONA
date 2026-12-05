"""Trusted D06 adapter. No issuing endpoint; no Drive credentials or case writes.

Run python -m fable_runtime.mediation for a single JSON stdin/stdout exchange.
An internal service can call verify() and expose the /verify contract to the
Worker binding. Signing and reviewer keys belong to the trusted host only.
"""
import hashlib
import hmac
import json
import os
import re
import sys
import time
from pathlib import Path
from .core import FableGuard, Policy, GateError, canonical, sha256_bytes, verify_hmac

POLICY_PATH = Path(__file__).resolve().parents[1] / "policy.json"
VERIFIER_VERSION = "d06-2"

def verify(message, signing_key, reviewer_key=None, receipt_verifier=None, *, legal_source_verifier=None, legal_semantic_verifier=None):
    try:
        if not isinstance(signing_key, bytes) or len(signing_key) < 32:
            raise ValueError("host signing key required")
        policy_bytes = POLICY_PATH.read_bytes()
        policy_hash = hashlib.sha256(policy_bytes).hexdigest()
        policy = Policy.from_json(POLICY_PATH)
        if (message["policy_version"] != policy.policy_version
            or message["policy_sha256"] != policy_hash
            or message["verifier_version"] != VERIFIER_VERSION):
            raise ValueError("stale policy or verifier")
        token = json.loads(message["token"])
        payload = token["payload"]
        if not verify_hmac(payload, token["signature"], signing_key):
            raise ValueError("invalid attestation")
        now = time.time()
        if (type(payload["issued_at"]) not in (int, float)
            or type(payload["expires_at"]) not in (int, float)
            or not now - 60 <= payload["issued_at"] <= now
            or not now < payload["expires_at"] <= payload["issued_at"] + 60):
            raise ValueError("expired attestation")
        for key in ("request_sha256", "principal_sub", "policy_version", "policy_sha256", "verifier_version"):
            if not isinstance(message[key], str) or not message[key] or payload[key] != message[key]:
                raise ValueError("attestation binding mismatch")
        if not isinstance(message["nonce"], str) or not message["nonce"]:
            raise ValueError("nonce required")
        grant = payload["memory_authorization"]
        allowed = {"MEMORY_READ", "MEMORY_WRITE", "MEMORY_HISTORY", "MEMORY_SEARCH", "MEMORY_INFERENCE", "LEGAL_VALIDATE"}
        if (not isinstance(grant, dict) or set(grant) != {"case_id", "permissions", "issued_at", "expires_at"}
            or not isinstance(grant["case_id"], str) or not re.fullmatch(r"TEST-[A-Z0-9_-]{4,60}", grant["case_id"])
            or not isinstance(grant["permissions"], list) or not grant["permissions"]
            or any(not isinstance(p, str) or p not in allowed for p in grant["permissions"])
            or len(set(grant["permissions"])) != len(grant["permissions"])
            or grant["issued_at"] != payload["issued_at"] or grant["expires_at"] != payload["expires_at"]
            or payload["envelope"].get("case_id") != grant["case_id"]):
            raise ValueError("invalid memory authorization")
        envelope = payload["envelope"]
        output = envelope.get("output") or {}
        electrical = (envelope.get("module") == "FABLE_ELECTRICO"
                      or "electrico_review" in output or "electrico_receipt" in envelope)
        if electrical and grant["permissions"] != ["LEGAL_VALIDATE"]:
            raise ValueError("electrical review requires dedicated legal authorization")
        # Dedicated legal transaction: the transport decision grants no general memory rights.
        if "LEGAL_VALIDATE" in grant["permissions"]:
            if grant["permissions"] != ["LEGAL_VALIDATE"]:
                raise ValueError("mixed legal permission")
            decision = {"outcome":"FAIL", "envelope_sha256":sha256_bytes(canonical(envelope)),
                        "output_sha256":sha256_bytes(canonical(envelope.get("output") or {})),
                        "sources_sha256":sha256_bytes(canonical(envelope.get("legal_citations", [])))}
            try:
                if envelope.get("final") or not envelope.get("legal_citations") or (envelope.get("legal_coverage_receipt") or {}).get("classification") != "LEGAL":
                    raise GateError("LEGAL_COVERAGE", "legal candidate required")
                result = FableGuard(policy, receipt_verifier, legal_source_verifier=legal_source_verifier, legal_semantic_verifier=legal_semantic_verifier).validate_output(envelope, reviewer_key)
                if result["status"] == "PASS":
                    decision["outcome"] = "PASS"
            except GateError:
                pass  # authenticated rejection is persisted by the canonical worker
            return {"status":"PASS", "memory_authorization":grant, "legal_decision":decision, **{key:message[key] for key in ("request_sha256", "principal_sub", "nonce", "policy_version", "policy_sha256", "verifier_version")}}
        # Execute the existing verifier on every request; a signed PASS alone is insufficient.
        result = FableGuard(policy, receipt_verifier, legal_source_verifier=legal_source_verifier, legal_semantic_verifier=legal_semantic_verifier).validate_output(payload["envelope"], reviewer_key)
        if result["status"] != "PASS":
            raise ValueError("verifier denied")
        return {"status":"PASS", "memory_authorization":grant, **{key:message[key] for key in (
            "request_sha256", "principal_sub", "nonce", "policy_version", "policy_sha256", "verifier_version")}}
    except Exception:
        # Never disclose envelopes, signatures, provider errors or key material.
        return {"status":"FAIL"}

def verify_host(message):
    """Resolve providers exclusively from trusted host configuration.

    An unconfigured host retains fail-closed legal validation. Provider modules
    are deployment-owned Python code, never selected from the request.
    """
    try:
        import importlib
        module_name = os.environ.get("D06_HOST_PROVIDER_MODULE", "")
        providers = {}
        if module_name:
            module = importlib.import_module(module_name)
            for name in ("legal_source_verifier", "legal_semantic_verifier", "receipt_verifier"):
                provider = getattr(module, name)
                if not callable(provider):
                    raise ValueError("invalid host provider")
                providers[name] = provider
        return verify(message, os.environ.get("D06_SIGNING_KEY", "").encode(),
                      os.environ.get("D06_REVIEWER_KEY", "").encode() or None, **providers)
    except Exception:
        return {"status":"FAIL"}

def main():
    if sys.argv[1:] == ["--serve"]:
        serve()
        return
    try:
        raw = sys.stdin.buffer.read(1048577)
        if len(raw) > 1048576:
            raise ValueError("input too large")
        result = verify_host(json.loads(raw))
    except Exception:
        result = {"status":"FAIL"}
    print(json.dumps(result))

def serve():
    """Authenticated host adapter; loopback by default, HTTPS proxy provisioned separately."""
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            raw = b'{"ok":true}' if self.path == "/healthz" else b'{"ok":false}'
            self.send_response(200 if self.path == "/healthz" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)
        def do_POST(self):
            result = {"status":"FAIL"}
            try:
                transport_key = os.environ.get("D06_TRANSPORT_TOKEN", "")
                if len(transport_key.encode()) < 32 or not hmac.compare_digest(
                    self.headers.get("Authorization", ""), "Bearer " + transport_key
                ):
                    self.send_response(401)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                length = int(self.headers.get("Content-Length", "0"))
                self.connection.settimeout(2)
                if self.path != "/verify" or not 0 < length <= 1048576:
                    raise ValueError("invalid request")
                result = verify_host(json.loads(self.rfile.read(length)))
            except Exception:
                pass
            raw = json.dumps(result).encode()
            self.send_response(200 if result["status"] == "PASS" else 403)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)
        def log_message(self, *_args):
            pass  # No request/envelope/credential logging.
    server = ThreadingHTTPServer((os.environ.get("D06_BIND_HOST", "127.0.0.1"), int(os.environ.get("PORT") or os.environ.get("D06_PORT", "8788"))), Handler)
    print(json.dumps({"ready":True,"port":server.server_port}), flush=True)
    server.serve_forever()

if __name__ == "__main__":
    main()
