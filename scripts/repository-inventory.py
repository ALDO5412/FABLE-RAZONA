"""Offline inventory of Git-visible files and locked dependencies; no credentials read."""
import hashlib
import json
import subprocess
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = "docs/evidence/repair-20261028/inventory.json"


def main():
    names = subprocess.check_output(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"], cwd=ROOT
    ).decode().split("\0")
    files, duplicates = [], defaultdict(list)
    for name in sorted(set(names) - {"", OUTPUT}):
        path = ROOT / name
        if not path.is_file():
            continue
        data = path.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        files.append({"path": name, "bytes": len(data), "sha256": digest})
        duplicates[digest].append(name)
    lock = json.loads((ROOT / "package-lock.json").read_text())
    dependencies = [
        {"path": path, "version": item.get("version"), "dev": item.get("dev", False),
         "optional": item.get("optional", False), "integrity": item.get("integrity")}
        for path, item in sorted(lock["packages"].items()) if path
    ]
    report = {"schema_version": 1, "scope": "WORKTREE_FILE_INVENTORY_NOT_CERTIFICATION",
              "excludes": [OUTPUT, "Git-ignored/generated files", "Git history"],
              "file_count": len(files), "files": files, "locked_dependencies": dependencies,
              "identical_files": [v for v in duplicates.values() if len(v) > 1]}
    destination = ROOT / OUTPUT
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(f"Inventory: {len(files)} files, {len(dependencies)} locked dependency entries")


if __name__ == "__main__":
    main()
