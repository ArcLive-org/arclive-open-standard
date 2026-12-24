"""The checks of section 12.1 that a Reader makes on one Atlas, and that a JSON Schema cannot make.

Usage:
    python tools/check.py ATLAS.json [PROFILE.json ...] [--old-words]

A profile (profiles/) is needed only to check the terms of the structure records the Atlas carries. Exit status is 1 if
an error is found. The checks on an Atlas and its parent are in parent_checks.py, and those on a claim in
claim_checks.py. fits.py checks a document against its schema.

--old-words also reads two kinds that are not in the specification, prop and wardrobe, from Atlases made before it was
public.
"""

import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fingerprint import scene as scene_print  # noqa: E402

KINDS = {"character", "group", "place", "thing", "clothing", "action", "sound", "event", "world-rule"}
# Two words that are not in the specification, from Atlases made before it was public. Read with --old-words.
OLD_KINDS = {"prop": "thing", "wardrobe": "clothing"}
# The published conditions, in order, by the version of the attribute list (5.2).
CONDITIONS = ["dirty", "wet", "bloodied", "bloodstained", "torn", "broken", "burned", "destroyed", "empty", "repaired",
              "injured", "ill", "unwell", "intoxicated", "unconscious", "comatose", "dead"]
USES = ("worn_by", "held_by", "location")
OPEN_VALUES = {"none", "unstated"}
# A condition in an implementer's namespace (5.2).
OWN_CONDITION = re.compile(r"x-[a-z0-9][a-z0-9-]*:\S+")


def kind_now(kind):
    return OLD_KINDS.get(kind, kind)


def check(atlas, profiles=(), old_words=False):
    errors = []
    world, work = atlas["world"], atlas["work"]
    elements = {e["id"]: e for e in world["elements"]}
    scenes = {s["id"]: s for s in world["scenes"]}
    moments = {m["id"] for m in world.get("moments", [])}
    episodes = {e["id"] for e in work.get("episodes", [])}
    changes = {c["id"]: c for c in world.get("changes", [])}
    facts = {f["id"]: (e, f) for e in world["elements"] for f in e.get("facts", [])}
    variants = {v["id"]: (e["id"], v) for e in world["elements"] for v in e.get("variants", [])}
    by_block = atlas.get("citations") == "by-block"

    def say(n, text):
        errors.append(f"{n}: {text}")

    def need(ident, table, where):
        if ident is not None and ident not in table:
            say(1, f"{where} names {ident}, which is not in the Atlas")

    # 1: every identifier points at a record, and 12: every citation has the form the Atlas says it has
    def cited(c, where):
        if not c:
            return
        need(c.get("scene"), scenes, where)
        if by_block:
            if "words" not in c or "quote" in c:
                say(12, f"{where}: the Atlas carries no quotes, so its citation carries words and no quote")
            elif c["words"][0] > c["words"][1]:
                say(12, f"{where}: the span of words ends before it starts")

    def use(value, where):
        for v in value if isinstance(value, list) else [value]:
            if v not in OPEN_VALUES:
                need(v, elements, where)

    for e in elements.values():
        need(e.get("within"), elements, f"within of {e['id']}")
        need(e.get("merged_into"), elements, f"merged_into of {e['id']}")
        need(e.get("split_from"), elements, f"split_from of {e['id']}")
        for i in e.get("facts", []):
            cited(i.get("cite"), i["id"])
            need(i.get("of"), elements, i["id"])
            if i.get("attribute") in USES:
                use(i.get("value"), i["id"])
        for v in e.get("variants", []):
            for s in v["scenes"]:
                need(s, scenes, v["id"])
            need(v.get("since"), scenes, v["id"])
    for c in changes.values():
        need(c["element"], elements, c["id"])
        need(c["at"], moments, c["id"])
        need(c["origin"], scenes, c["id"])
        cited(c["evidence"], c["id"])
        # 20
        if "cause" in c:
            by = elements.get(c["cause"])
            if not by or kind_now(by["kind"]) not in ("action", "event"):
                say(20, f"{c['id']} has the cause {c['cause']}, which is no action and no event in the Atlas")
            elif c["origin"] in scenes and by["id"] not in [x["element"] for x in scenes[c["origin"]].get("elements", [])]:
                say(20, f"{c['id']} has the cause {c['cause']}, which is not in its scene")
        if c["attribute"] in USES:
            use(c["prior"], c["id"])
            use(c["result"], c["id"])
    for s in scenes.values():
        need(s["moment"], moments, s["id"])
        need(s.get("episode"), episodes, s["id"])
        need((s.get("when") or {}).get("of"), scenes, f"when of {s['id']}")
        cited((s.get("when") or {}).get("cite"), f"when of {s['id']}")
        for x in s.get("elements", []):
            need(x["element"], elements, s["id"])
            for key in USES:
                use(x.get(key, []), f"{s['id']}, {x['element']}")
    for b in world.get("bindings", []):
        need(b["element"], elements, "a binding")
        need(b.get("variant"), variants, "a binding")

    # 2
    seen = set()
    for i in [atlas["id"], *(r["id"] for rows in (world["elements"], world["scenes"], world.get("moments", []), world.get("changes", [])) for r in rows),
              *(f["id"] for e in world["elements"] for f in e.get("facts", [])), *(v["id"] for e in world["elements"] for v in e.get("variants", []))]:
        if i in seen:
            say(2, f"{i} is the identifier of two records")
        seen.add(i)
    # 3
    if sorted(s["told_order"] for s in world["scenes"]) != list(range(1, len(world["scenes"]) + 1)):
        say(3, "told_order does not run from 1 with no gaps or repeats")
    # 22
    for s in scenes.values():
        if s.get("hash") and s.get("blocks") and s["hash"] != scene_print(s["blocks"]):
            say(22, f"the fingerprint of {s['id']} is not the fingerprint of its blocks")
    # 4, 15
    for s in scenes.values():
        h = s.get("heading") or {}
        for p in [h["place"]] * ("place" in h) + h.get("places", []):
            if p not in elements:
                say(1, f"the heading of {s['id']} names {p}, which is not in the Atlas")
            elif elements[p]["kind"] != "place":
                say(4, f"the heading of {s['id']} names {p}, which is not a place")
        if h.get("places") and h["places"][-1] != h.get("place"):
            say(15, f"the last of the places in the heading of {s['id']} is not its place")
    for e in elements.values():
        kind, name = kind_now(e["kind"]), e["id"]
        # 5
        if (kind if old_words else e["kind"]) not in KINDS:
            say(5, f"{name} has the kind {e['kind']}, which is not one of the nine")
        if "subtype" in e and kind != "thing":
            say(5, f"{name} has a subtype and is not a thing")
        # 6, 10, 9, 8, 11
        for i in e.get("facts", []):
            if i.get("attribute") == "condition":
                conditions(i.get("value"), i["id"], say)
            if i["grade"] == "implied" and ("confirmed" not in i or i["by"] == "script"):
                say(10, f"{i['id']} is implied, and does not say who read it or whether the writer confirmed it")
        held = [frozenset(v["condition"]) | {("age", v.get("age"))} for v in e.get("variants", [])]
        if len(set(held)) != len(held):
            say(9, f"two variants of {name} have the same condition and the same age")
        for v in e.get("variants", []):
            conditions(v["condition"], v["id"], say)
            if "from" in v:
                fact = facts.get(v["from"])
                if not fact and v["from"] not in changes:
                    say(8, f"{v['id']} comes from {v['from']}, which is no fact or change in the Atlas")
                elif fact and fact[1]["grade"] == "implied" and fact[1].get("confirmed") is not True:
                    say(11, f"{v['id']} comes from a reading the writer has not confirmed")
        # 14
        for m in e.get("member_of", []):
            of = elements.get(m)
            if not of:
                say(14, f"{name} is a member of {m}, which is not in the Atlas")
            elif m == name:
                say(14, f"{name} is a member of itself")
            elif of["kind"] != "group" and not of.get("is_kind"):
                say(14, f"{name} is a member of {m}, which is neither a group nor a kind")
        for n in e["names"]:
            if isinstance(n, dict):
                for i in n.get("used_by", []):
                    if i not in elements:
                        say(14, f"a name of {name} is used by {i}, which is not in the Atlas")
                for i in n.get("scenes", []):
                    if i not in scenes:
                        say(14, f"a name of {name} is used in {i}, which is not in the Atlas")
        # 17
        if "count" in e and kind != "group":
            say(17, f"{name} has a count and is not a group")
        if e.get("real_person") and e.get("by") != "writer":
            say(17, f"{name} is said to be a real person, and the writer did not say so")
        # 19
        if ("essential" in e) != ("essential_by" in e):
            say(19, f"{name} carries one of essential and essential_by without the other")
        listed_by_person = (work.get("made") or {}).get("elements") in ("person", "mix")
        if kind in ("action", "sound", "event") and not e.get("essential") and not listed_by_person:
            say(19, f"{name} is listed as {kind}, is not essential, and no person kept it")
    for c in changes.values():
        if c["attribute"] == "condition":
            for key in ("prior", "result"):
                if c[key] != "unstated":
                    conditions(c[key], c["id"], say)
    # 7, 10, 16
    for s in scenes.values():
        when = s.get("when")
        if when and when["grade"] == "implied" and ("confirmed" not in when or when["by"] == "script"):
            say(10, f"the when of {s['id']} is implied, and does not say who read it or whether the writer confirmed it")
        for x in s.get("elements", []):
            for v in x.get("variants", []):
                owner = variants.get(v)
                if not owner or owner[0] != x["element"]:
                    say(7, f"{s['id']} lists {v}, which is not a variant of {x['element']}")
                elif s["id"] not in owner[1]["scenes"]:
                    say(7, f"{s['id']} lists {v}, and the variant does not list the scene")
            if "mentioned" in x.get("presence", []) and len(x["presence"]) > 1:
                say(16, f"{x['element']} is mentioned in {s['id']} and is said to be there in another way too")
            if x.get("presence") == ["mentioned"] and any(k in x for k in ("variants", "carried", *USES)):
                say(16, f"{x['element']} is only mentioned in {s['id']}, and the entry says how it is there")
    # 13
    for record, name, block in blocks(atlas):
        if "written_against" not in block:
            say(13, f"the {name} block on {record} does not say which version it was written against")
    for d in atlas.get("detached", []):
        if "written_against" not in d.get("block", {}):
            say(13, f"the detached {d.get('namespace')} block of {d.get('record')} does not say which version it was written against")
    # 21
    for c in changes.values():
        if "enters" in c:
            entry = next((x for x in scenes.get(c["origin"], {}).get("elements", []) if x["element"] == c["element"]), {})
            enters_in = variants.get((entry.get("variants") or [None])[0])
            if c["attribute"] != "condition":
                say(21, f"{c['id']} says enters and is not a change of condition")
            elif enters_in and enters_in[1]["condition"] == c["prior"]:
                say(21, f"{c['id']} says enters, and {c['origin']} shows the element as it was before")
    # 14, assumptions
    for a in atlas.get("assumptions", []):
        for i in a.get("elements", []):
            if i not in elements:
                say(14, f"the assumption {a['name']} names {i}, which is not in the Atlas")
    # 18
    if work.get("depth") in ("pages", "inventory"):
        past = [e["id"] for e in elements.values() if e.get("facts") or e.get("variants")]
        used = [s["id"] for s in scenes.values() for x in s.get("elements", []) if any(k in x for k in ("variants", *USES))]
        if past or used or changes:
            say(18, f"the depth is {work['depth']}, and the Atlas holds facts, changes, uses or variants")
    # the structure records it carries
    terms = {p["profile"]: {t for named in p["terms"].values() for t in named} for p in profiles}
    for r in atlas.get("structures", []):
        errors += structure(r, atlas, scenes, terms)
    return errors


def conditions(value, where, say):
    for c in value or []:
        if c not in CONDITIONS and not OWN_CONDITION.fullmatch(c):
            say(6, f"{where} has the condition {c}, which is not on the published list")


def blocks(doc):
    """Every extension block in the Atlas: (the record it is on, its namespace, the block)."""
    def walk(v):
        if isinstance(v, list):
            for x in v:
                yield from walk(x)
        elif isinstance(v, dict):
            for name, block in (v.get("extensions") or {}).items():
                yield v.get("id", doc["id"]), name, block
            for k, x in v.items():
                if k not in ("extensions", "structures", "detached"):
                    yield from walk(x)
    yield from walk(doc)


def structure(record, atlas, scenes, terms):
    out = []
    about = record["atlas"]
    if about["id"] != atlas["id"] or about["version"] != atlas["version"]:
        # an issuer carries a record unchanged, so it may name an earlier version, or an Atlas this one was made from
        earlier = about["id"] == atlas["id"] and about["version"].isdigit() and int(about["version"]) < int(atlas["version"])
        if not atlas.get("parent") or not (earlier or about["id"] != atlas["id"]):
            out.append(f"structure: {record['id']} marks another Atlas version")
        return out
    for m in record["marks"]:
        for key in ("at", "from", "to"):
            if key in m and m[key]["scene"] not in scenes:
                out.append(f"structure: a mark of {record['id']} cites {m[key]['scene']}, which is not in the Atlas")
        if m["profile"] in terms and m["term"] not in terms[m["profile"]]:
            out.append(f"structure: {m['term']} is not a term of {m['profile']}")
    if sum(1 for s in record.get("strands", []) if s.get("baseline")) > 1:
        out.append(f"structure: {record['id']} has more than one baseline strand")
    return out


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    old_words = "--old-words" in argv
    atlas, *profiles = (json.load(open(p, encoding="utf-8")) for p in argv[1:] if p != "--old-words")
    if "world" not in atlas:
        print(f"This is not an Atlas: its document is {atlas.get('document')!r}. claim_checks.py checks a claim.")
        return 2
    errors = check(atlas, profiles, old_words)
    for e in errors:
        print("error:", e)
    print(f"{len(errors)} error(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
