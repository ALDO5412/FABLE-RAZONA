import json
import urllib.request


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


OPENER = urllib.request.build_opener(NoRedirect())


def fail(code: str) -> None:
    raise RuntimeError(code)


def assert_true(condition: bool, code: str) -> None:
    if not condition:
        fail(code)


def require_env(env: dict, name: str) -> str:
    value = env.get(name, "")
    if not value:
        fail(f"MISSING_{name}")
    return value


def read_json(response, *, limit=1_048_576):
    raw = response.read(limit + 1)
    assert_true(len(raw) <= limit, "RESPONSE_LIMIT")
    if not raw:
        return {}
    return json.loads(raw.decode("utf-8"))


def http_json(url: str, *, method="GET", headers=None, body=None, timeout=15):
    request = urllib.request.Request(url, method=method, headers=headers or {}, data=body)
    with OPENER.open(request, timeout=timeout) as response:
        payload = read_json(response)
        return response.status, payload
