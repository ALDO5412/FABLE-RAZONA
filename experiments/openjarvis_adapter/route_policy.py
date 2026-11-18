"""Explicit server-owned route policy for the isolated OpenJarvis gateway.

This module does not mount HTTP routes or enable institutional execution.
Policies are keyed by HTTP method and canonical route template, not client roles.
"""
from dataclasses import dataclass
from typing import Iterable, Mapping


class RoutePolicyError(PermissionError):
    """Request denied or route inventory invalid."""


@dataclass(frozen=True)
class RoutePolicy:
    method: str
    route: str
    operation: str

    def __post_init__(self):
        if self.method not in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
            raise ValueError("unsupported HTTP method")
        if not self.route.startswith("/") or "//" in self.route or "?" in self.route:
            raise ValueError("invalid canonical route")
        if not self.operation or not self.operation.strip():
            raise ValueError("operation required")


class RoutePolicyRegistry:
    """Immutable allowlist; unmatched method/route is denied."""

    def __init__(self, policies: Iterable[RoutePolicy]):
        indexed = {}
        for policy in policies:
            key = (policy.method, policy.route)
            if key in indexed:
                raise ValueError(f"duplicate route policy: {key!r}")
            indexed[key] = policy
        self._policies: Mapping[tuple[str, str], RoutePolicy] = indexed.copy()

    def require(self, method: str, route_template: str) -> RoutePolicy:
        """Use server-resolved route templates, NEVER a user-supplied path."""
        if not isinstance(method, str) or not isinstance(route_template, str):
            raise RoutePolicyError("invalid route context")
        policy = self._policies.get((method, route_template))
        if policy is None:
            raise RoutePolicyError("route not authorized")
        return policy

    def assert_complete(self, routes: Iterable[tuple[str, str]]) -> None:
        """Fail deployment validation for any missing or unregistered route."""
        inventory = set(routes)
        registered = set(self._policies)
        if inventory != registered:
            raise ValueError(
                f"route inventory mismatch: missing={sorted(inventory - registered)!r}; "
                f"unregistered={sorted(registered - inventory)!r}"
            )
