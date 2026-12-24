"""The checks of section 12.1 that a Reader makes on an Atlas and its parent.

Usage:
    python tools/parent_checks.py ATLAS.json PARENT.json

It needs no script and no salt. Exit status is 1 if an error is found. A question is for the writer and is not an error.
"""

import json
import sys

from check import kind_now
from fingerprint import document as document_fingerprint


def citing(atlas):
    """Every fact, change and `when` that cites a scene: id -> (scene, element, attribute, value, line, by, other ids it names)."""
    out = {}
    for e in atlas["world"]["elements"]:
        for f in e.get("facts", []):
            c = f.get("cite") or {}
            out[f["id"]] = (c.get("scene"), e["id"], f.get("attribute"), f.get("value"), c.get("line"), f.get("by"), [f.get("of"), f.get("value")])
    for c in atlas["world"].get("changes", []):
        out[c["id"]] = (c["origin"], c["element"], c["attribute"], c["result"], c["evidence"].get("line"), None, [c["result"], c["prior"]])
    return out


def check(atlas, parent):
    errors, questions = [], []
    p = atlas.get("parent") or {}
    elements = {e["id"]: e for e in atlas["world"]["elements"]}
    scenes = {s["id"]: s for s in atlas["world"]["scenes"]}
    before_scenes = {s["id"]: s for s in parent["world"]["scenes"]}
    corrections = atlas.get("corrections", [])
    named = lambda op: {c["target"] for c in corrections if c["op"] == op}
    rejections = [c for c in corrections if c["reason"] == "rejected"]
    rejected = {c["target"] for c in rejections}
    kept = p.get("salt") == "kept"

    # 1
    for key, want in (("id", parent["id"]), ("version", parent["version"]), ("fingerprint", document_fingerprint(parent))):
        if p.get(key) != want:
            errors.append(f"1: parent.{key} is {p.get(key)}, and the parent's is {want}")
    # 2, 3
    for e in parent["world"]["elements"]:
        now = elements.get(e["id"])
        if not now:
            errors.append(f"2: element {e['id']} of the parent is missing")
        elif kind_now(now["kind"]) != kind_now(e["kind"]) and e["id"] not in named("kind"):
            errors.append(f"3: element {e['id']} was {e['kind']} and is {now['kind']}, with no correction")

    # 4, 5
    was, now = citing(parent), citing(atlas)
    same = {s for s in scenes if s in before_scenes and scenes[s]["hash"] == before_scenes[s]["hash"]} if kept else set()
    out = named("retire")
    lasting = {f["id"] for e in parent["world"]["elements"] for f in e.get("facts", [])
               if f.get("by") == "writer" or f.get("grade") == "declared" or f.get("confirmed") is True}
    uncited = {f["id"] for e in parent["world"]["elements"] for f in e.get("facts", []) if not f.get("cite")}
    for i, (scene, element, attribute, value, _line, _by, names) in was.items():
        stands = scene in same or i in uncited
        gone_with = element in out or any(isinstance(n, str) and n in out for n in names)
        if stands and i in lasting and i not in now and i not in rejected and not gone_with:
            errors.append(f"4: {i} is the writer's, declared or confirmed, and is missing")
        elif scene in same and i not in now and i not in named("drop") and not gone_with:
            errors.append(f"5: {i} of scene {scene} is missing, and the scene did not change")
        elif scene in same and i in now and i.startswith("fact:") and now[i][3] != value:
            errors.append(f"5: {i} has another value, and its scene did not change")
    for i, row in now.items():
        if row[0] in same and i not in was and i not in named("add"):
            errors.append(f"5: {i} is new in scene {row[0]}, which did not change, and no correction lists it")
    for s in same:
        if before_scenes[s].get("when") and not scenes[s].get("when") and s not in named("drop"):
            errors.append(f"5: the `when` of scene {s} is missing, and the scene did not change")

    # 6, 7
    in_parent = set(was) | {e["id"] for e in parent["world"]["elements"]} | set(before_scenes)
    old = {c["target"] for c in parent.get("corrections", []) if c["reason"] == "rejected"}
    for c in corrections:
        if c["op"] == "add":
            if c["target"] not in now:
                errors.append(f"6: the added record {c['target']} is not in the Atlas")
        elif c["target"] not in in_parent and c["target"] not in old:
            errors.append(f"6: {c['op']} names {c['target']}, which is not in the parent")
        for key in ("into", "new"):
            if key in c and c[key] not in elements:
                errors.append(f"6: {key} names {c[key]}, which is not in the Atlas")
    for e in elements.values():
        if "merged_into" in e:
            to = elements.get(e["merged_into"])
            if e.get("status") != "retired" or not to or to.get("status") == "retired":
                errors.append(f"7: {e['id']} is merged into {e['merged_into']}; it must be retired and the other active")

    # 8
    blocks = {b for s in scenes.values() for b in s["blocks"]}
    restored = {c["target"] for c in corrections if c["op"] == "add" and c["by"] == "writer"}
    for c in parent.get("corrections", []):
        if c["reason"] != "rejected" or c["target"] in rejected | restored:
            continue
        if not kept:
            questions.append(f"8: the writer rejected {c['target']}, and this Atlas does not say so. Is its line still in the script?")
        elif c["cite"]["block"] in blocks:
            errors.append(f"8: the writer rejected {c['target']}, its line is in the script, and the rejection is missing")
        elif c["op"] == "retire" and elements.get(c["target"], {}).get("status") != "retired":
            questions.append(f"8: the writer took out {c['target']}, and it is active again. Does a line still name it?")
    # 9
    changes = {c["id"]: c for c in atlas["world"].get("changes", [])}
    for c in rejections:
        r = c["record"]
        for i, (scene, element, attribute, value, line, _by, _names) in now.items():
            if scene not in scenes or not line or scenes[scene]["blocks"][line - 1] != c["cite"]["block"]:
                continue
            if i in changes and isinstance(value, list):
                value = [x for x in value if x not in changes[i]["prior"]]
            if (element, attribute, value) == (r.get("element"), r["attribute"], r.get("value")):
                errors.append(f"9: {i} is the record the writer rejected as {c['target']}")
        if c["op"] == "retire" and elements.get(c["target"], {}).get("status") != "retired":
            errors.append(f"9: the writer took out {c['target']}, and it is active")
    # 10: an omitted scene stays, as it was when it was last live (5.12)
    for sid, s in before_scenes.items():
        now_s = scenes.get(sid)
        if s.get("omitted") and not now_s:
            errors.append(f"10: scene {sid} was omitted in the parent and is missing")
        elif now_s and now_s.get("omitted") and now_s.get("scene_number") != s.get("scene_number"):
            errors.append(f"10: omitted scene {sid} was numbered {s.get('scene_number')} and is now {now_s.get('scene_number')}")
        elif now_s and now_s.get("omitted") and not s.get("omitted") and now_s.get("hash") != s.get("hash"):
            errors.append(f"10: scene {sid} is omitted, and its fingerprint is not the one it had when it was last live")
    # 11: what was added under a label is carried (3.6 rule 7, 14)
    later = lambda a, b: str(a).isdigit() and str(b).isdigit() and int(a) > int(b)
    now_blocks, detached = labeled(atlas), {(d["record"], d["namespace"]): d["block"] for d in atlas.get("detached", [])}
    for (record, ns), block in labeled(parent).items():
        if now_blocks.get((record, ns)) == block or detached.get((record, ns)) == block:
            continue
        here = now_blocks.get((record, ns))
        if here and later((here.get("written_against") or {}).get("version"), (block.get("written_against") or {}).get("version")):
            continue
        errors.append(f"11: the {ns} block on {record} is not carried unchanged")
    for d in parent.get("detached", []):
        if detached.get((d["record"], d["namespace"])) != d["block"]:
            errors.append(f"11: the detached {d['namespace']} block of {d['record']} is not carried")
    have = [json.dumps(x, sort_keys=True) for x in atlas.get("structures", [])]
    for x in parent.get("structures", []):
        if json.dumps(x, sort_keys=True) not in have:
            errors.append(f"11: structure record {x.get('id')} is not carried unchanged")
    # 12: an earlier name that somebody confirmed stays on its element (5.1)
    for e in parent["world"]["elements"]:
        have = (elements.get(e["id"]) or {}).get("renamed", [])
        for x in e.get("renamed", []):
            if x not in have:
                errors.append(f"12: {e['id']} no longer says that its earlier name was confirmed")
    return errors, questions


def labeled(doc):
    """Every extension block in a document: (record id, or the document's own id at the top, namespace) -> block."""
    out = {}
    def walk(v):
        if isinstance(v, list):
            for x in v:
                walk(x)
        elif isinstance(v, dict):
            for ns, block in (v.get("extensions") or {}).items():
                out[(v.get("id", doc.get("id")), ns)] = block
            for k, x in v.items():
                if k not in ("extensions", "structures", "detached"):
                    walk(x)
    walk(doc)
    return out


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    found, asked = check(json.load(open(sys.argv[1])), json.load(open(sys.argv[2])))
    for q in asked:
        print("question:", q)
    for e in found:
        print("error:", e)
    print(f"{len(found)} error(s), {len(asked)} question(s)")
    sys.exit(1 if found else 0)
