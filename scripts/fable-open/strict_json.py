import json
import math
from typing import Any

MAX_JSON_DEPTH = 64


class StrictJSONError(ValueError):
    pass


def _reject_duplicate_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise StrictJSONError("DUPLICATE_JSON_KEY")
        result[key] = value
    return result


def _reject_constant(value):
    raise StrictJSONError("NON_FINITE_JSON_NUMBER")


def _finite_float(value):
    number = float(value)
    if not math.isfinite(number):
        raise StrictJSONError("NON_FINITE_JSON_NUMBER")
    return number


def _check_depth(raw: str) -> None:
    depth = 0
    in_string = False
    escaped = False
    for char in raw:
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
        elif char == '"':
            in_string = True
        elif char in "[{":
            depth += 1
            if depth > MAX_JSON_DEPTH:
                raise StrictJSONError("JSON_DEPTH_LIMIT")
        elif char in "]}":
            depth -= 1
            if depth < 0:
                raise StrictJSONError("INVALID_JSON")


def _reject_surrogates(value: Any) -> None:
    pending = [value]
    while pending:
        current = pending.pop()
        if isinstance(current, str):
            if any(0xD800 <= ord(char) <= 0xDFFF for char in current):
                raise StrictJSONError("INVALID_UNICODE")
        elif isinstance(current, list):
            pending.extend(current)
        elif isinstance(current, dict):
            pending.extend(current.keys())
            pending.extend(current.values())


def strict_loads(raw: str) -> Any:
    if type(raw) is not str:
        raise StrictJSONError("JSON_TEXT_REQUIRED")
    try:
        raw.encode("utf-8", "strict")
    except UnicodeEncodeError:
        raise StrictJSONError("INVALID_UNICODE") from None
    _check_depth(raw)
    try:
        parsed = json.loads(
            raw,
            object_pairs_hook=_reject_duplicate_keys,
            parse_constant=_reject_constant,
            parse_float=_finite_float,
        )
    except RecursionError:
        raise StrictJSONError("JSON_DEPTH_LIMIT") from None
    _reject_surrogates(parsed)
    return parsed
