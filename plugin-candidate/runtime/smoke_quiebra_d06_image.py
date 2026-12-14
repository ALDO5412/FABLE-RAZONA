"""Black-box admission contract for the isolated real Python host.

An authenticated denial is expected without an independent legal provider.
This does not emulate that provider or count as substantive legal approval.
"""
import json
import os
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fable_runtime import mediation
from fable_runtime.core import canonical, sha256_bytes
from test_quiebra import fixture, CASE, sign

BASE = "http://127.0.0.1:18788"


def send(path, message=None, credential=None):
    headers = {"Content-Type": "application/json"}
    if credential is not None:
        headers["Authorization"] = "Bearer " + credential
    req = Request(BASE + path, data=None if message is None else json.dumps(message).encode(), headers=headers)
    try:
        with urlopen(req, timeout=3) as response:
            return response.status, response.read()
    except HTTPError as response:
        return response.code, response.read()


def main():
    for _ in range(25):
        try:
            assert send("/healthz")[0] == 200
            break
        except (URLError, ConnectionError):
            time.sleep(0.2)
    else:
        raise AssertionError("D06 host did not become ready")
    envelope = fixture("FINANZAS")
    policy = mediation.POLICY_PATH
    now = time.time()
    ctx = dict(request_sha256=sha256_bytes(canonical(envelope)), principal_sub="quiebra-image-ci",
               policy_version=mediation.Policy.from_json(policy).policy_version,
               policy_sha256=sha256_bytes(policy.read_bytes()), verifier_version=mediation.VERIFIER_VERSION)
    grant = dict(case_id=CASE, permissions=["LEGAL_VALIDATE"], issued_at=now, expires_at=now+25)
    payload = dict(ctx, envelope=envelope, issued_at=now, expires_at=now+25, memory_authorization=grant)
    message = dict(ctx, nonce="quiebra-image-test",
                   token=json.dumps(dict(payload=payload, signature=sign(payload, os.environ["D06_SIGNING_KEY"].encode()))))
    assert send("/verify", message)[0] == 401, "unexpected anonymous response"
    code, raw = send("/verify", message, os.environ["D06_TRANSPORT_TOKEN"])
    assert code == 200, "authenticated envelope rejected at transport"
    result = json.loads(raw)
    assert result["status"] == "PASS", "transport admission did not pass"
    assert all(result[key] == message[key] for key in (*ctx, "nonce")), "response context changed"
    assert result["memory_authorization"] == grant, "legal validation scope changed"
    assert result["legal_decision"] == dict(
        outcome="FAIL", envelope_sha256=sha256_bytes(canonical(envelope)),
        output_sha256=sha256_bytes(canonical(envelope["output"])),
        sources_sha256=sha256_bytes(canonical(envelope["legal_citations"]))
    ), "unreviewed content did not fail closed"
    print("IMAGE_HEALTH=200 ANONYMOUS=401 AUTHENTICATED_TRANSPORT=200 LEGAL_WITHOUT_PROVIDER=FAIL")
    print("SUBSTANTIVE_LEGAL_ACCEPTANCE=NOT_TESTED REMOTE_RENDER=NOT_TESTED")


if __name__ == "__main__":
    main()
