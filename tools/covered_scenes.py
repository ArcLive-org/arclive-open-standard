"""SPEC.md 7.7: which scenes of a new Atlas version are in a consent's scope,
and which of them changed.

It reads fingerprints and the Atlas's own records only. It never sees a line of the script.
It does not make the check against the terms. That is the likeness registry's own work.

Usage:
    python tools/covered_scenes.py CLAIM.json PINNED-ATLAS.json LATER-ATLAS.json
    python tools/covered_scenes.py --cases           (runs the cases at the bottom)

CLAIM is a consent entry, PINNED-ATLAS the version it names, and LATER-ATLAS a later version.
"""
import json
import sys

from fingerprint import block, scene as scene_print

SALT = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"


def atlas_scene(sid, elements, state, lines):
    """One scene as an Atlas would carry it: fingerprints, never text."""
    blocks = [block(k, t, SALT) for k, t in lines]
    return {"id": sid, "elements": set(elements), "state": dict(state), "blocks": blocks, "hash": scene_print(blocks)}


def scope(covered_ids, old, new, records=True):
    """old, new: lists of scenes in told order. Returns {scene id: 'unchanged' | 'changed' | 'removed'}.
    A scene of the new version that is not in scope is not in the answer.
    records=False is a likeness registry that reads below the scenes level: fingerprints only."""
    covered = [s for s in old if s["id"] in covered_ids]
    run = [(b, s) for s in covered for b in s["blocks"]]                    # the covered blocks, end to end
    used = [False] * len(run)
    out = {}

    def take(blocks, own=None, must=False):
        """Find blocks in the run, in order, each covered block used once. own: look in that scene's blocks first."""
        took, pos = [], 0
        for b in blocks:
            spans = [j for j in range(pos, len(run)) if not used[j] and j not in took and run[j][0] == b]
            if own is not None:
                spans = [j for j in spans if run[j][1] is own] or spans
            if not spans:
                if must:
                    return None
                continue
            took.append(spans[0]); pos = spans[0] + 1
        return took

    def status(s):
        same = [c for c in covered if c["hash"] == s["hash"]]
        was = next((c for c in same if c["id"] == s["id"]), same[0] if same else None)
        if was is None:
            return "changed"
        if records and (not s["elements"] <= was["elements"] or s["state"] != was["state"]):
            return "changed"
        return "unchanged"

    for s in [s for s in new if s["id"] in covered_ids]:                     # scenes with a covered scene's identifier
        own = next(c for c in covered if c["id"] == s["id"])
        for j in take(s["blocks"], own=own): used[j] = True
        out[s["id"]] = status(s)
    for s in [s for s in new if s["id"] not in covered_ids]:                 # covered text under another identifier
        took = take(s["blocks"][1:], must=True)
        if took:
            for j in took: used[j] = True
            out[s["id"]] = status(s)
    here = {s["id"] for s in new}
    for c in covered:
        if c["id"] not in here and not any(used[j] for j in range(len(run)) if run[j][1] is c):
            out[c["id"]] = "removed"
    return out


def seen(atlas, character):
    """An Atlas's scenes in the shape scope() reads: who and what is present, and the character's state in each (7.7)."""
    # the state a variant stands for, and not its number: an element with no variants is in no condition
    state = {v["id"]: [v["condition"], v.get("age")] for e in atlas["world"]["elements"] for v in e.get("variants", [])}
    states = lambda x: [state.get(v, v) for v in x.get("variants", [])] or [[[], None]]
    out = []
    for s in sorted(atlas["world"]["scenes"], key=lambda s: s["told_order"]):
        there = [x for x in s.get("elements", []) if x.get("presence") != ["mentioned"]]
        me = next((x for x in there if x["element"] == character), {})
        look = sorted([x["element"], key, states(x)] for x in there for key in ("worn_by", "held_by") if character in x.get(key, []))
        out.append({"id": s["id"], "elements": {x["element"] for x in there}, "blocks": s["blocks"], "hash": s["hash"], "omitted": bool(s.get("omitted")),
                    "state": {"presence": sorted(me.get("presence", [])), "condition": states(me), "look": look}})
    return out


def compare(claim, pinned, later):
    """What each covered scene is in the later version: [(scene id, 'unchanged' | 'changed' | 'removed' | 'omitted', why)]."""
    character = claim["portrayal"]["character"]
    old, new = seen(pinned, character), seen(later, character)
    covered = {x["scene"] for x in claim["scope"]["scenes"] if x["status"] != "removed"}
    was, now = {s["id"]: s for s in old}, {s["id"]: s for s in new}
    fresh = (later.get("parent") or {}).get("salt") == "new"
    rows = []
    for sid, what in scope(covered, old, new).items():
        a, b = was.get(sid), now.get(sid)
        why = []
        if fresh and what != "removed":
            what, why = "changed", ["the later Atlas has a new salt, so no fingerprint can be compared"]
        elif b and b["omitted"]:
            what = "omitted"
        elif a and b and a["omitted"]:
            what, why = "changed", ["it was omitted and is back"]
        elif what == "changed":
            if not a:
                why.append("covered text under another identifier")
            elif a["hash"] != b["hash"]:
                why.append("its text changed")
            if a and b["elements"] - a["elements"]:
                why.append("new in it: " + ", ".join(sorted(b["elements"] - a["elements"])))
            if a:
                why += [f"the character's {key} differs" for key in ("presence", "condition", "look") if a["state"][key] != b["state"][key]]
        rows.append((sid, what, "; ".join(why)))
    return rows


def main(argv):
    if argv == ["--cases"]:
        return cases_pass()
    if len(argv) != 3:
        print(__doc__)
        return 2
    claim, pinned, later = (json.load(open(p, encoding="utf-8")) for p in argv)
    if claim.get("claim") != "consent":
        print("The first file is not a consent claim.")
        return 2
    about = claim["about"]
    if (about["atlas"], about["atlas_version"]) != (pinned["id"], pinned["version"]):
        print(f"The claim is about {about['atlas']} version {about['atlas_version']}, and the second file is {pinned['id']} version {pinned['version']}.")
        return 2
    if later["id"] != pinned["id"] and (later.get("parent") or {}).get("id") != pinned["id"]:
        print("Note: the third file neither has the second one's identifier nor names it as its parent. Its line of parents was not followed back.")
    rows = compare(claim, pinned, later)
    names = lambda atlas: next((e["names"] for e in atlas["world"]["elements"] if e["id"] == claim["portrayal"]["character"]), [])
    plain = lambda atlas: [n["text"] if isinstance(n, dict) else n for n in names(atlas)]
    if plain(pinned)[:1] != plain(later)[:1]:
        print(f"The character was {', '.join(plain(pinned)) or 'not in the Atlas'} and is now {', '.join(plain(later)) or 'not in the Atlas'}. A new name changes every scene with a cue (7.7).")
    for sid, what, why in rows:
        print(f"{sid}: {what}{' (' + why + ')' if why else ''}")
    waits = sum(1 for _, what, _ in rows if what == "changed")
    print(f"{len(rows)} scene(s) in scope, {waits} to check against the terms. This tool does not make that check.")
    return 0


def cases_pass():
    A = [("heading", "INT. CORNER STORE - NIGHT"), ("action", "Mara opens the cooler and takes out the last carton."),
         ("character", "MARA"), ("dialogue", "Don't touch that."), ("action", "She counts the till."),
         ("character", "MARA"), ("dialogue", "What?")]
    B = [("heading", "EXT. PARKING LOT - NIGHT"), ("action", "Rain. Mara runs to the van."), ("character", "MARA"), ("dialogue", "What?")]
    C = [("heading", "INT. VAN - NIGHT"), ("action", "Dev starts the engine."), ("character", "MARA"), ("dialogue", "What?"), ("action", "He says nothing.")]
    ST = {"wearing": "a red apron"}
    s1 = lambda lines=A, **k: atlas_scene(k.get("sid", "s1"), k.get("els", ["mara", "cooler"]), k.get("state", ST), lines)
    s2 = lambda lines=B, **k: atlas_scene(k.get("sid", "s2"), ["mara", "van"], ST, lines)
    s3 = lambda lines=C, **k: atlas_scene(k.get("sid", "s3"), ["mara", "dev"], ST, lines)
    old = [s1(), s2(), s3()]
    cov = {"s1", "s2"}
    SAME = {"s1": "unchanged", "s2": "unchanged"}
    cases = [
        ("nothing changed", [s1(), s2(), s3()], SAME, True),
        ("punctuation and capitals only", [s1([A[0], ("action", "MARA opens the cooler -- and takes out the last carton!")] + A[2:]), s2(), s3()], SAME, True),
        ("covered scenes in the other order", [s2(), s1(), s3()], SAME, True),
        ("a scene outside the scope rewritten", [s1(), s2(), s3(C + [("character", "MARA"), ("dialogue", "Don't touch that.")])], SAME, True),
        ("a block trimmed", [s1(A[:4] + A[5:]), s2(), s3()], {"s1": "changed", "s2": "unchanged"}, True),
        ("a line altered", [s1(A[:3] + [("dialogue", "Touch that and you're dead.")] + A[4:]), s2(), s3()], {"s1": "changed", "s2": "unchanged"}, True),
        ("a line added", [s1(A + [("action", "She pockets a twenty.")]), s2(), s3()], {"s1": "changed", "s2": "unchanged"}, True),
        ("two blocks swapped", [s1([A[0], A[4], A[2], A[3], A[1], A[5], A[6]]), s2(), s3()], {"s1": "changed", "s2": "unchanged"}, True),
        ("a typo fixed", [s1(A[:4] + [("action", "She counts the tills.")] + A[5:]), s2(), s3()], {"s1": "changed", "s2": "unchanged"}, True),
        ("a split, second half under a new identifier", [s1(A[:4]), s1([("heading", "INT. CORNER STORE - LATER")] + A[4:], sid="s1a"), s2(), s3()], {"s1": "changed", "s1a": "changed", "s2": "unchanged"}, True),
        ("a split, second half moved to another place", [s1(A[:4]), s1([("heading", "INT. STOCK ROOM - LATER")] + A[4:], sid="s1a"), s2(), s3()], {"s1": "changed", "s1a": "changed", "s2": "unchanged"}, True),
        ("two covered scenes merged", [s1(A + B[1:], els=["mara", "cooler", "van"]), s3()], {"s1": "changed"}, True),
        ("a covered scene cut", [s1(), s3()], {"s1": "unchanged", "s2": "removed"}, True),
        ("a covered scene copied under a new identifier", [s1(), s1(sid="s9"), s2(), s3()], SAME, True),
        ("a new scene with new text", [s1(), s2(), s3(), atlas_scene("s4", ["mara"], ST, [("heading", "INT. STORE - DAY"), ("action", "Mara sweeps.")])], SAME, True),
        ("a new scene that mixes covered and new text", [s1(A[:4]), atlas_scene("s4", ["mara"], ST, [("heading", "INT. STORE - DAY")] + A[4:] + [("action", "She pockets a twenty.")]), s2(), s3()], {"s1": "changed", "s2": "unchanged"}, True),
        ("an element added, text the same", [s1(els=["mara", "cooler", "gun"]), s2(), s3()], {"s1": "changed", "s2": "unchanged"}, True),
        ("the character's state changed, text the same", [s1(state={"wearing": "a hospital gown"}), s2(), s3()], {"s1": "changed", "s2": "unchanged"}, True),
        ("the same state change, read below the scenes level", [s1(state={"wearing": "a hospital gown"}), s2(), s3()], SAME, False),
    ]
    bad = 0
    for name, new, want, records in cases:
        got = scope(cov, old, new, records)
        ok = got == want
        bad += not ok
        print("PASS" if ok else "FAIL", name, "" if ok else ("got %r want %r" % (got, want)))
    print(len(cases) - bad, "of", len(cases), "cases pass")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
