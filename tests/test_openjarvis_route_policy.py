import unittest

from experiments.openjarvis_adapter.route_policy import (
    RoutePolicy, RoutePolicyError, RoutePolicyRegistry,
)


class RoutePolicyTests(unittest.TestCase):
    def setUp(self):
        self.registry = RoutePolicyRegistry([
            RoutePolicy("POST", "/v1/chat/completions", "synthetic.preview"),
            RoutePolicy("GET", "/v1/models", "synthetic.models.read"),
        ])

    def test_explicit_policy(self):
        self.assertEqual(
            self.registry.require("POST", "/v1/chat/completions").operation,
            "synthetic.preview",
        )

    def test_unknown_route_and_method_denied(self):
        for method, route in [
            ("GET", "/v1/chat/completions"),
            ("POST", "/api/config"),
            ("OPTIONS", "/v1/models"),
            ("GET", "/metrics"),
        ]:
            with self.subTest(method=method, route=route):
                with self.assertRaises(RoutePolicyError):
                    self.registry.require(method, route)

    def test_duplicate_policy_rejected(self):
        with self.assertRaises(ValueError):
            RoutePolicyRegistry([
                RoutePolicy("GET", "/health", "read"),
                RoutePolicy("GET", "/health", "read"),
            ])

    def test_inventory_requires_exact_match(self):
        self.registry.assert_complete([
            ("POST", "/v1/chat/completions"), ("GET", "/v1/models")
        ])
        with self.assertRaises(ValueError):
            self.registry.assert_complete([("POST", "/v1/chat/completions")])
        with self.assertRaises(ValueError):
            self.registry.assert_complete([
                ("POST", "/v1/chat/completions"),
                ("GET", "/v1/models"),
                ("GET", "/docs"),
            ])

    def test_invalid_policy_rejected(self):
        for method, route, operation in [
            ("OPTIONS", "/v1/models", "read"),
            ("GET", "v1/models", "read"),
            ("GET", "/v1//models", "read"),
            ("GET", "/v1/models", ""),
        ]:
            with self.assertRaises(ValueError):
                RoutePolicy(method, route, operation)


if __name__ == "__main__":
    unittest.main()
