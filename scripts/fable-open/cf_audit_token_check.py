import json
import os
import urllib.error
import urllib.request

from probe_utils import fail, require_env, read_json, OPENER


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
        with OPENER.open(request, timeout=15) as response:
            body = read_json(response, limit=2_097_152)
    except urllib.error.HTTPError as error:
        fail(f"CF_API_HTTP_{error.code}")
    if body.get("success") is not True:
        fail("CF_API_SUCCESS_FALSE")
    return body.get("result")


def main() -> None:
    env = dict(os.environ)
    token = require_env(env, "CF_AUDIT_TOKEN")
    account = require_env(env, "CF_ACCOUNT_ID")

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
