"""Run every test in this repository.

Usage:
    python tools/test_all.py [--omc PATH] [--no-kit]

    --omc PATH   a local copy of MovieLabs' OMC-JSON v2.8 schema. Without it the schema is downloaded from the MovieLabs
                 repository.
    --no-kit     leave out the kit's own tests, which need Node.js 22.18 or later

Requires: pip install -r tools/requirements.txt. The kit's tests install each part's packages with `npm ci` the first
time. Exit status is 1 if anything fails.
"""

import argparse
import copy
import glob
import json
import os
import shutil
import subprocess
import sys
import urllib.request

from jsonschema import Draft201909Validator, Draft202012Validator

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from atlas_omc import from_omc, to_omc  # noqa: E402
from check import check  # noqa: E402
from fingerprint import document as fingerprint  # noqa: E402
from parent_checks import check as check_parent  # noqa: E402

OMC_URL = "https://raw.githubusercontent.com/MovieLabs/OMC/main/OMC-JSON/OMC-JSON-v2.8.schema.json"
KIT = ["kit", "kit/count", "kit/convert"]
failures = []


def report(ok, label, detail=()):
    print(("PASS  " if ok else "FAIL  ") + label)
    if not ok:
        failures.append(label)
        for d in list(detail)[:5]:
            print("      ", str(d)[:300])


def load(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return json.load(f)


def run(label, *command, cwd=ROOT):
    """A test that is a program of its own. It passes when the program ends well."""
    p = subprocess.run(command, cwd=os.path.join(ROOT, cwd), capture_output=True, text=True)
    report(p.returncode == 0, label, [x for x in (p.stdout + p.stderr).splitlines() if "not ok" in x or "FAIL" in x or "rror" in x])
    return p


def atlas_tests(omc):
    schema, claims = load("schema/atlas-0.2.schema.json"), load("schema/claim-brief-0.2.schema.json")
    for s, name in ((schema, "Atlas"), (claims, "claim and brief")):
        Draft202012Validator.check_schema(s)
        report(True, f"the {name} schema is a valid JSON Schema")
    valid = lambda doc, s=schema: [f"{list(e.path)}: {e.message}" for e in Draft202012Validator(s).iter_errors(doc)]
    atlas, profile = load("examples/night-shift.atlas.json"), load("profiles/storyflow-anchor-beats.json")

    report(not valid(atlas), "the example Atlas fits the schema", valid(atlas))
    report(not check(atlas, [profile]), "the example Atlas passes the Reader checks", check(atlas, [profile]))
    for path in sorted(glob.glob(os.path.join(ROOT, "examples", "*.json"))):
        if not path.endswith("atlas.json"):
            found = valid(json.load(open(path, encoding="utf-8")), claims)
            report(not found, f"{os.path.basename(path)} fits the schema", found)

    def changed(f):
        doc = copy.deepcopy(atlas)
        f(doc)
        return doc

    by_kind = lambda doc, kind: next(e for e in doc["world"]["elements"] if e["kind"] == kind)

    # what the schema refuses
    def refuses(label, f):
        report(bool(valid(changed(f))), "the schema refuses " + label)
    refuses("a kind that names a department", lambda d: by_kind(d, "thing").update(kind="prop"))
    refuses("a subtype on an action", lambda d: by_kind(d, "action").update(subtype="stunt"))
    refuses("a reason beside the tag", lambda d: by_kind(d, "thing").update(essential_why="it is a clue"))
    refuses("essential with no word of who gave it", lambda d: by_kind(d, "action").pop("essential_by"))
    refuses("essential set to false", lambda d: by_kind(d, "thing").update(essential=False, essential_by="person"))
    refuses("a stated fact with no citation", lambda d: next(f for e in d["world"]["elements"] for f in e["facts"]).pop("cite"))
    refuses("an Atlas that does not say how far it goes", lambda d: d["work"].pop("depth"))

    # what the Reader checks catch
    def catches(n, label, f):
        found = check(changed(f), [profile])
        report(any(e.startswith(f"{n}:") for e in found), f"check {n} catches {label}", found)
    first = lambda d: d["world"]["elements"][0]
    catches(1, "an appearance that names nothing", lambda d: d["world"]["scenes"][0]["elements"].append({"element": "el:nobody"}))
    catches(2, "one identifier on two records", lambda d: d["world"]["elements"].append(copy.deepcopy(first(d))))
    catches(3, "a gap in told_order", lambda d: d["world"]["scenes"][-1].update(told_order=9))
    catches(4, "a heading whose place is a person", lambda d: d["world"]["scenes"][0]["heading"].update(place=by_kind(d, "character")["id"]))
    catches(5, "a kind that is not one of the nine", lambda d: by_kind(d, "thing").update(kind="stunt"))
    catches(6, "a condition that is not on the list", lambda d: next(v for e in d["world"]["elements"] for v in e.get("variants", []))["condition"].append("shiny"))
    catches(7, "a scene that lists another element's variant", lambda d: d["world"]["scenes"][0]["elements"][0].update(variants=[by_kind(d, "clothing")["variants"][0]["id"]]))
    catches(12, "a quote in an Atlas that says it has none", lambda d: d.update(citations="by-block"))
    catches(13, "an extension block that names no version", lambda d: first(d).update(extensions={"x-example": {}}))
    catches(14, "a member of something that is no group and no kind", lambda d: first(d).update(member_of=[by_kind(d, "thing")["id"]]))
    catches(17, "a count on a thing", lambda d: by_kind(d, "thing").update(count=2))
    catches(18, "facts past the depth", lambda d: d["work"].update(depth="inventory"))

    def forgotten(d):
        a = by_kind(d, "action")
        a.pop("essential"), a.pop("essential_by")
        d["work"]["made"]["elements"] = "rules"
    catches(19, "an action nobody found essential and nobody kept", forgotten)

    def caused(d, by="el:lights-fail", scene=None):
        """The lights fail in the scene of the first change, and the change names that as its cause."""
        change = d["world"]["changes"][0]
        d["world"]["elements"].append({"id": "el:lights-fail", "kind": "event", "names": ["the lights fail"], "essential": True, "essential_by": "person"})
        next(s for s in d["world"]["scenes"] if (s["id"] == change["origin"]) == (scene is None))["elements"].append({"element": "el:lights-fail"})
        change["cause"] = by
    event = changed(caused)
    report(not valid(event) and not check(event), "a change can name an event as its cause", valid(event) + check(event))
    action = changed(lambda d: d["world"]["changes"][0].update(cause=by_kind(d, "action")["id"]))
    report(not valid(action) and not check(action), "a change can name an action as its cause", valid(action) + check(action))
    catches(20, "a cause that is a thing", lambda d: caused(d, by=by_kind(d, "thing")["id"]))
    catches(20, "a cause that is not in the change's scene", lambda d: caused(d, scene="another"))
    old = changed(lambda d: [e.update(kind={"thing": "prop", "clothing": "wardrobe"}.get(e["kind"], e["kind"])) for e in d["world"]["elements"]])
    report(not check(old), "an Atlas made with the words prop and wardrobe is still read", check(old))

    record = lambda term: {"document": "structure", "id": "urn:uuid:0b5e6f4c-8d1a-4b6e-9c2f-3a7d1e5b9c41", "atlas": {"id": atlas["id"], "version": atlas["version"]}, "issuer": atlas["issuer"],
                           "marks": [{"profile": profile["profile"], "term": term, "kind": "point", "at": {"scene": atlas["world"]["scenes"][0]["id"], "line": 2}}]}
    report(not check(changed(lambda d: d.update(structures=[record("commitment")])), [profile]), "a structure record with a term of its profile passes")
    report(bool(check(changed(lambda d: d.update(structures=[record("rising-action")])), [profile])), "a term that is not in its profile is caught")

    # an Atlas and its parent
    child = changed(lambda d: d.update(version="2", parent={"id": atlas["id"], "version": "1", "fingerprint": fingerprint(atlas), "salt": "kept"}))
    report(check_parent(child, atlas) == ([], []), "a later Atlas that keeps every record passes the parent checks", check_parent(child, atlas)[0])
    lost = copy.deepcopy(child)
    lost["world"]["elements"].pop()
    report(any(e.startswith("2:") for e in check_parent(lost, atlas)[0]), "the parent checks catch an element that is gone")
    other = copy.deepcopy(child)
    by_kind(other, "thing")["kind"] = "clothing"
    report(any(e.startswith("3:") for e in check_parent(other, atlas)[0]), "the parent checks catch a changed kind with no correction")
    before = copy.deepcopy(old)
    renamed = copy.deepcopy(child)
    renamed["parent"]["fingerprint"] = fingerprint(before)
    report(check_parent(renamed, before)[0] == [], "the new word for an old kind is no correction", check_parent(renamed, before)[0])

    # OMC form and back
    omc_errors = lambda doc: [f"{list(e.path)}: {e.message}" for e in Draft201909Validator(omc).iter_errors(to_omc(doc))]
    def round_trip(label, doc):
        found = omc_errors(doc)
        report(not found and from_omc(json.loads(json.dumps(to_omc(doc)))) == doc, "to OMC and back, nothing lost: " + label, found)
    round_trip("the example Atlas", atlas)

    def every_kind(d):
        for i, (kind, extra) in enumerate((("sound", {"essential": True, "essential_by": "person"}), ("group", {"count": 6}), ("world-rule", {}), ("character", {"is_kind": True}),
                                           ("thing", {"subtype": "furnishing"}), ("thing", {"subtype": "greenery"}), ("event", {"essential": True, "essential_by": "person"}))):
            d["world"]["elements"].append({"id": f"el:extra-{i}", "kind": kind, "names": [{"text": f"extra {i}"}], **extra})
            d["world"]["scenes"][0]["elements"].append({"element": f"el:extra-{i}"})
        by_kind(d, "action")["is_kind"] = True
        first(d)["member_of"] = ["el:extra-1"]
    round_trip("a change with an event as its cause", event)
    everything = changed(every_kind)
    report(not valid(everything) and not check(everything), "an Atlas with every kind fits the schema and passes the checks", valid(everything) + check(everything))
    round_trip("every kind, a group with its member, and a name that is a record", everything)
    production = ("narrativeSoundEffect", "narrativeMakeup", "narrativeHair", "narrativeProsthetics", "SpecialAction", "NarrativeStyling")
    text = json.dumps([{k: v for k, v in e.items() if k != "customData"} for e in to_omc(everything)])
    report(not [w for w in production if w in text], "no OMC class that implies a technique is written")


def main(argv):
    ask = argparse.ArgumentParser(add_help=False)
    ask.add_argument("--omc")
    ask.add_argument("--no-kit", action="store_true")
    ask.add_argument("-h", "--help", action="store_true")
    options = ask.parse_args(argv)
    if options.help:
        print(__doc__)
        return 0
    text = open(options.omc, encoding="utf-8").read() if options.omc else urllib.request.urlopen(OMC_URL).read().decode("utf-8")

    print("The specification's own schemas, examples and tools")
    atlas_tests(json.loads(text))
    vectors = subprocess.run([sys.executable, "-I", "tools/fingerprint.py", "vectors/fingerprint-vectors.in.json"], cwd=ROOT, capture_output=True, text=True).stdout
    report(json.loads(vectors or "0") == load("vectors/fingerprint-vectors.json"), "the fingerprint vectors, in Python")
    run("which scenes of a new version a consent covers (7.7)", sys.executable, "tools/covered_scenes.py")
    node = shutil.which("node")
    if node:
        out = subprocess.run([node, "tools/fingerprint.mjs", "vectors/fingerprint-vectors.in.json"], cwd=ROOT, capture_output=True, text=True).stdout
        report(json.loads(out or "0") == load("vectors/fingerprint-vectors.json"), "the fingerprint vectors, in JavaScript")

    if options.no_kit:
        print("\nThe kit's tests were left out.")
    elif not node:
        report(False, "the kit's tests need Node.js 22.18 or later (use --no-kit to leave them out)")
    else:
        print("\nThe kit")
        for part in KIT:
            if not os.path.isdir(os.path.join(ROOT, part, "node_modules")):
                run(f"{part}: install", "npm", "ci", "--no-audit", "--no-fund", cwd=part)
        for part in KIT:
            run(f"{part}: types", "npm", "run", "check", cwd=part)
            p = run(f"{part}: tests", "npm", "test", cwd=part)
            print("      ", " ".join(x.split()[-1] + " " + x.split()[-2] for x in p.stdout.splitlines() if x.startswith(("# pass", "# fail", "ℹ pass", "ℹ fail"))))

    print(f"\n{len(failures)} failure(s)")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
