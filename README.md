# ARCLIVE

**A strict story-side profile of the MovieLabs Ontology for Media Creation, with additions for citations, drafts, consent and proof.**

ARCLIVE is a draft open specification for an **Atlas**: one shared record of a story's world, made from the pages of a script, with the proof behind it. It is designed so that writing tools, likeness registries, generative video tools and studios can work from the same source of truth, and so that the record can keep changing without losing its history.

An Atlas describes the world the script tells: who, what, when, where and how, wherever the script states them. It never names a department or a technique, and it never decides how a scene will be realized. An implementer can publish results of its own beside it, under its own label, and keeps how it reached them (SPEC.md 1.4).

> Status: **0.2.0 draft**, December 2026. [`SPEC.md`](SPEC.md) is the specification, [`CHANGELOG.md`](CHANGELOG.md) says what each version holds, and [`kit/`](kit/) holds example implementations. Not yet reviewed by any implementer. Expect breaking changes before v1.0.

## Why

Every tool that works from a script keeps its own private model of the same story: its people, places, things and scenes. None of them can hand that model to the next tool, and none of them records who consented to what. ARCLIVE gives them one record of the story world, ties consent to the scenes it covers, and seals both.

## The five documents

| Document | Issued by | Holds |
|---|---|---|
| **Atlas** | An issuer, for the writer | The work and its world: every element, what the pages state about it, and every change, with its cause, in story order and told order. Also the writer's authorship record. |
| **Structure record** | An issuer, an analysis or the writer | Structure marks on the work, kept apart from its world. It names the Atlas version it marks. |
| **Proposal** | Any implementer | Changes offered for the writer's review |
| **Brief** | A production | A request to portray a character in named scenes |
| **Claim** | A likeness registry, or an Atlas's issuer | One sealed claim about an Atlas: consent or authorship |

An Atlas has no People part. Consent is a claim a person makes about an Atlas, and a likeness registry issues and keeps it. What an implementer adds to an Atlas travels with it under its own label (see [`extensions/NAMESPACES.md`](extensions/NAMESPACES.md)).

## Built on, not beside

* **An Atlas's world** uses the narrative classes of the MovieLabs Ontology for Media Creation (OMC), and never a production class. Every world record converts losslessly to an OMC-JSON v2.8 entity, with ARCLIVE's additions in OMC's own extension field. The binding table is in SPEC.md section 3.3.
* **Consent claims** build on the Creator Assertions Working Group's draft Consent Assertion, so consent can be referenced from inside media files.
* **Seals** follow the [Metistry open specification](https://github.com/Metistry-Dev/metistry). The Nexus Seal is in early access: it is in production use in early implementations, and its full specification and verification keys are available to implementers on request through Metistry. See SPEC.md section 8.4.

ARCLIVE is not endorsed by MovieLabs, the C2PA, the Creator Assertions Working Group or any other body named here. "ARCLIVE" is a trademark of the Legacy Impact Futures Trust. "Metistry" and "Nexus Seal" are trademarks of their owner, used here descriptively.

## What is in this repository

| Path | Contents |
|---|---|
| [`SPEC.md`](SPEC.md) | The specification, version 0.2.0 (draft) |
| [`CHANGELOG.md`](CHANGELOG.md) | What each version holds |
| [`kit/`](kit/) | Example implementations: a baseline issuer that reads a screenplay (Fountain, Final Draft, or PDF and Word with the converter add-on) and issues an Atlas, the same issuer as a web service, a first Atlas by rules with no model, a sorted count where a model sorts the names the rules found, and reading a script by hand. See [how much each finds](kit/count/README.md#how-much-it-finds) |
| [`extensions/NAMESPACES.md`](extensions/NAMESPACES.md) | The extension namespaces in use |
| [`schema/`](schema/) | JSON Schemas (2020-12): one for an Atlas, one for a claim and a brief |
| [`profiles/`](profiles/) | Structure profiles, each with a machine-readable term list |
| [`examples/`](examples/) | Worked examples from Night Shift, an invented script: three versions of an Atlas, and briefs and consents about them |
| [`tools/`](tools/) | The OMC converter, the Reader checks, the fingerprint recipe, and the test runner |
| [`vectors/`](vectors/) | Test vectors for the fingerprints |

The only scripts in this repository are invented for it.

## Checking your work

```
pip install -r tools/requirements.txt
python tools/test_all.py                                  # every test in this repository
python tools/check.py ATLAS.json                          # the Reader checks on one Atlas
python tools/parent_checks.py ATLAS.json PARENT.json      # the checks on an Atlas and the one it started from
python tools/claim_checks.py CLAIM.json ATLAS.json        # the checks on a claim and the Atlas it is about
python tools/fits.py FILE.json                            # an Atlas, a brief or a claim against its schema
python tools/atlas_omc.py to-omc ATLAS.json > OMC.json    # an Atlas in OMC form
```

[`tools/README.md`](tools/README.md) lists every tool.

`test_all.py` downloads the OMC-JSON v2.8 schema from the MovieLabs repository unless you pass a local copy with `--omc`. The kit's tests need Node.js 22.18 or later. `--no-kit` leaves them out.

## Getting the kit

Clone this repository and run the kit from the `kit/` folder. It is not published to a package registry. The issuer installs nothing. The converter and the count each need `npm install` in their own folder. See [`kit/README.md`](kit/README.md).

## Implementers and roles

Everyone who builds with ARCLIVE is an **implementer**. A **role** is what an implementer does, and you can take more than one.

| Role | An implementation |
|---|---|
| **Issuer** | Reads a script and produces Atlases for the writer |
| **Reader** | Reads Atlases and runs the Reader checks |
| **Proposer** | Offers changes for the writer's review, and records bindings and depictions |
| **Annotator** | Adds its own namespace to an Atlas without reading the script |
| **Likeness registry** | Keeps persons and their terms, and issues consent claims |
| **Sealer** | Seals claims and verifies seals |
| **Seal registry** | Keeps a log of sealed entries and publishes its head |
| **Witness** | Signs a seal registry's head after checking it |

SPEC.md section 12 says what each role has to do.

## Stewardship

ARCLIVE is developed in the open and held in stewardship through the [Legacy Impact Futures Trust](https://legacyfutures.org), so the standard belongs to the people and organizations that build on it, not to any single implementer. It follows the model of the [Metistry open specification](https://github.com/Metistry-Dev/metistry): the trust holds the copyright, conformance is self-certified against a public suite, and no implementer can gatekeep the standard. See SPEC.md section 13.

Each structure profile names its steward publicly. Any story methodology may publish a profile on the same terms.

### Building with ARCLIVE

* **[Corale](https://corale.net/atlas)**: A service that runs the open ARCLIVE issuer: a tool sends a script and gets an Atlas back. In early access, on request.
* **[Personance](https://personance.co)**: Lets people set the terms for their own likeness. Consent claims tied to a story's scenes are in testing.
* **[StoryFlow](https://storyflowlabs.com)**: Issues Atlases and publishes the Anchor Beats profile. A free Atlas tool that runs in the browser is in testing.

The project's trustee has provided example implementations for public review.

To be listed, open an issue with a name, a link and one sentence. The Trust lists any implementation on the same terms. Two seats are open: seal registry operator and witness.

The example implementations are in [`kit/`](kit/). StoryFlow Labs contributed the script converter ([`kit/convert/`](kit/convert/)).

## License

Copyright 2026 Legacy Impact Futures Trust.

* Specification text and profiles: Creative Commons Attribution 4.0 International ([LICENSE-CC-BY-4.0.txt](LICENSE-CC-BY-4.0.txt)).
* Schemas, examples and tools: Apache License 2.0 ([LICENSE](LICENSE)).

This mirrors the license split OMC uses. See [NOTICE](NOTICE).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Every commit carries a Developer Certificate of Origin sign-off (`git commit -s`), as in the Metistry repository. Report a security problem as [SECURITY.md](SECURITY.md) says.
