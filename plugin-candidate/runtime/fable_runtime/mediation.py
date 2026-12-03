"""Trusted D06 adapter. No issuing endpoint; no Drive credentials or case writes.

Run python -m fable_runtime.mediation for a single JSON stdin/stdout exchange.
An internal service can call verify() and expose the /verify contract to the
Worker binding. Signing and reviewer keys belong to the trusted host only.
"""
import hashlib
import hmac
import json
import os
import sys
import time
import sqlite3
import re
from pathlib import Path
from .core import FableGuard, Policy, verify_hmac

POLICY_PATH = Path(__file__).resolve().parents[1] / "policy.json"
VERIFIER_VERSION = "d06-2"

def consume_nonce(principal, nonce, expires_at):
    # Atomic across threads/processes sharing the configured local persistent database.
    path = os.environ.get("D06_NONCE_DB", "/tmp/fable-d06-nonces.sqlite3")
    if not os.path.isabs(path):
        raise ValueError("absolute nonce database required")
    with sqlite3.connect(path, timeout=2) as db:
        db.execute("CREATE TABLE IF NOT EXISTS nonces (id TEXT PRIMARY KEY, expires REAL NOT NULL)")
        db.execute("BEGIN IMMEDIATE")
        now = time.time()
        db.execute("DELETE FROM nonces WHERE expires < ?", (now,))
        identity = hashlib.sha256((principal + "\\0" + nonce).encode()).hexdigest()
        db.execute("INSERT INTO nonces(id,expires) VALUES(?,?)", (identity, expires_at))
        db.commit()

def verify(message, signing_key, reviewer_key=None, receipt_verifier=None):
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
        previous = os.environ.get("D06_SIGNING_KEY_PREVIOUS", "").encode()
        keys = [signing_key]
        if previous:
            if len(previous) < 32:
                raise ValueError("invalid previous key")
            keys.append(previous)
        valid = [verify_hmac(payload, token["signature"], key) for key in keys]
        if not any(valid):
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
        if not isinstance(payload.get("attestation_nonce"), str) or not re.fullmatch(r"[A-Za-z0-9_-]{16,128}", payload["attestation_nonce"]):
            raise ValueError("signed nonce required")
        # Execute the existing verifier on every request; a signed PASS alone is insufficient.
        result = FableGuard(policy, receipt_verifier).validate_output(payload["envelope"], reviewer_key)
        if result["status"] != "PASS":
            raise ValueError("verifier denied")
        consume_nonce(payload["principal_sub"], payload["attestation_nonce"], payload["expires_at"])
        return {"status":"PASS", **{key:message[key] for key in (
            "request_sha256", "principal_sub", "nonce", "policy_version", "policy_sha256", "verifier_version")}}
    except Exception:
        # Never disclose envelopes, signatures, provider errors or key material.
        return {"status":"FAIL"}

def main():
    if sys.argv[1:] == ["--serve"]:
        serve()
        return
    try:
        raw = sys.stdin.buffer.read(1048577)
        if len(raw) > 1048576:
            raise ValueError("input too large")
        result = verify(json.loads(raw), os.environ.get("D06_SIGNING_KEY", "").encode(),
                        os.environ.get("D06_REVIEWER_KEY", "").encode() or None)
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
                result = verify(json.loads(self.rfile.read(length)),
                    os.environ.get("D06_SIGNING_KEY", "").encode(),
                    os.environ.get("D06_REVIEWER_KEY", "").encode() or None)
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
