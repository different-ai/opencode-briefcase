"""Read only the MIT-licensed table of authored probes. No source code execution."""
import ast
import hashlib
import json
from pathlib import Path
import sys

SHA256 = "9d4d55ed38c3f6dc92b0e1de6109e4e7c7bc2dc4b570b7c15cf0242a00c7befa"


def load(path):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != SHA256:
        raise ValueError("Unexpected table. See the pinned COMPINT source in README.md.")
    tree = ast.parse(raw)
    table, = (x for x in tree.body if isinstance(x, ast.AnnAssign) and x.target.id == "SCS")
    rules = ast.literal_eval(table.value)
    assert [x["id"] for x in rules] == list(range(1, 16))
    return rules


if __name__ == "__main__":
    print(json.dumps(load(sys.argv[1]), ensure_ascii=False, separators=(",", ":")))
