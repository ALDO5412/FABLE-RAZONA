import json
from typing import Any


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


def strict_loads(raw: str) -> Any:
    if not isinstance(raw, str):
        raise StrictJSONError("JSON_TEXT_REQUIRED")
    return json.loads(
        raw,
        object_pairs_hook=_reject_duplicate_keys,
        parse_constant=_reject_constant,
    )
