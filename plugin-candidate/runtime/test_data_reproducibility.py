"""Exact and ambient-context-independent DATA cases for the existing adapter."""
import unittest
from decimal import Decimal, Inexact, ROUND_DOWN, ROUND_UP, localcontext

from fable_runtime.core import GateError
from fable_runtime.data import calculate


class DataReproducibilityTests(unittest.TestCase):
    def test_ratio_not_affected_by_ambient_rounding_or_traps(self):
        expected = {"value": "0." + "3" * 256, "precision": 256}
        for rounding in (ROUND_UP, ROUND_DOWN):
            with localcontext() as ambient:
                ambient.prec = 2
                ambient.rounding = rounding
                ambient.traps[Inexact] = True
                self.assertEqual(calculate("ratio", ["1", "3"]), expected)

    def test_ratio_not_affected_by_ambient_exponent_range(self):
        with localcontext() as ambient:
            ambient.Emin, ambient.Emax = -9, 9
            self.assertEqual(calculate("ratio", ["1e20", "1"])["value"], "1E+20")

    def test_signed_adjustments_sum_preserves_decimal_scale(self):
        with localcontext() as ambient:
            ambient.prec = 2
            self.assertEqual(calculate("sum", ["12.34", "-2.09", "-0.25"])["value"], "10.00")

    def test_difference_keeps_net_amount_at_input_scale(self):
        self.assertEqual(calculate("difference", ["12.30", "1.25"])["value"], "11.05")

    def test_sum_refuses_unrepresentable_total_without_rounding_away_tail(self):
        tiny = "1." + "2" * 85 + "e-100"
        with self.assertRaisesRegex(GateError, "invalid numeric input"):
            calculate("sum", ["1e100", tiny])

    def test_difference_refuses_unrepresentable_total_without_rounding_away_tail(self):
        tiny = "1." + "2" * 85 + "e-100"
        with self.assertRaisesRegex(GateError, "invalid numeric input"):
            calculate("difference", ["1e100", tiny])

    def test_cancellation_is_exact_and_not_order_sensitive(self):
        tiny = "1." + "2" * 85 + "e-100"
        for operands in (["1e100", tiny, "-1e100"], ["1e100", "-1e100", tiny]):
            self.assertEqual(Decimal(calculate("sum", operands)["value"]), Decimal(tiny))

    def test_nonfinite_and_overrange_numbers_are_not_calculable(self):
        for val in ("NaN", "Infinity", "1e101"):
            with self.subTest(value=val), self.assertRaises(GateError) as caught:
                calculate("sum", [val])
            self.assertEqual(caught.exception.gate, "DATA_CALCULATION")

    def test_quality_distinguishes_numeric_and_text_rows(self):
        self.assertEqual(calculate("quality", [None, {"b": 1, "a": 2}, {"a": 2, "b": 1}, "1", 1]),
                         {"rows": 5, "missing": 1, "duplicate_values": 1})

    def test_failed_arithmetic_does_not_change_ambient_policy_or_flags(self):
        with localcontext() as ambient:
            ambient.prec = 7
            ambient.rounding = ROUND_UP
            initial_flags = ambient.flags.copy()
            with self.assertRaises(GateError):
                calculate("ratio", ["1", "0"])
            self.assertEqual(ambient.prec, 7)
            self.assertEqual(ambient.rounding, ROUND_UP)
            self.assertEqual(ambient.flags, initial_flags)
