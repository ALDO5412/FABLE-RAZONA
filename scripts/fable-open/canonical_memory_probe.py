import base64
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from hashlib import sha256


REQUIRED = (
    "CANONICAL_PROBE_MODE",
    "CANONICAL_PROBE_CASE_ID",
    "CANONICAL_PROBE_STATE_ID",
    "CANONICAL_WORKER_NAME",
    "D06_SIGNING_KEY",
    "GITHUB_RUN_ID",
)


def fail(code: str) -> None:
    raise RuntimeError(code)


def assert_true(condition: bool, code: str) -> None:
    if not condition:
        fail(code)


def canonical(value) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def read_json(response, limit=1_048_576):
    raw = response.read(limit + 1)
    assert_true(len(raw) <= limit, "RESPONSE_LIMIT")
    if not raw:
        return {}
    return json.loads(raw.decode("utf-8"))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


OPENER = urllib.request.build_opener(NoRedirect())


def http_json(url: str, method="GET", headers=None, body=None, timeout=15):
    request = urllib.request.Request(url, method=method, headers=headers or {}, data=body)
    with OPENER.open(request, timeout=timeout) as response:
        payload = read_json(response)
        return response.status, payload


def parse_jwt(token: str):
    parts = token.split(".")
    assert_true(len(parts) == 3, "MALFORMED_ACCESS_JWT")
    claims_raw = base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4))
    claims = json.loads(claims_raw.decode("utf-8"))
    assert_true(isinstance(claims.get("sub"), str) and claims["sub"], "ACCESS_JWT_SUB_MISSING")
    return claims


def normalize_origin(value: str | None):
    if not value:
        return None
    parsed = urllib.parse.urlsplit(value)
    assert_true(parsed.scheme == "https", "CANONICAL_ORIGIN_PROTOCOL_INVALID")
    assert_true(not parsed.username and not parsed.password and not parsed.query and not parsed.fragment, "CANONICAL_ORIGIN_SHAPE_INVALID")
    path = parsed.path.rstrip("/")
    assert_true(path in ("", "/"), "CANONICAL_ORIGIN_SHAPE_INVALID")
    return f"{parsed.scheme}://{parsed.netloc}"


def worker_route_candidates(worker_name: str, configured_origin: str | None):
    candidates = []
    seen = set()

    def add(origin: str):
        if origin not in seen:
            seen.add(origin)
            candidates.append(origin)

    if configured_origin:
        add(configured_origin)
    staging = "fable-razona-staging.aldofloresp.workers.dev"
    add(f"https://{staging}")
    suffix = ".".join(staging.split(".")[1:])
    add(f"https://{worker_name}.{suffix}")
    add(f"https://{worker_name}.workers.dev")
    return candidates


def resolve_origin(worker_name: str, configured_origin: str | None, probe_headers: dict):
    for origin in worker_route_candidates(worker_name, configured_origin):
        try:
            status, body = http_json(
                f"{origin}/healthz",
                method="GET",
                headers=probe_headers,
                timeout=10,
            )
        except Exception:
            continue
        if status >= 400:
            continue
        if body.get("ok") is True and body.get("readyForCases") is False:
            return origin
    fail("CANONICAL_WORKER_UNREACHABLE")


def get_identity_via_service_token(origin: str, env: dict):
    if not env.get("ACCESS_CLIENT_ID") or not env.get("ACCESS_CLIENT_SECRET"):
        return None
    headers = {
        "CF-Access-Client-Id": env["ACCESS_CLIENT_ID"],
        "CF-Access-Client-Secret": env["ACCESS_CLIENT_SECRET"],
    }
    try:
        status, body = http_json(
            f"{origin}/cdn-cgi/access/get-identity",
            method="GET",
            headers=headers,
            timeout=10,
        )
    except Exception:
        return None
    if status >= 400:
        return None
    source = body.get("identity", body)
    principal_sub = source.get("sub") or source.get("user_uuid") or source.get("id") or source.get("uuid")
    if not isinstance(principal_sub, str) or not principal_sub:
        return None
    jwt = body.get("token") or body.get("jwt") or source.get("token") or source.get("jwt")
    return {
        "principal_sub": principal_sub,
        "jwt": jwt if isinstance(jwt, str) and jwt else None,
    }


def resolve_auth(origin: str, env: dict):
    jwt = env.get("STAGING_ACCESS_JWT")
    if jwt:
        try:
            claims = parse_jwt(jwt)
            if isinstance(claims.get("exp"), (int, float)) and claims["exp"] > int(time.time()) + 60:
                return {"principal_sub": claims["sub"], "jwt": jwt}
        except Exception:
            pass
    fallback = get_identity_via_service_token(origin, env)
    assert_true(bool(fallback and fallback.get("principal_sub")), "ACCESS_IDENTITY_UNAVAILABLE")
    return fallback


def build_probe_headers(env: dict):
    headers = {}
    jwt = env.get("STAGING_ACCESS_JWT")
    if jwt:
        try:
            claims = parse_jwt(jwt)
            if isinstance(claims.get("exp"), (int, float)) and claims["exp"] > int(time.time()) + 60:
                headers["cf-access-jwt-assertion"] = jwt
        except Exception:
            pass
    if env.get("ACCESS_CLIENT_ID") and env.get("ACCESS_CLIENT_SECRET"):
        headers["CF-Access-Client-Id"] = env["ACCESS_CLIENT_ID"]
        headers["CF-Access-Client-Secret"] = env["ACCESS_CLIENT_SECRET"]
    return headers


def issue_d06_token(request_data: dict, env: dict):
    process = subprocess.run(
        ["node", "scripts/issue_d06.js"],
        input=json.dumps(request_data, separators=(",", ":")).encode("utf-8"),
        capture_output=True,
        check=False,
        env={**os.environ, "D06_SIGNING_KEY": env["D06_SIGNING_KEY"]},
    )
    if process.returncode != 0:
        fail("D06_ISSUE_FAILED")
    try:
        return json.loads(process.stdout.decode("utf-8"))
    except Exception:
        fail("D06_ISSUE_FAILED")


def sign_and_fetch(url: str, method: str, permissions: list[str], env: dict, auth: dict, mode: str, run_id: str, case_id: str, state_id: str, body_bytes: bytes | None):
    path = urllib.parse.urlsplit(url).path
    output = {
        "mode": mode,
        "run_id": run_id,
        "method": method,
        "path": path,
        "case_id": case_id,
        "state_id": state_id,
    }
    envelope = {
        "case_id": case_id,
        "action_type": "ANALISIS",
        "release_status": "CANDIDATE",
        "product_hash": "a" * 64,
        "output": output,
        "output_sha256": sha256(canonical(output).encode("utf-8")).hexdigest(),
        "legal_citations": [],
    }

    request_headers = {}
    if body_bytes is not None:
        request_headers["content-type"] = "application/json"

    token = issue_d06_token(
        {
            "url": url,
            "method": method,
            "headers": request_headers,
            "body_base64": base64.b64encode(body_bytes).decode("ascii") if body_bytes is not None else None,
            "principal_sub": auth["principal_sub"],
            "envelope": envelope,
            "memory_grant": {
                "principal_sub": auth["principal_sub"],
                "case_id": case_id,
                "permissions": permissions,
            },
        },
        env,
    )

    headers = dict(request_headers)
    if auth.get("jwt"):
        headers["cf-access-jwt-assertion"] = auth["jwt"]
    if env.get("ACCESS_CLIENT_ID") and env.get("ACCESS_CLIENT_SECRET"):
        headers["CF-Access-Client-Id"] = env["ACCESS_CLIENT_ID"]
        headers["CF-Access-Client-Secret"] = env["ACCESS_CLIENT_SECRET"]
    headers["x-fable-verification"] = json.dumps(token, separators=(",", ":"))

    request = urllib.request.Request(url, method=method, data=body_bytes, headers=headers)
    try:
        with OPENER.open(request, timeout=15) as response:
            payload = read_json(response)
            return response.status, payload
    except urllib.error.HTTPError as error:
        payload = {}
        try:
            payload = read_json(error)
        except Exception:
            pass
        return error.code, payload


def read_current(memory_url: str, env: dict, auth: dict, mode: str, run_id: str, case_id: str, state_id: str):
    status, payload = sign_and_fetch(
        memory_url,
        "GET",
        ["MEMORY_READ"],
        env,
        auth,
        mode,
        run_id,
        case_id,
        state_id,
        None,
    )
    if status == 404:
        return None
    assert_true(status < 400 and payload.get("ok") is True, f"READ_FAILED_{status}")
    assert_true(isinstance(payload.get("value"), str), "READ_VALUE_INVALID")
    receipt = payload.get("receipt", {})
    assert_true(isinstance(receipt.get("revision"), int), "READ_RECEIPT_INVALID")
    return payload


def main() -> None:
    env = dict(os.environ)
    for name in REQUIRED:
        assert_true(bool(env.get(name)), f"MISSING_{name}")

    mode = env["CANONICAL_PROBE_MODE"]
    assert_true(mode in ("write", "recover"), "INVALID_CANONICAL_PROBE_MODE")
    assert_true(bool(re.fullmatch(r"TEST-[A-Z0-9_-]{4,60}", env["CANONICAL_PROBE_CASE_ID"])), "INVALID_CASE_ID")
    assert_true(bool(re.fullmatch(r"TEST-[A-Z0-9_-]{4,60}", env["CANONICAL_PROBE_STATE_ID"])), "INVALID_STATE_ID")
    assert_true(bool(re.fullmatch(r"[a-z0-9][a-z0-9-]{1,62}", env["CANONICAL_WORKER_NAME"])), "INVALID_WORKER_NAME")
    assert_true(len(env["D06_SIGNING_KEY"].encode("utf-8")) >= 32, "INVALID_SIGNING_KEY")
    if mode == "recover":
        assert_true(bool(re.fullmatch(r"[0-9]{5,20}", env.get("CANONICAL_EXPECTED_PREVIOUS_RUN_ID", ""))), "MISSING_EXPECTED_PREVIOUS_RUN_ID")

    service_configured = bool(env.get("ACCESS_CLIENT_ID") or env.get("ACCESS_CLIENT_SECRET"))
    if service_configured:
        assert_true(bool(env.get("ACCESS_CLIENT_ID")) == bool(env.get("ACCESS_CLIENT_SECRET")), "ACCESS_SERVICE_TOKEN_INCOMPLETE")

    configured_origin = normalize_origin(env.get("CANONICAL_MEMORY_ORIGIN"))
    origin = resolve_origin(env["CANONICAL_WORKER_NAME"], configured_origin, build_probe_headers(env))
    auth = resolve_auth(origin, env)

    run_id = env["GITHUB_RUN_ID"]
    case_id = env["CANONICAL_PROBE_CASE_ID"]
    state_id = env["CANONICAL_PROBE_STATE_ID"]

    memory_url = f"{origin}/v2/memory?case_id={urllib.parse.quote(case_id, safe='')}&state_id={urllib.parse.quote(state_id, safe='')}"

    marker_regex = re.compile(r"^synthetic:CANONICAL RUN ([0-9]{5,20}) DIGEST ([a-f0-9]{24})$")

    if mode == "write":
        current = read_current(memory_url, env, auth, mode, run_id, case_id, state_id)
        expected_revision = current.get("receipt", {}).get("revision", 0) if current else 0
        digest = sha256(f"{case_id}:{state_id}:{run_id}:{time.time_ns()}".encode("utf-8")).hexdigest()[:24]
        value = f"synthetic:CANONICAL RUN {run_id} DIGEST {digest}"
        assert_true(bool(marker_regex.fullmatch(value)), "WRITE_VALUE_INVALID")
        operation_id = f"TEST-OP-CANONICAL-{run_id}"
        payload = {
            "case_id": case_id,
            "state_id": state_id,
            "operation_id": operation_id,
            "expected_revision": expected_revision,
            "value": value,
        }
        status, write_body = sign_and_fetch(
            f"{origin}/v2/memory",
            "POST",
            ["MEMORY_WRITE"],
            env,
            auth,
            mode,
            run_id,
            case_id,
            state_id,
            json.dumps(payload, separators=(",", ":")).encode("utf-8"),
        )
        assert_true(status < 400 and write_body.get("ok") is True, f"WRITE_FAILED_{status}")
        recovered = read_current(memory_url, env, auth, mode, run_id, case_id, state_id)
        assert_true(bool(recovered and recovered.get("value") == value), "WRITE_READBACK_MISMATCH")
        print(
            json.dumps(
                {
                    "probe": "canonical_memory_continuity",
                    "mode": mode,
                    "outcome": "PASS",
                    "origin": origin,
                    "case_id": case_id,
                    "state_id": state_id,
                    "run_id": run_id,
                    "operation_id": operation_id,
                    "expected_revision": expected_revision,
                    "persisted_revision": recovered["receipt"]["revision"],
                    "marker_value": value,
                },
                separators=(",", ":"),
            )
        )
        return

    recovered = read_current(memory_url, env, auth, mode, run_id, case_id, state_id)
    assert_true(bool(recovered), "RECOVER_NOT_FOUND")
    match = marker_regex.fullmatch(recovered["value"])
    assert_true(bool(match), "RECOVER_VALUE_FORMAT_INVALID")
    observed_previous_run = match.group(1)
    expected_previous_run = env["CANONICAL_EXPECTED_PREVIOUS_RUN_ID"]
    assert_true(observed_previous_run == expected_previous_run, "RECOVER_PREVIOUS_RUN_MISMATCH")
    print(
        json.dumps(
            {
                "probe": "canonical_memory_continuity",
                "mode": mode,
                "outcome": "PASS",
                "origin": origin,
                "case_id": case_id,
                "state_id": state_id,
                "run_id": run_id,
                "expected_previous_run_id": expected_previous_run,
                "recovered_previous_run_id": observed_previous_run,
                "recovered_digest": match.group(2),
                "persisted_revision": recovered["receipt"]["revision"],
                "marker_value": recovered["value"],
            },
            separators=(",", ":"),
        )
    )


if __name__ == "__main__":
    main()
