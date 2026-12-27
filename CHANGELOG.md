# Changelog

The version of the specification is at the top of [`SPEC.md`](SPEC.md). The kit's rules have version numbers of their own, listed in [`kit/count/ASSUMPTIONS.md`](kit/count/ASSUMPTIONS.md).

## Unreleased

### The specification

* **The four words of `person.assurance` are defined** (7.1), so that no two registries use them differently: `self`, `reviewed`, `verified` and `attested`. Each says what was done, and none includes another. `verified` needs a check of legal identity, and `reviewed` needs a person who looked. The schemas are the same. **A claim that says `verified` with no such check no longer holds to the specification.**
* A person's record may be held by a service that checks people, as well as by a likeness registry (7.1).
* **An authorship claim names who attested** (8.2). It carries `attesting`, with one party whose role is `writer`, `issuer` or `third-party`. Before, an authorship claim was made only when a writer attested, and it did not say so. Now another party can attest to a writer's authorship, and a Reader must not show that as the writer's own statement. **This breaks the earlier form:** an authorship claim without `attesting` no longer fits the schema.
* **Seals and witnesses are signed with ML-DSA** (2.2, 8.5). For a Nexus Seal the methods are those of Metistry section 7.4.1, and a new witness should sign with ML-DSA-44, as tlog-cosignature recommends. Seals made before stay as they are.

The rest of this list comes from a first-time implementer's faults, found on the files of this repository alone.

* The members of `world` are listed (5).
* **A change may carry `enters`** (5.7): the element comes into the scene already in the new state. With it, a Reader can derive every variant from the records, as 5.11 promises. Before, nothing said which of two rules a change fell under.
* Two variants may have one condition and two ages (12.1, check 9). The text of 5.11 already said so.
* **`instrument` is required only on a consent that was signed** (7.5). The schema required it on every one.
* 7.7 says what a likeness registry compares when a scene changed, what makes a use outside the terms, and what a new name does to a consent. An element with no variants is the same as one with no condition, so a first injury late in a script changes no scene before it.
* `usages`, `territory` and `term` have a stated form (7.5). A term runs from the first entry unless the terms say otherwise.
* A claim made without early access to the seal MAY carry `example/unsigned`, with `test: true` (8.4).
* 12.1 has a check 21, for `enters`, and a check 22: a scene's fingerprint is the fingerprint of its blocks. Checks 1, 13 and 16 name cases they left unsaid.
* **A structure record an issuer carried may name an earlier version** (12.1). Before, 3.6 told an issuer to carry it unchanged and 12.1 then called it an error.
* **A variant may carry an extension** (14). The text said so and the schema refused it. The schema now also requires `written_against` in an extension on a fact or a change. A moment carries none.
* `since` is the scene in which a variant first holds (5.11). The text named another scene.
* A condition first stated in a later scene makes a second variant (5.11). A `version` is a whole number. A condition in a namespace is written `x-<name>:<word>` (5.2). A `removed` scene in a consent keeps the last fingerprint it had (7.5).

The next five answer questions the first-time implementers left open.

* **New clothing adds to the old within one stretch of story time, and starts a new outfit after a break** (5.6). Before, any new clothing ended the clothing before it, so a coat took the gloves off. New clothing that plainly replaces the old, such as "now in a tuxedo", ends it anywhere, and is recorded as a change.
* **A scene in a consent may be `waiting`** (7.5, 7.7): it changed, and a person has to read it before the likeness registry can answer. It is not yet covered, and it is not a refusal. Before, a likeness registry issued nothing until the last scene was read. `check.result` has the same word. 12.1 has a check 7 on a claim and a check 4 on two entries.
* **An element may carry `renamed`** (5.1): earlier names that the writer or the production confirmed, each with the version in which it changed and the role that confirmed it, and never a person's name. 12.1 has a check 12 on an Atlas and its parent.
* 7.7 says who confirms a character's new name: the writer or the production, and not the person who is portrayed.
* A `term` may give its start, as `2027-03-01/P2Y` (7.5).
* A thing, as well as a character, may be `pictured`: seen only in a picture or on a screen (5.6).

### The tools and the examples

* `tools/claim_checks.py` makes the checks on a claim and its Atlas, and on two entries. `tools/fits.py` checks a file against its schema.
* `tools/covered_scenes.py` takes a consent and two Atlas versions. Before, it ignored them and ran its own cases.
* `tools/check.py` reads the old kinds `prop` and `wardrobe` only with `--old-words`, and catches three faults it let pass.
* The examples belong together: three versions of one Atlas, and consents about those versions. The fingerprint of the pages in the two briefs was wrong, and is right.

### The kit

* **The service's notice is small, and follows Standard Webhooks 1.0.0.** It says which job is done and which version it made. The caller fetches the Atlas, the key file and the report with its own key, for an hour. Before, the notice carried all three, under a signature of the kit's own. **This breaks the earlier form:** the headers are now `webhook-id`, `webhook-timestamp` and `webhook-signature`, and a caller's secret is `whsec_` and 24 to 64 random bytes in base64.
* The service does not follow a redirect, waits 15 seconds for an answer, and stops on `410`.
* **A person can add a name** to the issuer's list (`added` in `finish()`, and in a job). It is found on the pages in every scene, whether or not the scene is read again, and its element says `by: writer` (5.1).
* **A vehicle no longer goes missing from a scene** whose action line says it is moving, when a heading says so too.
* The first time a script shows a thing, a change shown there leaves both states: whole, then torn.
* Clothing named on a person after a break in story time starts a new outfit. Within a stretch that runs on, it adds to what is worn.
* **The reading's instructions changed.** A reading can now say that a person is in new clothes, that a thing is seen only in a picture, and how many are in a group. A change is recorded only when the line shows it happening; what is already so is a fact. An animal the pages treat as somebody is a character.
* **A person can confirm an earlier name** (`renamed` in `finish()`, and in a job). The element carries it from then on (5.1).
* A draft can have any label, such as "Blue revision", and not only a number.
* The report lists what was renamed, and ages stated in different words. The command line takes `--made person`.
* `kit/NEW-VERSIONS.md`: a suggestion for how a new version, or a change to a consent, reaches other tools.

## 0.2.0 (draft), December 2026

The first public version. It holds:

### The story's own terms

* An Atlas describes the world the script tells. It never names a department or a technique, and it never decides how a scene will be realized (1.3).
* ARCLIVE is a strict story-side profile of OMC, with additions. The binding table is in 3.3, with OMC's own definitions. Three examples of another mapping are in Appendix B, and are no part of the standard.
* Three layers: the story's world is in the Atlas, an implementer's published results travel beside it under a label, and how an implementer analyzes a story is never part of the standard (1.4).

### The Atlas

* Five documents: Atlas, structure record, proposal, brief and claim (3.1).
* Nine kinds of element. An `action`, a `sound` or an `event` is listed only when it is essential or a person keeps it (5.1).
* `essential` says that an element matters to the story, by a test of three parts, and `essential_by` says what gave the tag. It never carries a reason (5.1).
* Kinds with members, groups with a count, and names that say who uses them and where (5.1).
* How far an Atlas goes and what made each part: `work.depth`, `work.made` (3.5). What its issuer took for granted: `assumptions` (3.8).
* Identifiers that are random, given once, and kept from draft to draft. `parent` names the Atlas a version started from, and `corrections` says what changed on purpose (3.2, 3.6, 3.7).
* Fingerprints of a block, a scene and a document, keyed with a salt the writer keeps, with test vectors in two languages (3.4).
* An Atlas can leave out every quote and still be checked by whoever holds the pages (5.3).

### The world

* Attributes are of three kinds: descriptions, conditions and uses (5.2). Conditions come from a published list, and are passing or lasting.
* Told order and story order (5.5). A scene can say where it stands in story time (5.4).
* Changes, each with the scene that causes it, and the action or the event when the Atlas lists one (5.7).
* Variants: an element in one condition, derived by rule from its facts and changes (5.11).
* Who is in a scene is given with how: in person, heard, pictured or only mentioned (5.6).
* The state of the pages: locked scene numbers and pages, revision sets, omitted scenes that stay, and each scene's length and word counts (5.12).

### Structure

* Strands, structure profiles, structure marks and pulses, in a structure record apart from the world (6).

### Consent and proof

* A production's request is a **brief** (7.4). A person's terms are public or private by a stated rule (7.3), and a brief says how much it shows (7.4.1).
* Consent is a claim of its own, held by a likeness registry (7.5). It is checked again when a covered scene changes (7.7).
* Two rules that protect people hold for every Reader that draws from an Atlas (10).
* An authorship claim is about a work, and a provenance record is about one draft (8.1).
* Seal registries, their heads and their witnesses (2.2).

### Tools

* `tools/test_all.py` runs every test in this repository.
* `tools/check.py`, `tools/parent_checks.py` and `tools/covered_scenes.py` make the checks of 12.1 and 7.7. `tools/atlas_omc.py` converts an Atlas to OMC-JSON and back.
* The kit: a baseline issuer, the same issuer as a service, a script converter contributed by StoryFlow Labs, a first Atlas by rules with no model, and a sorted count, where a model sorts the names the rules found.
