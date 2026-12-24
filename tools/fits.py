"""Check documents against their JSON Schemas.

Usage:
    python tools/fits.py DOCUMENT.json [DOCUMENT.json ...]

Each file's `document` member says which schema it is checked against. A structure record and a proposal have no schema of
their own yet. Exit status is 1 if a document does not fit.
"""

import json
import os
import sys

from jsonschema import Draft202012Validator

SCHEMAS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "schema")
FOR = {"atlas": "atlas-0.2.schema.json", "claim": "claim-brief-0.2.schema.json", "brief": "claim-brief-0.2.schema.json"}


def fits(doc):
    """What keeps the document from fitting its schema, or None when there is no schema for its kind."""
    name = FOR.get(doc.get("document"))
    if not name:
        return None
    with open(os.path.join(SCHEMAS, name), encoding="utf-8") as f:
        return [f"{'.'.join(map(str, e.absolute_path)) or 'the document'}: {e.message}" for e in Draft202012Validator(json.load(f)).iter_errors(doc)]


def main(paths):
    if not paths:
        print(__doc__)
        return 2
    bad = 0
    for p in paths:
        with open(p, encoding="utf-8") as f:
            doc = json.load(f)
        found = fits(doc)
        print(f"{p}: " + (f"no schema for a document of kind {doc.get('document')!r}" if found is None else f"{len(found)} thing(s) do not fit" if found else "fits its schema"))
        for e in (found or [])[:20]:
            print("  ", e[:300])
        bad += found is None or bool(found)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
