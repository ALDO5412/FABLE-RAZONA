import argparse,json,os,sys
from pathlib import Path
from .core import FableGuard,GateError,Policy

def main():
 ap=argparse.ArgumentParser();ap.add_argument("envelope");ap.add_argument("--receipt",required=True);ap.add_argument("--policy",default=str(Path(__file__).parents[1]/"policy.json"));args=ap.parse_args()
 env=json.loads(Path(args.envelope).read_text());key=os.environ.get("FABLE_REVIEWER_KEY"); guard=FableGuard(Policy.from_json(args.policy))
 try:r=guard.validate_output(env,key.encode() if key else None)
 except GateError as e:Path(args.receipt).write_text(json.dumps({"status":"BLOCKED","gate":e.gate,"message":e.message,"policy_version":guard.policy.policy_version},ensure_ascii=False,indent=2));return 2
 Path(args.receipt).write_text(json.dumps(r,ensure_ascii=False,indent=2));return 0
if __name__=="__main__":sys.exit(main())

