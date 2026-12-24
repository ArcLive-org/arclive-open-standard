"""The ARCLIVE 0.2.0 fingerprint recipe (SPEC.md 3.4), in Python.

Three fingerprints:
  block     HMAC-SHA-256 over a block's kind and its words, keyed with the Atlas's salt
  scene     SHA-256 over the scene's block fingerprints, in order
  document  SHA-256 over a JSON document in RFC 8785 form (keys sorted, no white space)

Run:  python -I tools/fingerprint.py vectors/fingerprint-vectors.in.json   (prints the vectors with their answers)
"""
import hashlib
import hmac
import json
import sys
import unicodedata

KINDS = ("heading", "action", "character", "parenthetical", "dialogue", "transition", "other")


def words(text: str) -> str:
    """The words of a block: letters, marks and digits, lowercased, one space between runs."""
    t = unicodedata.normalize("NFKC", text)
    t = t.lower()
    t = unicodedata.normalize("NFKC", t)
    out, gap = [], False
    for ch in t:
        if unicodedata.category(ch)[0] in "LMN":
            if gap and out:
                out.append(" ")
            out.append(ch)
            gap = False
        else:
            gap = True
    return "".join(out)


def block(kind: str, text: str, salt_hex: str) -> str:
    if kind not in KINDS:
        raise ValueError("unknown kind: " + kind)
    msg = (kind + "\n" + words(text)).encode("utf-8")
    return "hmac-sha256:" + hmac.new(bytes.fromhex(salt_hex), msg, hashlib.sha256).hexdigest()


def scene(block_prints) -> str:
    return "sha256:" + hashlib.sha256("\n".join(block_prints).encode("utf-8")).hexdigest()


def canonical(value) -> str:
    """RFC 8785 for the values an ARCLIVE claim or brief holds: no fractions."""
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        raise ValueError("a fraction has no fixed form here; claims and briefs hold whole numbers only")
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list):
        return "[" + ",".join(canonical(v) for v in value) + "]"
    keys = sorted(value.keys(), key=lambda k: k.encode("utf-16-be"))
    return "{" + ",".join(json.dumps(k, ensure_ascii=False) + ":" + canonical(value[k]) for k in keys) + "}"


LEFT_OUT_AT_TOP = ("seal", "structures", "detached")


def without_labels(value, top: bool = True):
    """The document as its fingerprint reads it (3.4): no `seal`, `structures` or `detached` at the top, and no
    `extensions` member anywhere. What is added under a label never changes the fingerprint."""
    if isinstance(value, list):
        return [without_labels(v, False) for v in value]
    if isinstance(value, dict):
        return {k: without_labels(v, False) for k, v in value.items() if k != "extensions" and not (top and k in LEFT_OUT_AT_TOP)}
    return value


def document(doc: dict) -> str:
    return "sha256:" + hashlib.sha256(canonical(without_labels(doc)).encode("utf-8")).hexdigest()


def pages(scenes: list) -> str:
    """The pages fingerprint of a brief (3.4): one line ending and one Unicode form first, then RFC 8785."""
    clean = [{"scene": s["scene"], "blocks": [{"kind": b["kind"], "text": unicodedata.normalize("NFC", b["text"].replace("\r\n", "\n").replace("\r", "\n"))} for b in s["blocks"]]} for s in scenes]
    return "sha256:" + hashlib.sha256(canonical(clean).encode("utf-8")).hexdigest()  # a lone surrogate fails to encode


def answer(cases: dict) -> dict:
    salt = cases["salt"]
    out = {"salt": salt, "blocks": [], "scenes": [], "documents": []}
    for b in cases["blocks"]:
        out["blocks"].append({**b, "words": words(b["text"]), "print": block(b["kind"], b["text"], salt)})
    for s in cases["scenes"]:
        prints = [block(b["kind"], b["text"], salt) for b in s["blocks"]]
        out["scenes"].append({**s, "block_prints": prints, "print": scene(prints)})
    for d in cases["documents"]:
        out["documents"].append({**d, "canonical": canonical(without_labels(d["doc"])), "print": document(d["doc"])})
    return out


if __name__ == "__main__":
    print(json.dumps(answer(json.load(open(sys.argv[1], encoding="utf-8"))), ensure_ascii=False, indent=1))
