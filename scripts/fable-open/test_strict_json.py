import unittest

from strict_json import StrictJSONError, strict_loads


class StrictJSON(unittest.TestCase):
    def test_duplicate_key(self):
        with self.assertRaisesRegex(StrictJSONError, "DUPLICATE_JSON_KEY"):
            strict_loads('{"x":1,"x":2}')

    def test_nan(self):
        with self.assertRaisesRegex(StrictJSONError, "NON_FINITE_JSON_NUMBER"):
            strict_loads('{"x":NaN}')

    def test_infinity(self):
        with self.assertRaisesRegex(StrictJSONError, "NON_FINITE_JSON_NUMBER"):
            strict_loads('{"x":Infinity}')

    def test_valid(self):
        self.assertEqual(strict_loads('{"x":1,"y":[true]}'), {"x": 1, "y": [True]})


if __name__ == "__main__":
    unittest.main()
