"""SPEC.md 7.7: which scenes of a new Atlas version are in a consent's scope,
and which of them changed.

It reads fingerprints and the Atlas's own records only. It never sees a line of the script.
It does not make the check against the terms. That is the likeness registry's own work.
Run:  python tools/covered_scenes.py           (runs the cases at the bottom)
"""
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
    by_hash = {s["hash"]: s for s in covered}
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
        was = by_hash.get(s["hash"])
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


if __name__ == "__main__":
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
