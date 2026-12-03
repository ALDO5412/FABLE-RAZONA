"""Private, test-only Python Worker transport for the canonical D06 verifier."""
import hmac
import json
import re
from urllib.parse import urlsplit

from workers import Response, WorkerEntrypoint
from fable_runtime._d06_policy import POLICY_BYTES
from fable_runtime.mediation import verify_configured

MAX_BODY = 524_288
FIELDS = {"request_sha256", "principal_sub", "nonce", "policy_version",
          "policy_sha256", "verifier_version"}


def reply(status, result=None):
    return Response(
        json.dumps({"status": "FAIL"} if result is None else result, separators=(",", ":")),
        status=status,
        headers={"content-type": "application/json", "cache-control": "no-store"},
    )


async def bounded_read(request):
    # The Python SDK Request wraps the native Request. The native stream lets us
    # bound bytes before decoding even when Content-Length is absent.
    native = getattr(request, "js_object", request)
    reader = native.body.getReader()
    data = bytearray()
    try:
        while True:
            part = await reader.read()
            if part.done:
                break
            if len(data) + int(part.value.byteLength) > MAX_BODY:
                await reader.cancel()
                raise ValueError("body limit")
            data.extend(part.value.to_py())
    finally:
        reader.releaseLock()
    return data


class Default(WorkerEntrypoint):
    async def fetch(self, request):
        try:
            url = urlsplit(str(request.url))
            if url.hostname != "d06.internal" or url.path != "/verify" or url.query:
                return reply(404)
            if request.method != "POST":
                return reply(405)
            secret = getattr(self.env, "D06_BRIDGE_TOKEN", None)
            signing_key = getattr(self.env, "D06_SIGNING_KEY", None)
            if (not isinstance(secret, str) or len(secret.encode()) < 32 or
                    not isinstance(signing_key, str) or len(signing_key.encode()) < 32):
                return reply(503)
            authorization = request.headers.get("authorization")
            if not isinstance(authorization, str) or not hmac.compare_digest(
                authorization.encode(), ("Bearer " + secret).encode()
            ):
                return reply(401)
            body = json.loads(await bounded_read(request))
            if (not isinstance(body, dict) or set(body) != FIELDS | {"token"}
                    or not isinstance(body["token"], str)
                    or not 0 < len(body["token"]) <= 262144
                    or any(not isinstance(body[k], str) or not 0 < len(body[k]) <= 256 for k in FIELDS)
                    or re.fullmatch(r"[0-9a-f]{64}", body["request_sha256"]) is None):
                return reply(403)
            result = verify_configured(
                body, lambda key: getattr(self.env, key, None), policy_bytes=POLICY_BYTES
            )
            return reply(200, result) if result["status"] == "PASS" else reply(403)
        except Exception:
            return reply(403)
