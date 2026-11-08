#!/usr/bin/env python3
"""Verify approved reference files after copying this overlay into a repository."""
import argparse
import hashlib
import json
from pathlib import Path

here = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--repo", type=Path, default=here.parents[2])
args = parser.parse_args()
manifest = json.loads((here / "asset-manifest.json").read_text())
for relative, expected in manifest["files"].items():
    path = args.repo / relative
    assert path.is_file(), f"Missing reference file: {relative}"
    assert hashlib.sha256(path.read_bytes()).hexdigest() == expected, f"Changed reference file: {relative}"
print(json.dumps({"referenceIntegrity": "pass", "files": len(manifest["files"]),
                  "applicationIntegrationTested": False}))
