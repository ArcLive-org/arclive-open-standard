"""Convert an ARCLIVE 0.2.0 Atlas to MovieLabs' OMC-JSON v2.8 and back (SPEC.md 3.3).

One element is one OMC entity, whatever its names, conditions or uses. OMC's own fields are filled where OMC has them.
The rest (kinds and their members, the tag, variants, uses, presence, a place inside a place, story time, fingerprints) rides in one
ARCLIVE item in the entity's customData. Nothing is lost: from_omc(to_omc(atlas)) == atlas.

Usage:
    python tools/atlas_omc.py to-omc   ATLAS.json > OMC.json
    python tools/atlas_omc.py from-omc OMC.json   > ATLAS.json
    python tools/atlas_omc.py check    ATLAS.json OMC-JSON-v2.8.schema.json

`check` converts, validates against MovieLabs' own schema, converts back and compares. It needs `jsonschema`.
"""

import copy
import json
import sys

OMC_VERSION = "https://movielabs.com/omc/json/schema/v2.8"
DATA_SCHEMA = "https://arclive.org/schema/0.2/atlas.schema.json"
# The binding table of SPEC.md 3.3: OMC's narrative classes only, and none that implies a technique. An action, an event, a group
# and a world rule have no clean match, so each is a Context that says its ARCLIVE kind.
ENTITY = {"character": "Character", "place": "NarrativeLocation", "thing": "NarrativeObject", "clothing": "NarrativeWardrobe",
          "sound": "NarrativeAudio", "action": "Context", "event": "Context", "group": "Context", "world-rule": "Context"}
NARRATIVE_TYPE = {("thing", None): "narrativeProp", ("thing", "vehicle"): "narrativeVehicle",
                  ("thing", "furnishing"): "narrativeSetDressing", ("thing", "greenery"): "narrativeGreenery",
                  ("sound", None): "narrativeAudio"}


def first_name(e):
    """The element's first name. A name is a string or a record (5.1)."""
    return e["names"][0] if isinstance(e["names"][0], str) else e["names"][0]["text"]


def ident(uri):
    """An identifier as OMC writes one: the scheme is its scope."""
    scope, _, value = uri.partition(":")
    return [{"identifierScope": scope, "identifierValue": value}]


def entity(kind, uri, data, **fields):
    return {"schemaVersion": OMC_VERSION, "entityType": kind, "identifier": ident(uri), **fields,
            "customData": [{"domain": "arclive.org", "namespace": "arclive", "schema": DATA_SCHEMA, "value": data}]}


def context(uri, **fields):
    return [{"schemaVersion": OMC_VERSION, "entityType": "Context", "identifier": ident(uri), "contextType": "narrative", **fields}]


def grouped(uris, kinds):
    """References by OMC class. Groups and world rules are contexts themselves, and OMC lists none inside another."""
    out = {}
    for uri in dict.fromkeys(uris):
        if kinds[uri] != "Context":
            out.setdefault(kinds[uri], []).append({"identifier": ident(uri)})
    return out


def to_omc(atlas):
    a = copy.deepcopy(atlas)
    world = a.pop("world")
    elements, scenes, bindings = world.pop("elements"), world.pop("scenes"), world.pop("bindings", None)
    kinds = {e["id"]: ENTITY[e["kind"]] for e in elements}
    work = a["work"]
    out = [entity("CreativeWork", a["id"], {"record": "atlas", "atlas": a, "world": world, "bindings": bindings is not None},
                  creativeWorkType="series" if work["kind"] in ("series", "micro-series") else "creativeWork",
                  creativeWorkTitle=[{"titleName": work["title"], "titleType": "working"}])]
    worn_or_held = {}
    for s in scenes:
        for x in s.get("elements", []):
            for who in x.get("worn_by", []) + x.get("held_by", []):
                if kinds.get(who) == "Character":
                    worn_or_held.setdefault(who, []).append(x["element"])
    for n, e in enumerate(elements):
        kind, fields = kinds[e["id"]], {}
        if kind == "Character":
            fields["characterName"] = {"fullName": first_name(e)}
        else:
            fields["name"] = first_name(e)
        if (e["kind"], e.get("subtype")) in NARRATIVE_TYPE:
            fields["narrativeType"] = NARRATIVE_TYPE[e["kind"], e.get("subtype")]
        if kind == "Context":
            fields |= {"contextType": "narrative", "contextCategory": f'arclive:{e["kind"]}'}
        needs = grouped(worn_or_held.get(e["id"], []), kinds)
        if needs:
            fields["Context"] = context(e["id"] + "/needs", needs=needs)
        out.append(entity(kind, e["id"], {"record": "element", "order": n, "element": e}, **fields))
    for n, s in enumerate(scenes):
        h, fields = s.get("heading", {}), {}
        slug = [{"title": title, "text": h[k]} for title, k in (("INT/EXT", "setting"), ("time", "time")) if k in h]
        if slug:
            fields["slugline"] = slug
        if "scene_number" in s:
            fields["sceneNumber"] = s["scene_number"]
        here = ([h["place"]] if "place" in h else []) + [x["element"] for x in s.get("elements", [])]
        features = grouped(here, kinds)
        if features:
            fields["Context"] = context(s["id"] + "/context", features=features)
        out.append(entity("NarrativeScene", s["id"], {"record": "scene", "order": n, "scene": s}, **fields))
    for n, b in enumerate(bindings or []):
        out.append(entity("Depiction", f'{b["element"]}/binding/{b["namespace"]}/{b["asset"]}', {"record": "binding", "order": n, "binding": b},
                          depictionType="depiction", Depicts={"identifier": ident(b["element"])},
                          Depicter={"identifier": [{"identifierScope": b["namespace"], "identifierValue": b["asset"]}]}))
    return out


def from_omc(entities):
    held = {"atlas": [], "element": [], "scene": [], "binding": []}
    for ent in entities:
        for item in ent.get("customData") or []:
            if item.get("domain") == "arclive.org":
                held[item["value"]["record"]].append((item["value"], ent))
    if len(held["atlas"]) != 1:
        raise ValueError("One CreativeWork has to carry the Atlas's own record.")
    top = copy.deepcopy(held["atlas"][0][0])

    def back(record):
        return [(copy.deepcopy(v[record]), ent) for v, ent in sorted(held[record], key=lambda x: x[0]["order"])]

    elements = []
    for e, ent in back("element"):
        # a name changed in another OMC tool is the name now, and the one before it stays as another name
        name = (ent.get("characterName") or {}).get("fullName") or ent.get("name")
        if name and name != first_name(e):
            e["names"] = [name] + [n for n in e["names"] if (n if isinstance(n, str) else n["text"]) != name]
        elements.append(e)
    world = {**top["world"], "elements": elements, "scenes": [s for s, _ in back("scene")]}
    if top["bindings"]:
        world["bindings"] = [b for b, _ in back("binding")]
    return {**top["atlas"], "world": world}


def check(atlas, schema):
    from jsonschema import Draft201909Validator
    entities = to_omc(atlas)
    errors = [f"{'/'.join(map(str, e.path))}: {e.message[:160]}" for e in Draft201909Validator(schema).iter_errors(entities)]
    return len(entities), errors, from_omc(json.loads(json.dumps(entities))) == atlas


def main(argv):
    if len(argv) == 4 and argv[1] == "check":
        n, errors, same = check(*(json.load(open(p, encoding="utf-8")) for p in argv[2:]))
        print(f"{n} OMC entities, {len(errors)} errors against MovieLabs' schema, {'the same' if same else 'NOT the same'} when converted back")
        print("\n".join(errors[:5]), end="\n" if errors else "")
        return int(bool(errors) or not same)
    if len(argv) != 3 or argv[1] not in ("to-omc", "from-omc"):
        print(__doc__)
        return 2
    doc = json.load(open(argv[2], encoding="utf-8"))
    print(json.dumps(to_omc(doc) if argv[1] == "to-omc" else from_omc(doc), indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
