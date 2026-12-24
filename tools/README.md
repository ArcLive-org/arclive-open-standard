# Tools

Each tool is one Python file. `pip install -r tools/requirements.txt` once. Run them from the top of the repository.

| Command | What it does |
|---|---|
| `python tools/fits.py FILE.json ...` | Checks an Atlas, a brief or a claim against its schema |
| `python tools/check.py ATLAS.json` | The Reader checks on one Atlas (SPEC.md 12.1) |
| `python tools/parent_checks.py ATLAS.json PARENT.json` | The checks on an Atlas and the one it started from |
| `python tools/claim_checks.py CLAIM.json ATLAS.json` | The checks on a claim and the Atlas version it names |
| `python tools/claim_checks.py LATER.json ITS-ATLAS.json --before EARLIER.json ITS-ATLAS.json` | Also the checks on two entries of one claim |
| `python tools/covered_scenes.py CLAIM.json PINNED-ATLAS.json LATER-ATLAS.json` | Which scenes of a later version a consent covers, and which of them changed (7.7) |
| `python tools/fingerprint.py CASES.json` | The fingerprints of 3.4, from a file in the form of `vectors/fingerprint-vectors.in.json` |
| `python tools/atlas_omc.py to-omc ATLAS.json` | An Atlas in OMC form |
| `python tools/test_all.py` | Every test in this repository |

Try them on the examples:

```
python tools/claim_checks.py examples/night-shift.consent.json examples/night-shift.atlas.json
python tools/covered_scenes.py examples/night-shift.consent.json examples/night-shift.atlas.json examples/night-shift.2.atlas.json
```

**What no tool here does.** None verifies a seal. None works out an element's variants again from its facts and changes, which 12.1 says a Reader SHOULD do. None says whether a use is within a person's terms: a likeness registry makes that check, and holds the terms (7.7). And none can tell that an Atlas is right. An Atlas with no errors may still have missed something on the pages, so read it beside the script.
