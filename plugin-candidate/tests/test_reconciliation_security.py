import json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from test_adversarial_f01_f13 import env, sign, KEY, CASE
from fable_runtime.core import StateStore, FableGuard, GateError, sha256_bytes

class ReconciliationSecurity(unittest.TestCase):
 def test_actual_bytes_and_fresh_store_readback(self):
  with tempfile.TemporaryDirectory() as d:
   s=StateStore(d); r=s.write(CASE,{'case_id':CASE,'marker':'synthetic'},None,'op-1')
   self.assertEqual(r['persisted_file_sha256'],sha256_bytes(Path(r['file_id']).read_bytes()))
   self.assertEqual(StateStore(d).read(CASE)['marker'],'synthetic')
   self.assertTrue(StateStore(d).verify_receipt(r))
 def test_changed_retry_payload_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   s=StateStore(d); s.write(CASE,{'case_id':CASE,'marker':'A'},None,'op-1')
   with self.assertRaises(GateError) as c:s.write(CASE,{'case_id':CASE,'marker':'B'},None,'op-1')
   self.assertEqual(c.exception.gate,'IDEMPOTENCY')
 def test_forged_envelope_receipt_never_self_authorizes(self):
  e=env(final=True);e['save_receipt']={'receipt_origin':'FABLE_RUNTIME','status':'PASS_READBACK','case_id':CASE}
  with self.assertRaises(GateError) as c:FableGuard().validate_output(e)
  self.assertEqual(c.exception.gate,'PERSISTENCE')
 def test_readback_mismatch_blocks_receipt(self):
  with tempfile.TemporaryDirectory() as d:
   with patch.object(Path,'read_bytes',return_value=b'{}'):
    with self.assertRaises(GateError) as c:StateStore(d).write(CASE,{'case_id':CASE},None)
   self.assertEqual(c.exception.gate,'PERSISTENCE')
 def test_disk_tampering_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   s=StateStore(d);r=s.write(CASE,{'case_id':CASE},None)
   p=Path(r['file_id']);state=json.loads(p.read_text());state['tampered']=True;p.write_text(json.dumps(state))
   self.assertFalse(s.verify_receipt(r))
 def test_approval_cannot_move_to_another_state(self):
  e=sign(env(action='CARGOS'));e['state_id']='TEST-OTHER'
  with self.assertRaises(GateError) as c:FableGuard().validate_output(e,KEY)
  self.assertEqual(c.exception.gate,'HUMAN_GATE')
 def test_other_output_cannot_reuse_real_receipt(self):
  with tempfile.TemporaryDirectory() as d:
   e=env(final=True);s=StateStore(d)
   e['save_receipt']=s.write(CASE,{'case_id':CASE,'state_id':e['state_id'],'output_sha256':'a'*64},None)
   with self.assertRaises(GateError) as c:FableGuard(receipt_verifier=s.verify_receipt).validate_output(e)
   self.assertEqual(c.exception.gate,'PERSISTENCE')
