import json
import os
import urllib.error
import urllib.request


def fail(code: str) -> None:
    raise RuntimeError(code)


def require_env(name: str) -> str:
    value = os.environ.get(name, "")
    if not value:
        fail(f"MISSING_{name}")
    return value


def cf_api(path: str, token: str):
    request = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4{path}",
        method="GET",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            body = json.loads(response.read(2_097_152))
    except urllib.error.HTTPError as error:
        fail(f"CF_API_HTTP_{error.code}")
    if body.get("success") is not True:
        fail("CF_API_SUCCESS_FALSE")
    return body.get("result")


def main() -> None:
    token = require_env("CF_AUDIT_TOKEN")
    account = require_env("CF_ACCOUNT_ID")

    token_info = cf_api("/user/tokens/verify", token)
    if token_info.get("status") != "active":
        fail("CF_AUDIT_TOKEN_INACTIVE")

    cf_api(f"/accounts/{account}/workers/scripts", token)
    cf_api(f"/accounts/{account}/workers/scripts/fable-memory-v2-canonical/settings", token)
    cf_api(f"/accounts/{account}/d1/database", token)

    print(
        json.dumps(
            {
                "check": "CF_AUDIT_TOKEN_CAPABILITY_PASS",
                "scope": "workers_settings_and_d1_inventory",
            },
            separators=(",", ":"),
        )
    )


if __name__ == "__main__":
    main()
