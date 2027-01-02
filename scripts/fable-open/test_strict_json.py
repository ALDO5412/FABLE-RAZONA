import unittest

from strict_json import StrictJSONError, strict_loads


class StrictJSON(unittest.TestCase):
    def test_duplicate_key(self):
        with self.assertRaisesRegex(StrictJSONError, "DUPLICATE_JSON_KEY"):
            strict_loads('{"x":1,"x":2}')

    def test_escaped_duplicate_keys_and_nested_duplicates(self):
        for raw in (
            r'{"x":1,"\u0078":2}',
            '{"outer":{"x":1,"x":2}}',
        ):
            with self.subTest(raw=raw):
                with self.assertRaisesRegex(StrictJSONError, "DUPLICATE_JSON_KEY"):
                    strict_loads(raw)

    def test_nan(self):
        with self.assertRaisesRegex(StrictJSONError, "NON_FINITE_JSON_NUMBER"):
            strict_loads('{"x":NaN}')

    def test_infinity(self):
        with self.assertRaisesRegex(StrictJSONError, "NON_FINITE_JSON_NUMBER"):
            strict_loads('{"x":Infinity}')

    def test_valid(self):
        self.assertEqual(strict_loads('{"x":1,"y":[true]}'), {"x": 1, "y": [True]})

    def test_nested_json_is_rejected_before_recursion(self):
        raw = "[" * 100 + "0" + "]" * 100
        with self.assertRaisesRegex(StrictJSONError, "JSON_DEPTH_LIMIT"):
            strict_loads(raw)

    def test_brackets_inside_strings_do_not_count_as_nesting(self):
        self.assertEqual(strict_loads('{"text":"[[{{]]}}"}'), {"text": "[[{{]]}}"})

    def test_surrogates_are_rejected(self):
        with self.assertRaisesRegex(StrictJSONError, "INVALID_UNICODE"):
            strict_loads(r'{"x":"\ud800"}')

    def test_overflowing_numbers_rejected(self):
        for raw in ("1e999", "-1e999", '{"x":1e999}', "[1e400]", "[" + "9" * 400 + ".0]"):
            with self.subTest(raw=raw[:20]):
                with self.assertRaisesRegex(StrictJSONError, "NON_FINITE_JSON_NUMBER"):
                    strict_loads(raw)

    def test_finite_limits_preserved(self):
        self.assertEqual(strict_loads('[1e308,-1.5,0.0,12,"1e999"]'), [1e308, -1.5, 0.0, 12, "1e999"])

if __name__ == "__main__":
    unittest.main()
