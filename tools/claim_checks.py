"""The checks of section 12.1 that a Reader makes on a claim and the Atlas it is about, and on two entries of one claim.

Usage:
    python tools/claim_checks.py CLAIM.json ATLAS.json [--before EARLIER-CLAIM.json EARLIER-ATLAS.json]

ATLAS is the version the claim names. With --before it also makes the checks on two entries: the earlier entry, and the
Atlas version that one names. Exit status is 1 if an error is found. A note is not an error.

It does not verify a seal, and it does not say whether a use is within the terms: a likeness registry makes that check,
and holds the terms (7.7).
"""

import json
import sys

ENDED = ("withdrawn", "expired")


def check(claim, atlas):
    """The eight checks on a claim and its Atlas. Returns (errors, notes)."""
    errors, notes = [], []
    say = lambda n, text: errors.append(f"{n}: {text}")
    # 6
    unsigned = (claim.get("seal") or {}).get("standard") == "example/unsigned"
    if claim.get("test") is True:
        notes.append("6: the claim carries test, so it stands for nothing and MUST NOT be relied on")
    elif unsigned:
        say(6, "the seal is example/unsigned, which seals nothing, and the claim does not carry test")
    else:
        notes.append("6: the seal was not verified here, nor whether its key is a test key")
    # 8
    if claim.get("claim") == "authorship":
        by = claim.get("attesting") or []
        if len(by) != 1 or by[0].get("role") not in ("writer", "issuer", "third-party"):
            say(8, "an authorship claim names exactly one attesting party, whose role is writer, issuer or third-party (8.2)")
        elif by[0]["role"] != "writer":
            notes.append(f"8: the {by[0]['role']} attested, and not the writer. It MUST NOT be shown as the writer's own statement")
    if claim.get("claim") != "consent":
        notes.append("the checks on an Atlas are for a consent. An authorship claim names a work and a draft (8.1)")
        return errors, notes
    # 1
    about = claim["about"]
    if about["atlas"] != atlas["id"] or about["atlas_version"] != atlas["version"]:
        say(1, f"the claim is about {about['atlas']} version {about['atlas_version']}, and this Atlas is {atlas['id']} version {atlas['version']}")
        return errors, notes  # the rest compares the claim with its own version
    scenes = {s["id"]: s for s in atlas["world"]["scenes"]}
    kinds = {e["id"]: e["kind"] for e in atlas["world"]["elements"]}
    # 2, 3
    who = claim["portrayal"]["character"]
    if kinds.get(who) != "character":
        say(2, f"the character {who} is {'not in the Atlas' if who not in kinds else 'a ' + kinds[who]}")
    for x in claim["scope"]["scenes"]:
        here = scenes.get(x["scene"])
        if x["status"] == "removed":
            continue
        if not here:
            say(2, f"{x['scene']} is not in the Atlas, and its status is {x['status']}")
        elif x.get("hash") != here["hash"]:
            say(3, f"{x['scene']} has another fingerprint in the Atlas")
    # 4
    terms, method = claim["terms"], claim["consent_method"]
    if method == "confirm" and terms["kind"] not in ("policy", "agreement"):
        say(4, f"a confirm claim rests on a policy or an agreement, and this one's terms are {terms['kind']}")
    if method != "confirm" and terms["kind"] != "agreed":
        say(4, f"a {method} claim rests on agreed terms, and this one's terms are {terms['kind']}")
    if method != "confirm" and claim["shown"]["level"] not in ("scenes", "pages"):
        say(4, f"a {method} claim was shown at the scenes level or above, and this one at {claim['shown']['level']}")
    if terms["kind"] == "agreement":
        firms = {terms.get("held_by"), (claim.get("advocate") or {}).get("ref"), next((a["ref"] for a in claim["attesting"] if a["role"] == "advocate"), None)}
        if len(firms) != 1 or None in firms:
            say(4, "the firm in terms.held_by, advocate.ref and attesting is not one and the same")
    person = claim["person"]
    if person["assurance"] == "reviewed" and person["human_reviewed"] is not True:
        say(4, "assurance is reviewed, and human_reviewed is not true (7.1)")
    # 7
    waits = [x["scene"] for x in claim["scope"]["scenes"] if x["status"] == "waiting"]
    if claim["status"] not in ENDED and bool(waits) != ((claim.get("check") or {}).get("result") == "waiting"):
        say(7, f"{', '.join(waits)} is waiting, and check.result does not say so" if waits else "check.result is waiting, and no scene is")
    if waits and claim["status"] not in ENDED:
        notes.append(f"7: not yet covered, and not refused: {', '.join(waits)}. A person has to read it first")
    # 5
    active = {x["scene"] for x in claim["scope"]["scenes"] if x["status"] == "active"} if claim["status"] not in ENDED else set()
    for b in atlas["world"].get("bindings", []):
        if b.get("consent") == claim["id"] and b.get("depicts_person"):
            if claim["status"] != "active":
                say(5, f"a binding on {b['element']} names this consent, which is {claim['status']}")
            uncovered = [s["id"] for s in scenes.values() if s["id"] not in active and any(x["element"] == b["element"] for x in s.get("elements", []))]
            if uncovered:
                notes.append(f"5: the asset on {b['element']} may not be used in {', '.join(uncovered)}, which the consent does not list as active")
    return errors, notes


def check_entries(later, later_atlas, earlier, earlier_atlas):
    """The four checks on two entries of one claim."""
    errors = []
    say = lambda n, text: errors.append(f"entries {n}: {text}")
    if later["id"] != earlier["id"] or later["entry"] <= earlier["entry"]:
        say(0, f"entry {later['entry']} of {later['id']} does not follow entry {earlier['entry']} of {earlier['id']}")
        return errors
    if later["status"] in ENDED:
        return errors  # a last entry carries no check (7.5)
    if "check" not in later and later["about"] != earlier["about"]:
        say(1, "the later entry is about another version and carries no check")
    prints = lambda a: {s["id"]: s["hash"] for s in a["world"]["scenes"]}
    was, now = prints(earlier_atlas), prints(later_atlas)
    before = {x["scene"]: x for x in earlier["scope"]["scenes"]}
    for x in later["scope"]["scenes"]:
        sid = x["scene"]
        if sid in was and sid in now and was[sid] != now[sid] and not x.get("changed"):
            say(2, f"the fingerprint of {sid} differs between the two versions, and the entry does not say it changed")
        if sid in before and before[sid]["status"] == "waiting" and x.get("hash") == before[sid].get("hash") and not x.get("changed"):
            say(4, f"{sid} was waiting, and the entry with its answer does not say it changed")
        if sid in before and x.get("initialed") != before[sid].get("initialed"):
            say(3, f"what the person initialed on {sid} is not what the earlier entry says")
    for sid in before:
        if sid not in {x["scene"] for x in later["scope"]["scenes"]}:
            say(2, f"{sid} was in scope and the later entry does not list it")
    return errors


def main(argv):
    load = lambda p: json.load(open(p, encoding="utf-8"))
    if len(argv) not in (2, 5) or (len(argv) == 5 and argv[2] != "--before"):
        print(__doc__)
        return 2
    claim, atlas = load(argv[0]), load(argv[1])
    if claim.get("document") != "claim" or atlas.get("document") != "atlas":
        print("The first file must be a claim and the second an Atlas.")
        return 2
    errors, notes = check(claim, atlas)
    if len(argv) == 5:
        earlier, earlier_atlas = load(argv[3]), load(argv[4])
        errors += [f"earlier entry, {e}" for e in check(earlier, earlier_atlas)[0]] + check_entries(claim, atlas, earlier, earlier_atlas)
    for e in errors:
        print("error:", e)
    for n in notes:
        print("note:", n)
    print(f"{len(errors)} error(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
