import unittest
from quiebra_logic import construct_logic
from mediator import Rejected
SRC=b'''def evaluate_finances(data):
    """Compute."""
    keys = {"a"}
    if type(data) is not dict: raise ValueError
    if set(data) != keys: raise ValueError
    net = max(0, data["a"])
    return {"moneda":"CLP", "neto_estimado":net, "brecha_pasivo":0, "cobertura_maxima_ppm":0}
def auth():
    return False
'''
class Logic(unittest.TestCase):
    def test_multiline(self):
        x='    amount = data["a"]\n    net = max(0, amount)'
        _,r,n=construct_logic(SRC,6,6,x,1,7);self.assertIn(b"amount",r);self.assertEqual(n,"evaluate_finances")
    def test_guard(self):
        with self.assertRaises(Rejected):construct_logic(SRC,4,4,"    pass",1,7)
    def test_import(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,"    import os\n    net = 0",1,7)
    def test_io(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,'    net = open("secret").read()',1,7)
    def test_other(self):
        with self.assertRaises(Rejected):construct_logic(SRC,9,9,"    return True",8,9)
    def test_extra_return(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,"    if data: return 1\n    net = 0",1,7)
    def test_keys(self):
        with self.assertRaises(Rejected):construct_logic(SRC,7,7,'    return {"moneda":"CLP"}',1,7)
    def test_outside(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,"    net = 0\nREADY = True",1,7)
    def test_unicode_control(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,"    net = max(0, data['a'])\u202e",1,7)
if __name__=="__main__":unittest.main()
