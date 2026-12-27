# ARCLIVE Specification

**Version 0.2.0 (draft), December 2026**

Copyright 2026 Legacy Impact Futures Trust. Licensed under CC BY 4.0.

A strict story-side profile of the MovieLabs Ontology for Media Creation, with additions: elements cited to their lines, identifiers kept from draft to draft, consent and proof.

`CHANGELOG.md` says what each version holds.

---

## 0. Status and conventions

This is a working draft. It has not been reviewed by any implementer, and nothing in it is stable.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used as described in RFC 2119 and RFC 8174.

An **implementer** is any person or organization whose software reads or writes ARCLIVE documents. A **role** is what an implementer does, such as issuing an Atlas or reading one. The roles are in section 12, and an implementer may take several. The rules here name roles, never companies.

Markers:

* **[review]**: under review. This text may change before version 1.0.
* **[decide]**: an open decision, listed in section 16.

**Atlas.** An **Atlas** is the whole file that records one story's world.

**Issuer and Reader.** An **issuer** reads a script and produces an Atlas. A **Reader** reads an Atlas. "Issuer" with no other word always means the issuer of an Atlas. The party that issues a claim is written "the claim's issuer".

**Two kinds of registry.** This specification never says "registry" alone. A **seal registry** keeps a log of sealed entries (2.2). A **likeness registry** keeps people's policies and issues consent claims (section 7).

**Attributes, variants and looks.** An element has **attributes**. An attribute is one of three kinds: a **description**, a **condition** or a **use** (5.2). A **variant** is an element in one condition (5.11). A character's **look** in a scene is its variant there and the things worn or held by it there (5.6). "State" is an ordinary word here and names no record.

---

## 1. Purpose and scope

An Atlas is one shared, living record of a story's world: what exists inside the story, and when, as the pages of its script give it. Other documents stand beside it, each apart from the story's world: how the story is shaped, what a person agreed to, and who wrote it (3.1).

### 1.1 Goals

1. Let any tool read the same story world and stay consistent with it.
2. Let a writer stay the authority over the story while others work from it.
3. Tie a person's consent to the specific story it covers, and keep that consent current as the story changes.
4. Record authorship and consent in a form designed to be legible to counsel and courts. **[review]**

### 1.2 Non-goals

* ARCLIVE does not define how a story is analyzed. How an implementation analyzes a story, and any measure it computes, is analysis. It is never part of an Atlas's world. An implementation decides for itself whether to publish any of it, under its own label. Section 1.4 says where each part sits.
* ARCLIVE does not require any one story methodology. Methodologies enter as structure profiles (section 6).
* ARCLIVE does not store biometrics, raw likeness media, compensation amounts, or the uses a person rules out.
* ARCLIVE is not a rendering format, a shot list format or an editorial timeline format.

### 1.3 The story's own terms

**An Atlas describes the world the script tells.** It says who is in it, what is in it, when and where things are, and how the pages describe them. It never names a department or a technique, and it never decides how a scene will be realized.

| Question | What an Atlas records, wherever the script states it |
|---|---|
| **Who** | People, groups of people, and kinds of people |
| **What** | Things, what a person wears, what a person does, what is heard, and what happens |
| **When** | The time of a scene, the order the story happens in, and the order it is told in |
| **Where** | Places, and places inside places |
| **How** | The manner, condition and description the pages give |

An Atlas uses the word on the left. It never uses the words on the right.

| The story has | Never written in an Atlas as |
|---|---|
| an action, a movement, a way of moving | a stunt, fight choreography, motion capture |
| a sound | a sound effect |
| an event: a storm, a power cut | a special effect, a visual effect |
| a mark on a person's body | makeup |
| what a person wears, clothing | wardrobe, a costume |
| a thing | a prop |
| a place | a set, or a location as a place to shoot |
| a person, a character | a cast member, casting |

Whoever realizes the story chooses how. One production may perform a throw, another may draw it, and a third may generate it. The throw in the Atlas is the same throw. Section 3.3 says how the story's words match the narrative classes of OMC, and how a Reader maps them again for its own work.

### 1.4 Three layers

Story data sits in three layers. This specification holds the first, carries the second, and leaves the third out.

| Layer | What it holds | Where it is | Who can read it |
|---|---|---|---|
| **1. The world** | People, places, things, clothing, actions, sounds, events, and the two orders: told and story (5) | The Atlas | Anyone with the file |
| **2. Published results** | What an implementer chooses to add under its own label, such as the terms of a structure profile and where they land | A structure record (6), or the implementer's namespace (14). It travels with the Atlas. | Anyone with the file |
| **3. An implementer's own analysis** | How a result was reached | Only inside the implementer's own system | Only the implementer |

The third layer is not included, and it is compatible:

* An Atlas is complete and valid with no layer 2 and no layer 3.
* A private analysis can point at an Atlas by its identifiers and its fingerprints (3.2, 3.4), so it can tell what changed from draft to draft. It needs no field in this specification to do so.
* Its results can be published in layer 2, with an attestation (6.3) that says `method: analysis` and which version made them, and nothing about how.
* This specification has no field, term, example or placeholder that describes what a private analysis measures.

An invented example of layer 2. An implementer's method divides every story into four seasons. It publishes a structure profile with four terms, and a structure record that places `winter` at scene 31, by `analysis`, version 2. How the implementer found the winter is not in the record.

---

## 2. Architecture

### 2.1 Foundations

| Part | Foundation | ARCLIVE adds |
|---|---|---|
| World | The narrative elements of the [MovieLabs Ontology for Media Creation](https://github.com/MovieLabs/OMC) (OMC), v2.8 | Citations to the lines, grades, identifiers kept from draft to draft, kinds with members, told order and story order, changes with causes, depth, the tag `essential` |
| Structure | (none) | Strands, structure profiles, structure marks, pulses |
| Consent | OMC `Depiction` (portrayal); the CAWG Consent Assertion (draft) | Usage policies, briefs, consent claims pinned to Atlas versions |
| Proof | [Metistry open specification](https://github.com/Metistry-Dev/metistry) | Authorship and consent claims, proposals and commits, what is sealed |

ARCLIVE MUST NOT redefine an entity OMC already defines. Every world record has an OMC form (3.3).

### 2.2 Seal registries

A **seal registry** keeps a log of sealed entries. Entries are added and never changed. It is a spine, not a store. For each entry it holds:

* the seal's digest,
* the fingerprint of the sealed document (3.4),
* the identifier of the key that signed the seal,
* the address where the document is served,
* the time the seal registry received it.

A seal registry holds no document and no name. Nothing in an entry identifies a person or a production. The party that sealed an entry is identifiable through the keys it publishes (8.5).

**What it is for.** A claim outlives the party that issued it. If that party stops serving the claim, anyone who kept a copy can show it is the sealed one: the copy's fingerprint is in a seal registry's log, with the time the seal registry received it.

**The log.** The log is a tree of fingerprints, built as RFC 6962 section 2 describes. Each entry, in the form of RFC 8785, is a leaf. Fingerprints are joined in pairs, level by level, up to one **tree fingerprint** for the whole log. An entry's position is its leaf number. Two short proofs come from the tree:

* an **inclusion proof** shows that one entry is in the log under a given head,
* a **consistency proof** shows that a later head only adds to an earlier one.

Neither proof contains an entry.

**The head.** A seal registry publishes its **head** at a fixed address: the log's name, the number of entries, the tree fingerprint, and the seal registry's signature over the three. A head has the form of a checkpoint (c2sp.org/tlog-checkpoint).

**Witnesses.** A **witness** keeps the last head it signed for each log it follows. Given a new head and a consistency proof from the head it holds, a witness checks the proof and adds its own dated signature (c2sp.org/tlog-witness, c2sp.org/tlog-cosignature). A new witness SHOULD sign with ML-DSA-44, as tlog-cosignature recommends. A witness sees heads and proofs. It never sees an entry. A witness MUST NOT sign a head that does not extend the last head it signed for that log.

A seal registry MUST say, where it publishes its head, which witnesses sign its heads, or that none does.

A seal registry SHOULD ask its witnesses to sign every head it publishes. A seal registry MAY be a witness for another seal registry. Anyone may be a witness without running a seal registry.

A witness's signature shows two things: the log has only grown, and every party that relies on that witness was shown the same log. Its date shows that every entry under that head existed by then. It shows nothing about what the entries are. A head with no witness's signature rests on the seal registry's signature alone.

This is the pattern of certificate transparency. It is not a blockchain. There is no shared ledger, no token and no vote, and each seal registry answers for its own log.

**Answering.** Given a seal's digest or a document's fingerprint, a seal registry returns the entry, its inclusion proof, and the head the proof leads to, or says it has none. The answer shows nothing about any other entry or any other party.

**What is public.** The head, the witnesses' signatures on it, and the totals the seal registry chooses to publish. A seal registry MUST NOT offer a listing of its entries and MUST NOT publish a figure for a single party. A party MAY list its own entries, after it shows it holds the key that sealed them.

**More than one.** The Legacy Impact Futures Trust owns and runs the ARCLIVE seal registry. The keys that sign its heads are held on accounts the Trust owns. Anyone may run a seal registry that conforms to this section. A party that seals an entry MAY log it with more than one.

**Without a seal registry.** An Atlas or a claim does not need a seal registry to exist or to travel. A seal can be checked against the published keys of the party that made it, with no seal registry at all.

**Mirrors.** Each implementer mirrors only the context it needs. A render tool mirrors the elements and scenes it draws. A likeness registry mirrors the scenes a consent covers. Mirrors MUST treat the Atlas's identifiers as authoritative and MUST record their own asset identifiers as bindings (5.10), never as replacements.

Records are permanent but correctable. Corrections, revocations and new versions are appended as linked entries. Nothing is overwritten.

### 2.3 Metistry terms used here

The Proof part of ARCLIVE follows the Metistry open specification, and does not restate it. A reader needs four terms:

| Term | Meaning in ARCLIVE |
|---|---|
| [Atomic State Entry](https://github.com/Metistry-Dev/metistry/blob/main/spec/02-terminology.md#atomic-state-entry), in the [PROVES](https://github.com/Metistry-Dev/metistry/blob/main/spec/02-terminology.md#proves) structure | The shape of an ARCLIVE change (5.7) |
| [Nexus Seal](https://github.com/Metistry-Dev/metistry/blob/main/spec/02-terminology.md#nexus-seal) | What seals a claim (8.5) |
| [Meta Key](https://github.com/Metistry-Dev/metistry/blob/main/spec/02-terminology.md#meta-key) | A link to evidence an Atlas does not hold (8.6) |
| [Attesting Party](https://github.com/Metistry-Dev/metistry/blob/main/spec/02-terminology.md#attesting-party) | A signatory to consent or authorship (7.5, 8.2) |

An implementation does not need to run Metistry software to conform to ARCLIVE. "Metistry" and "Nexus Seal" are trademarks of their owner and are used here descriptively.

---

## 3. Documents and identifiers

### 3.1 Documents

ARCLIVE has five documents. Each is JSON and names its kind in a `document` member. The schemas are `schema/atlas-0.2.schema.json` for an Atlas and `schema/claim-brief-0.2.schema.json` for a claim and a brief.

| `document` | Issued by | Holds |
|---|---|---|
| `atlas` | An issuer, for the writer (3.5) | The work, its world, and the writer's authorship record |
| `structure` | An issuer, an analysis or the writer | How the story is shaped (6), apart from its world. It names the Atlas version it marks (6.3). |
| `proposal` | Any implementer | Changes offered for the writer's review (8.3) |
| `brief` | A production | A request to portray a character in named scenes (7.4) |
| `claim` | A likeness registry, or an Atlas's issuer | One sealed claim about an Atlas: consent or authorship (8.2) |

An Atlas has these top-level members:

| Member | Required | Contents |
|---|---|---|
| `document` | Yes | `atlas` |
| `arclive` | Yes | The version of this specification, `"0.2.0"` |
| `id` | Yes | The Atlas's identifier (3.2) |
| `version` | Yes | The version of the Atlas this document is: a whole number, written as text. Versions are compared as numbers, so `10` is later than `9`. |
| `work` | Yes | The creative work (section 4) |
| `world` | Yes | The story's world (section 5) |
| `issuer` | Yes | Who issued this Atlas (3.5) |
| `parent` | For every Atlas but the first | The Atlas this one started from (3.6) |
| `corrections` | No | What this Atlas corrects in its parent (3.7) |
| `structures` | No | Structure records that travel with this Atlas (below) |
| `citations` | No | `by-block` when the Atlas carries no quotes (5.3) |
| `proof` | No | The writer's authorship record and the provenance of the draft (8.1), and `commits` (8.3) |
| `extensions` | No | What implementers add, by namespace (14) |
| `detached` | No | Extension blocks whose record has left the Atlas (14) |
| `assumptions` | No | What the issuer took for granted where the pages do not say (3.8) |

An Atlas's own records hold no structure marks. A mark is a reading of the story, and an Atlas records what the pages show (5.1). A structure record is a document of its own, and it names the Atlas version it marks (6.3).

**What an implementer adds travels with the Atlas.** An issuer, an analysis or a later service may add to an Atlas. Whatever it adds carries its label: its namespace, for an extension (14), and its profile and its attestation's `method`, for a structure mark (6.3).

* What is added travels with the Atlas wherever the Atlas goes.
* Anyone holding an Atlas MAY take a namespace or a structure record out. What is left is still a valid Atlas, with the same document fingerprint (3.4).
* A mark or a reading the writer has not confirmed is shown as a reading, under its label, and never as the writer's.

**How a structure record travels.** An Atlas MAY carry its structure records in the top-level member `structures`, a list of whole structure documents. A structure record MAY also travel as a file of its own. Either way it names the Atlas version it marks, so it can be checked against the Atlas. `structures` sits beside `world` and never inside it: the world records and the structure marks stay apart, each under its own label.

An Atlas has no People part. Consent is a claim a person makes about an Atlas. A likeness registry issues it and keeps it.

### 3.2 Identifiers

Every Atlas, element, fact, scene, moment, change, variant, claim, proposal and commit has an `id`. An `id` is a URI.

An Atlas's identifier is given by its issuer: a `urn:uuid:` identifier, or an https address under the issuer's own domain. A seal registry issues no identifiers.

**An identifier is given once.** An element's identifier is assigned when the element is first recorded and is never built from a name. The element keeps it in every later version of the Atlas, whatever the script then calls it. An issuer that is given an existing Atlas MUST start from it and MUST keep the identifier of each thing that is still in the script, whoever issued the earlier Atlas (3.6). A consent names a character by this identifier (7.5), so a character that is renamed keeps its consents. The same holds for the identifier of a scene, a variant, a fact and a change. Each is random. None is a count or a position, so a record added above another never renumbers it.

Elements and scenes MAY also carry `identifiers`: other identifiers for the same record, such as those a studio pipeline already assigned. Each is `{ identifierScope, identifierValue }`, the shape OMC uses.

### 3.3 ARCLIVE and OMC

OMC separates a story from its realization. Its **narrative elements** (Character, Narrative Location, Narrative Prop, Narrative Wardrobe, Narrative Audio and others) belong to the story. Its production elements depict them. ARCLIVE is a **strict story-side profile of OMC, with additions**:

* It uses OMC's narrative classes only, under the story's own words (1.3).
* It never uses a production class, and never a subclass that implies a technique.
* It adds what a record needs to be followed back to the pages and from draft to draft: elements cited to their lines, identifiers kept across drafts, kinds with members, depth, the tag `essential`, consent and proof.

**The binding table.** The definitions are OMC's own, from *OMC Part 2: Context*, version 2.8 (December 6, 2024), by Motion Picture Laboratories, Inc. (MovieLabs), used under the Creative Commons Attribution 4.0 International license. MovieLabs does not endorse this specification.

| In an Atlas | The story's word | OMC class | OMC's definition | OMC-JSON v2.8 |
|---|---|---|---|---|
| `character` | a person | Character | "A sentient entity (usually a person, but not always) in the Script whose specific identity is consequential to the narrative. A Character is generally identified by a specific name." | `Character` |
| `place` | a place | Narrative Location | "A location specified or implied by the narrative." | `NarrativeLocation` |
| `thing` | a thing | Narrative Prop, a Narrative Object | "A Prop as specified or implied by the narrative" | `NarrativeObject`, `narrativeProp` |
| `thing`, `subtype` `vehicle` | a vehicle | Narrative Vehicle | "Any mode of transport specified or implied by the narrative." | `NarrativeObject`, `narrativeVehicle` |
| `thing`, `subtype` `furnishing` | what furnishes a place | Narrative Set Dressing | "Set Dressing as implied or specified by the narrative." | `NarrativeObject`, `narrativeSetDressing` |
| `thing`, `subtype` `greenery` | plants and ground | Narrative Greenery | "Plant material and terrain-building material described or implied in the narrative…" | `NarrativeObject`, `narrativeGreenery` |
| `clothing` | what a person wears | Narrative Wardrobe | "The clothing for a Character in the narrative." | `NarrativeWardrobe` |
| `sound` | a sound | Narrative Audio | "A significant sound in the narrative" | `NarrativeAudio`, `narrativeAudio` |
| A scene | a scene | Narrative Scene | "Taken from the narrative itself and traditionally defined by creative intent and various kinds of unity (e.g., time, place, action, or theme)." | `NarrativeScene` |
| `group` | several people together | No clean match | | `Context`, `arclive:group` |
| `action` | what a person does | No clean match | | `Context`, `arclive:action` |
| `event` | what happens, and nobody does it | No clean match | | `Context`, `arclive:event` |
| `world-rule` | what holds for the whole world | No clean match | | `Context`, `arclive:world-rule` |

**Where there is no clean match.** ARCLIVE does not force one. The record travels as a `Context` whose `contextType` is `narrative`, which OMC says "covers the abstract concept of the who/what/where/when that together make up the narrative", with its ARCLIVE kind in `contextCategory`.

* **An action.** OMC's Special Action is "A performed action or set of actions that requires additional supervision, expertise, or equipment." Whether an action requires them is a question of how it is realized. An Atlas does not answer it.
* **An event.** OMC has classes for effects, which say how something is made to happen on screen. An Atlas says only that it happens in the story.
* **A group.** OMC's Extra is a character "whose specific identity is minimally consequential to the narrative". A group in an Atlas may matter a great deal.
* **A kind with members** (`is_kind`, 5.1). The kind and each member take the class of their own kind of element. The link between them is ARCLIVE data.
* **A mark on a person's body** (`mark`, 5.2) is a fact about the character and travels in the character's ARCLIVE data. OMC's Narrative Makeup and Narrative Hair are defined by the work of preparing an actor, so an Atlas uses neither.

Narrative Sound Effect, Narrative Music, Special Action and its kinds, Effect, Narrative Hair, Narrative Makeup and Narrative Prosthetics are never written by an issuer.

**The story side only.**

1. The binding above is the standard's own mapping, and it is the only one in the standard.
2. The story side can be mapped again. A Reader MAY hold any other mapping, for generative video, for computer animation, for a stage or for a set, in the Reader's own tool or in its own namespace (14). Appendix B gives three examples.
3. The core of an Atlas never carries a choice of technique.

**How a record becomes an OMC entity.** One element is one OMC entity, whatever its names, whatever condition the script puts it in and whoever uses it. A piece of clothing with three variants, worn by two characters, is one `NarrativeWardrobe`. A place that three headings name is one `NarrativeLocation`.

1. Its ARCLIVE identifier becomes the first entry of OMC's `identifier` array: `identifierScope` is the URI scheme and `identifierValue` is the rest. Its other `identifiers` follow.
2. Fields OMC defines are filled natively, so OMC tools read them without knowing ARCLIVE.
3. All remaining ARCLIVE data goes in one `customData` item, whose `domain` is `arclive.org` and whose `namespace` is `arclive`.

| ARCLIVE | In OMC form |
|---|---|
| The Atlas and its work | `CreativeWork`: `creativeWorkTitle`, `creativeWorkType` |
| A character's first name | `characterName.fullName` |
| Any other element's first name | `name` |
| A scene's number, setting and time | `sceneNumber`, `slugline` |
| Who and what is in a scene | The scene's `Context.features`. How each is present, its variants and its uses there (5.6) are ARCLIVE data. |
| A thing a character wears or holds | The character's `Context.needs`. The use itself (`worn_by`, `held_by`, `location`) is ARCLIVE data. |
| An element's `variants` (5.11) | ARCLIVE data. OMC's text says of a jacket that is new in one scene and singed in another that in the narrative it is the same jacket, and leaves its states there to description. |
| A place's `within`, a scene's `when` and moment, `member_of`, `is_kind`, `essential` | ARCLIVE data |
| A binding (5.10) | `Depiction`, whose depicter is the production's `Asset`. A variant's identifier rides in its ARCLIVE data. |
| A portrayal (section 7) | `Depiction` with `depictionType` `portrayal` |

A production's builds are OMC Assets: one coat, a second in another size, a room that was built. Each is joined to the element by a Depiction, and OMC's own Asset variants record how one build differs from another. None of them is an ARCLIVE variant (5.10).

The conversion is lossless in both directions and is implemented in `tools/atlas_omc.py`. When an OMC field and the ARCLIVE data disagree (for example, another tool renamed a character), the OMC field wins on conversion back. Implementers SHOULD exchange Atlases in Atlas form and SHOULD be able to produce OMC form for studio pipelines.

### 3.4 Fingerprints

Three fingerprints are defined. Each is written as the method's name, a colon, and the digest in lowercase hexadecimal.

**The words of a block.** A **block** is one paragraph of the script. Its `kind` is `heading`, `action`, `character`, `parenthetical`, `dialogue`, `transition` or `other`. A block's text leaves out scene numbers, revision marks, page breaks, and the "more" and "continued" marks a page layout adds. Its words are found in five steps:

1. Normalize the text to Unicode form NFKC.
2. Lowercase it, by Unicode's full lowercase mapping with no language setting.
3. Normalize to NFKC again.
4. Replace each run of characters that are not letters, marks or digits (Unicode general categories L, M and N) with one space.
5. Remove a space at the start or the end.

Formatting, capitals, punctuation, white space and line endings therefore never change a block's words. A paragraph with no words left after these steps is not a block.

**The source format changes nothing.** An Atlas names no file format. An issuer first turns its source, whatever the format, into blocks of the seven kinds, and fingerprints only those. One script in two formats, a Fountain file and a Final Draft file of the same draft, or a PDF of it, gives the same scene splits, the same block kinds, and the same block and scene fingerprints.

**The recipe.** The words rule above, the seven kinds, and the page rules below make a **fingerprint recipe**, and recipes are numbered. An Atlas names the one it used in `work.script.recipe`. A Reader compares block and scene fingerprints only between Atlases of the same recipe, and an issuer starting from a parent of another recipe issues the parent again from its pages and salt first, since every scene would otherwise look changed. Any change to these rules is a new recipe. This version defines **recipe 1**:

| Rule | A reader turns its source into blocks so that |
|---|---|
| R1 | a scene starts at a heading that begins INT, EXT, EST, INT./EXT., EXT./INT. or I/E, or that the source marks as a heading |
| R2 | a scene number on either side of a heading is the scene's number, never part of its words |
| R3 | a shot (ANGLE ON, CLOSE ON, INSERT, someone's POV, BACK TO SCENE, LATER and the like) never starts a scene and is never a character |
| R4 | an INTERCUT line never starts a scene and is never a character |
| R5 | what a page layout adds is left out: (MORE), (CONTINUED), CONTINUED:, page numbers, revision marks in the margin |
| R6 | a character's (CONT'D) is left out of the cue |
| R7 | an omitted scene is a scene with no words that keeps its number |
| R8 | a parenthetical is words wholly in parentheses; a paragraph that goes on after the closing parenthesis is dialogue |
| R9 | one speech is one block: dialogue that follows dialogue with nothing between them is joined to it |
| R10 | a paragraph that is only a standard transition phrase is a transition, from a closed list compared by words: FADE IN, FADE OUT, FADE TO, FADE TO BLACK, FADE TO WHITE, FADE UP, CUT TO, CUT TO BLACK, SMASH CUT TO, MATCH CUT TO, JUMP CUT TO, HARD CUT TO, QUICK CUT TO, TIME CUT, DISSOLVE TO, MATCH DISSOLVE TO, CROSS DISSOLVE TO, WIPE TO, IRIS IN, IRIS OUT. A line someone speaks keeps its kind. |

A script with no heading has no scene, and an issuer refuses it rather than issue an Atlas with none.

**Block fingerprint.** HMAC-SHA-256, keyed with the Atlas's salt, over the UTF-8 bytes of the kind, one line feed (U+000A), and the words. Written `hmac-sha256:` and the digest.

**Scene fingerprint.** SHA-256 over the UTF-8 bytes of the scene's block fingerprints, heading first, in script order, joined by one line feed. Written `sha256:` and the digest. The script's fingerprint in `work.script.hash` is made the same way, over every block of the script.

**Document fingerprint.** SHA-256 over the document in the form of RFC 8785 (members sorted by name, no white space, UTF-8), leaving out its `seal` member, its `structures` and `detached` members, and every `extensions` member wherever it sits. Written `sha256:` and the digest. Claims and briefs hold whole numbers only.

What is added under a label (3.1) is left out so that adding it, carrying it or taking it out never changes the fingerprint of the document it travels with. A seal, a claim or a `parent` made over the Atlas still matches after a namespace or a structure record is added. Each structure record has its own document fingerprint, and a namespace's owner may seal its own block (14). **[review]**

**The salt.** An issuer makes 32 random bytes when it issues the first Atlas of a script, and uses them for every version. An issuer that starts from a parent uses the parent's salt when it is given it (3.6). The salt is never in an Atlas, a brief or a claim. It travels only with the pages, to a party that is given the pages. A likeness registry that is given pages MAY be given the salt with them. Without it, nobody can test a guess at a line against a fingerprint. Comparing two versions needs no salt.

**The salt is the writer's.** An issuer MUST give the writer the salt with the Atlas on request, in a file the writer can hand to another issuer, and MUST say that whoever holds it and the Atlas can test a guess at a line of the script.

**Pages fingerprint.** The pages of a brief are a list of scenes in script order. Each is `{ scene, blocks }`, and each block is `{ kind, text }`, with no other members. Before the list is fingerprinted, each `text` has every carriage return and line feed pair, and every lone carriage return, replaced by one line feed, and is then normalized to Unicode form NFC. Nothing else in it changes. A text with half of a surrogate pair is refused. The fingerprint is SHA-256 over the UTF-8 bytes of the list in the form of RFC 8785, written `sha256:` and the digest.

The pages fingerprint shows that the pages received are the pages the brief names. It does not show that they are the Atlas's pages. The block fingerprints show that, with the salt. A likeness registry that is given the salt MUST check both.

The test vectors are in `vectors/`. Two implementations MUST give the same fingerprints for the same blocks and salt.

### 3.5 Issuers and Readers

An **issuer** reads a script and produces an Atlas, for the writer. A **Reader** reads an Atlas. This specification keeps the two words apart. An issuer is never a party that only reads, and a Reader never produces an Atlas. One implementation MAY be both.

"Issuer" with no other word means the issuer of an Atlas. The party that issues a claim is the claim's issuer (8.2).

**What this specification sets, and what it leaves alone.** It sets what an Atlas contains (sections 3 to 6) and which checks an Atlas passes (12.1). It does not set how an Atlas is made. An issuer MAY use any method:

* software that a studio or a writing tool runs,
* a model that an independent writer runs on the writer's own machine,
* work by hand.

An issuer chooses its own method and its own order of work.

**Depth.** An Atlas states how far it goes, in `work.depth`. There is one depth for the whole Atlas.

| `depth` | What the Atlas holds |
|---|---|
| `pages` | The scenes, their headings, their block and scene fingerprints, the speaking characters from the cues, and the places from the headings |
| `inventory` | Also every person, place, thing and piece of clothing the pages name as part of the world, and every action, sound and event listed because it is essential (5.1), each with its kind, its names and the scenes it is in |
| `states` | Also facts, changes, uses and variants (5.2, 5.7, 5.11) |

A Reader MUST NOT read a missing record as absent from the script when the depth does not reach that kind of record. An Atlas at `inventory` says nothing about conditions. The depth says how far an Atlas goes, never how good it is.

**How it was made.** An Atlas says, for each part it holds, whether it was made by rules, by a person, by a model, or by a mix of these, in `work.made`. It names no product and no model. A part a person corrected after rules or a model made it is `mix`. The parts are `scenes`, `elements`, `appearances` and `states`. `essential` says the same of the tag (5.1), and is there only when somebody or something went through the whole list for it. `work.depth` and `work.made` are inside the document fingerprint (3.4).

An invented example, a list that rules made and nobody has checked:

```json
{ "work": { "depth": "inventory",
            "made": { "scenes": "rules", "elements": "rules", "appearances": "rules", "essential": "rules" } } }
```

The same list after a person went through it:

```json
{ "work": { "depth": "inventory",
            "made": { "scenes": "rules", "elements": "mix", "appearances": "mix", "essential": "mix" } } }
```

**Only the pages.** An issuer records only what the pages state. Nothing comes from a produced film, a source novel, or what is known about the title. A name, a join or a condition that the pages do not support is not recorded, even when it is true of the film.

**What, never why.** An Atlas records what the pages show. It never says that a thing is a clue, a turning point or a symbol. It MAY say that an element is essential (5.1), and never why. Why a detail matters is a reading of the story and is never in the Atlas's world. An implementer MAY publish a reading of its own, under its own label (1.4).

**An Atlas names its issuer.**

| Member | Required | Meaning |
|---|---|---|
| `issuer.id` | Yes | A URI the issuer keeps: an https address under its own domain, or a `urn:uuid:` identifier |
| `issuer.name` | No | The issuer's name, for a person to read |
| `issuer.with_writer` | No | `false` when the Atlas was made without the writer taking part, as an example made from a released film is. A structure record carries the same member (6.3). |

An Atlas whose `issuer.with_writer` is `false` carries no authorship claim, and a Reader says that the writer took no part.

Each record already names who recorded it, in `by` (5.2): `script` for what the script states, `writer` for what the writer declares, and an envoy for a reading. An issuer's own readings carry an envoy name in the issuer's namespace.

**Compatible.** Two Atlases are compatible when each conforms to the schema of the specification version it names and passes the Reader checks of 12.1. Who issued an Atlas, and by what method, makes no difference to a Reader. This specification gives no issuer a standing that another lacks.

**What compatibility does not promise.** Two issuers that read one script, each with no parent, MAY record it differently. One names a thing the other leaves out, and each gives its own identifiers. Both Atlases can conform. An Atlas is joined to a later one by the parent rule (3.6), and by nothing else.

### 3.6 Parent **[review]**

The first Atlas made for a script has no parent. Every Atlas after it names the Atlas it started from.

| Member | Required | Meaning |
|---|---|---|
| `parent.id` | Yes | The parent Atlas's identifier |
| `parent.version` | Yes | The parent's version |
| `parent.fingerprint` | Yes | The parent's document fingerprint (3.4) |
| `parent.salt` | Yes | `kept` when this Atlas's fingerprints are keyed with the parent's salt. `new` when they are not. |

**An existing Atlas is the parent of every later one.** Once an Atlas has given its identifiers, they are the identifiers of those things for good. An issuer that is given an existing Atlas of the work MUST start from it, whoever issued it:

1. It names that Atlas in `parent`.
2. It keeps the identifier of every element, scene and variant that is the same thing in the new Atlas, whatever the script now calls it.
3. It gives a new identifier only to a thing the parent does not hold. A new identifier is random and is never built from a name (3.2).
4. It carries every element of the parent into the new Atlas. An element the script no longer shows is marked `retired` and is never deleted. A retired identifier is never given to another thing. It carries every omitted scene, with its records, as 5.12 says.
5. It carries forward, unchanged, every record whose `by` is `writer`, every `declared` fact, and every reading the writer confirmed, for as long as the lines the record cites are in the script. The writer's rejections are carried the same way (3.7). It carries every entry of an element's `renamed` (5.1).
6. For a scene whose fingerprint is the same as in the parent, it carries forward every fact, change and `when` of the parent that cites the scene, each with its identifier. It leaves one out, or adds one, only by a correction (3.7).
7. It carries every extension block, structure record and `detached` entry of the parent that it does not know, unchanged (14).

**What a carried change keeps.** A carried change keeps its identifier, its element, its attribute, its scene, its line, and what the line does: the conditions it adds and ends, or the use it gives. Its `prior` and `result` also rest on the scenes before it. When an earlier scene changed, an issuer works them out again, and that is not a correction. The change stays even when its `prior` and `result` are then the same, because its line is still in the script.

**A scene read again.** When a scene's fingerprint changed, the issuer reads the scene again. A fact or change of the parent that cites the scene SHOULD then be kept, with its identifier, when the words it quotes are still in the scene and the new reading records nothing for the same element's same attribute at the same line. A record kept this way is marked `carried: true`: it was kept from the parent, not found again. A record the new reading finds again is written without the mark. A Reader treats a carried record like any other, and MAY show the writer which records were not found again.

**Stable results.** Rule 6 is a requirement. The same pages give the same records, from one version to the next and from one issuer to the next. An issuer reads again only the scenes that changed. Two runs of one issuer over the same pages with the same parent MAY differ only in their corrections, and every correction is listed.

**One issuer, then another.**

* The same issuer that makes the next version keeps the Atlas's `id` and raises `version`.
* A different issuer MUST give the new Atlas a new `id`. It cannot serve the first issuer's address or speak for its version numbers. `parent` joins the two.
* Two Atlases that name one parent are two branches. Neither replaces the other. The writer decides which one goes on (section 9).

**The salt goes with the pages.** A writer who moves to another issuer hands over the parent Atlas, the pages and the salt (3.4). An issuer that is given the salt MUST use it and writes `salt: kept`, so a scene that did not change keeps its fingerprint. An issuer that is not given the salt makes a new one and writes `salt: new`. Then no fingerprint can be compared with the parent's, rule 6 cannot be applied or checked, and a likeness registry treats every scene in scope as changed (7.7).

**What keeps its tie.** A binding names an element and a variant by identifier (5.10). A consent names a character and its scenes by identifier (7.5). The identifiers are kept, so each keeps its tie when a writer moves from one issuer to another.

### 3.7 Corrections **[review]**

An issuer may disagree with the parent. It may find two elements that are one thing, one element that is two things, a thing recorded as clothing, or a condition recorded from a line that does not state it.

**What an issuer MUST NOT correct.** A record whose `by` is `writer`, a `declared` fact, or a reading the writer confirmed. An issuer that disagrees with one of these offers a Proposal (8.3). And an identifier never moves to a different thing.

**What an issuer MAY correct.** A record the parent's issuer read from the script (`by` is `script`), and a reading that is not confirmed (`by` is an envoy).

| `op` | When | In the new Atlas |
|---|---|---|
| `retire` | The element was never in the script, or the writer took it out | The element stays, with `status: retired` |
| `merge` | Two elements are one thing | The identifier that was given first stays. The other element is retired and carries `merged_into`. |
| `split` | One element is two things | The identifier stays with the thing the script shows first. The other thing gets a new identifier and carries `split_from`. |
| `kind` | The element's kind is wrong | The same identifier, with the new `kind` |
| `drop` | A fact, a change or a `when` whose cited line does not state it | The record is left out |
| `add` | The parent lacks a record, in a scene whose fingerprint did not change | The new record |

**How a correction is shown.** An Atlas lists every correction it makes to its parent, in `corrections`. Each entry holds identifiers and fixed choices, and no free text.

| Field | Required | Meaning |
|---|---|---|
| `op` | Yes | One of the six above |
| `target` | Yes | The parent's record. For `add`, the new record. |
| `into` | For `merge` | The element that stays |
| `new` | For `split` | The new element |
| `reason` | Yes | `not_in_script`, `same_thing`, `two_things`, `wrong_kind`, `not_stated`, `missing`, or `rejected` when the writer rejects the record |
| `cite` | For `split`, `drop` and `add`, and for every rejection | The line the correction rests on. For a rejection it also holds `block`, that line's block fingerprint. |
| `record` | For a rejection | What was rejected (below) |
| `by` | Yes | Who made it: an envoy name in the issuer's namespace, or `writer` |

The list covers one step. An Atlas lists the corrections to its own parent and no others, except the writer's rejections, which every later Atlas repeats. An Atlas whose records differ from its parent's only where the script changed has no `corrections`. An element that is retired because the script no longer shows it is not a correction.

**The writer decides.** The writer is the authority over the Atlas (section 9). A Reader SHOULD show an Atlas's corrections to the writer. The writer MAY reverse any of them in the next version. A correction whose `by` is `writer` is a writer's record under rule 5 of 3.6, and no later issuer undoes it.

**What names a merged or a split element.**

* A binding or a consent that names a merged identifier is read as naming the element in `merged_into`.
* After a split, a binding or a consent that names the original identifier stays with the original. It does not reach the new element.

**A writer's rejection stands.** When the writer rejects a record, the record stays out of every later Atlas, from any issuer, for as long as the line it came from is in the script.

A rejection is a correction with `by: writer` and `reason: rejected`. Its `op` is `drop` for a fact, a change or a `when`, and `retire` for an element. Its `record` says what was rejected, so an issuer that never held the record can tell when it has read the same one again:

| Field | Meaning |
|---|---|
| `record.element` | The element. Absent for a `when`. |
| `record.attribute` | The attribute, or `when`, or `element` for a whole element |
| `record.value` | What the line was read to say: the script's words, an identifier, the conditions it added, or the relation of a `when`. Absent for a whole element. |
| `record.off` | For a condition: the conditions the line was read to end |

An issuer that is given a parent:

1. MUST repeat each of the parent's rejections in its own `corrections` while the cited line is in the script. The entry keeps its `target`, `record`, `reason` and `by`. Its `cite` is written for the new Atlas.
2. MUST NOT record from that line the same attribute and value for the same element, under any identifier.
3. Leaves the rejection out once the line is gone. The same record read from a different line is a new record, and the writer may reject it again.

The line is in the script when a block has the fingerprint in `cite.block`. An issuer that was not given the parent's salt looks for the words in `cite.quote` instead. A whole element rests on every line that names it: its rejection stands while any line of the script does, and `cite` gives one of those lines.

The records of a rejected element leave with it. So do the records of other elements whose value or `of` names it. None of them needs an entry of its own.

**An issuer's own rejections.** A name an issuer looked at and left out, or a person using the issuer's tool said is not a thing, is not a writer's rejection. It stays in the issuer's own namespace (14), and never in the core.

A character who has lines in the script cannot be rejected, because the cues show the character. The writer may rename the character, or merge it with another.

Only the writer ends a rejection. The next version then leaves the rejection out, and lists the record it puts back as an `add` with `by: writer` and `target` the record's own identifier.

### 3.8 Assumptions **[review]**

The pages do not always say whether two names are one thing. A reader fills the gap from what is usual, or from what this story does. An Atlas MAY record what was assumed, in the top-level list `assumptions`. The list is inside the document fingerprint, since it changes what the records mean.

| Member | Required | Meaning |
|---|---|---|
| `name` | Yes | A short name for the assumption |
| `subtype` | Yes | `identity` (what makes two names one thing), `relevance` (what is in the world and is listed), `membership` (who belongs to what), `kind` or `pattern` (what this story does again and again) |
| `statement` | Yes | The assumption in the terms of the story's world, never in the terms of a program |
| `elements` | No | The elements it is about |
| `set_by` | Yes | `writer` when an owner declared it, `pattern` when the pages signal it and a person confirmed it, `default` when it is what is usual |

**Precedence.** What the pages state comes first and is no assumption. After that the writer's comes first, then a pattern, then a default. Where two are about the same elements and disagree, the one with less standing gives way.

An invented example:

```json
{ "assumptions": [
  { "name": "coats-differ", "subtype": "pattern", "set_by": "pattern",
    "statement": "A coat named again in a later scene is another coat.",
    "elements": ["el:coat-1", "el:coat-2"] } ] }
```

---

## 4. Work

The `work` member describes the creative work.

| Field | Required | Meaning |
|---|---|---|
| `title` | Yes | Working title |
| `kind` | Yes | `feature`, `short`, `series`, `micro-series`, `episode`, or `other` |
| `language` | Yes | BCP 47 tag |
| `script` | Yes | `{ hash, recipe, draft, pages_state }`: the fingerprint of the exact script this version was read from, the number of the fingerprint recipe (3.4), the draft's label when there is one, and the state of its pages when the file states it (5.12) |
| `depth` | Yes | How far the Atlas goes (3.5) |
| `made` | Yes | What made each part, by kind of method (3.5) |
| `episodes` | No | For series: an ordered list of `{ id, number, title }` |

For a series, scenes belong to episodes, and elements persist across episodes.

---

## 5. World

The `world` member holds the story's world, in lists of records that name each other by identifier.

| Member | Required | Holds |
|---|---|---|
| `attribute_list` | Yes | The version of the published attribute list the Atlas uses (5.2) |
| `elements` | Yes | Every element (5.1), each with its facts (5.2) and its variants (5.11) |
| `scenes` | Yes | Every scene (5.4), each with who and what is in it, in its own `elements` (5.6) |
| `moments` | Yes | The points in story time (5.5) |
| `changes` | No | What changes, and where (5.7) |
| `bindings` | No | Which implementer's asset realizes an element (5.10) |

A fact about the whole world, such as `period` or `country`, is on an element of kind `world-rule` (5.8).

### 5.1 Elements

An **element** is anything that exists inside the story's world. Its `kind` is one of nine, in the story's own terms (1.3):

| `kind` | What it is |
|---|---|
| `character` | A person, or an animal or another being the story treats as one |
| `group` | Several people together in a scene |
| `place` | Where a scene is set, or a place inside another |
| `thing` | Anything a person can hold, use or run into. `subtype` MAY say `vehicle`, `furnishing` or `greenery`. |
| `clothing` | Clothes and accessories made to be worn |
| `action` | Something a person does. Listed when it is essential (below). |
| `sound` | Something that is heard. Listed when it is essential. |
| `event` | Something that happens and that nobody in the story does, such as a storm or a power cut. Listed when it is essential. |
| `world-rule` | What holds for the whole world and not for one element (5.8) |

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | Given once (3.2) |
| `kind` | Yes | One of the nine |
| `subtype` | No | On a `thing` only |
| `names` | Yes | The first is primary. The rest are every other name the script uses for the element. For a place, each heading's own words for it are a name. |
| `facts` | At depth `states` | 5.2 |
| `within` | No | For a place: the place it is inside, as a room is inside a house, or the thing it is the inside of, as the back of an ambulance is inside the ambulance. A scene set in a place inside a thing has the thing in it (5.6). |
| `variants` | No | The conditions the script puts the element in (5.11) |
| `essential` | No | `true` when the element matters to the story by the test below. Never `false`. |
| `essential_by` | With `essential` | What gave the tag: `rules`, `person` or `model` |
| `by` | No | Who recorded the element: `script`, `writer` or an envoy, as on a fact (5.2) |
| `renamed` | No | The earlier names of the element that somebody confirmed (below) |
| `member_of` | No | A list of elements this one belongs to: a person's group, or the kind this element is one of (below) |
| `is_kind` | No | `true` on an element that stands for a kind and not for one person, thing or act |
| `count` | On a `group` only | How many are in the group, where the pages give a number |
| `one_per_scene` | No | `true` when the element is a different person in each scene |
| `real_person` | No | `true` when the element is a real person, living or dead, outside the story. Only the writer sets it. |
| `status` | No | `active` (the default) or `retired` (3.6) |
| `identifiers` | No | Other identifiers for the same record (3.2) |

**Two questions.** Whether something is listed and whether it is essential are asked apart.

1. **Is it in the world?** If the pages make it part of the story's world, it is an element. This keeps out only what is no element: a turn of phrase, a feeling, a camera direction, a part of a body that is still on the body. The sky, the light and the weather are not things, though a storm can be an `event`. A part of a thing that is already listed, such as the handle of a suitcase, is not listed apart from it.
2. **Is it essential?** An element is **essential** when it does at least one of these:
   * it turns or affects a storyline of a lead or supporting character,
   * it defines such a character, or how the character is portrayed,
   * it materially defines the world they are in, such as its time and place.

An element that is not essential stays in the Atlas. The people who walk past in a street are listed, and are not essential. A flyer someone is handed may look incidental in the scene that shows it and decide the ending.

**The tag carries no reason.** `essential` says that an element matters. It never says why. Why a thing matters is a reading of the story (1.4).

**Whether anybody looked.** A missing tag means "not essential" only when somebody or something went through the whole list. `work.made.essential` (3.5) says who or what did. When it is absent, a missing tag says nothing.

```json
{ "id": "el:tide-table", "kind": "thing", "names": ["the tide table"], "essential": true, "essential_by": "person" }
{ "id": "el:oilcloth", "kind": "thing", "names": ["an oilcloth"] }
```

**Actions, sounds and events.** Scripts are full of them, and most are never listed. An issuer lists an `action`, a `sound` or an `event` only when it is essential, or when the writer keeps it.

* **A named action is a kind.** When the pages name a sort of action, the sort is an element with `is_kind`, and each time somebody does it is a member, with its scene. An action done once is one element.
* **A sound is what is heard in the story**, whoever or whatever makes it.
* **An event is what happens and nobody does.** A person cuts the power: that is an action. The power fails: that is an event. A storm that runs through three scenes is one event, in three scenes.
* **A technique is never recorded.** None of the three has a subtype. How one will be performed, drawn, recorded or generated is not in the Atlas.

An invented example. A dancer's heel turn decides two contests, a foghorn warns a boat, and the harbor lights fail:

```json
{ "id": "el:heel-turn", "kind": "action", "names": ["heel turn"], "is_kind": true, "essential": true, "essential_by": "person" }
{ "id": "el:turn-1", "kind": "action", "names": ["a heel turn"], "member_of": ["el:heel-turn"], "essential": true, "essential_by": "person" }
{ "id": "el:turn-2", "kind": "action", "names": ["a heel turn"], "member_of": ["el:heel-turn"], "essential": true, "essential_by": "person" }
{ "id": "el:foghorn", "kind": "sound", "names": ["the foghorn"], "essential": true, "essential_by": "person" }
{ "id": "el:lights-fail", "kind": "event", "names": ["the harbor lights fail"], "essential": true, "essential_by": "person" }
```

**One record per thing.** An element is recorded once, however many names or headings the script gives it, whatever condition it is in and whoever uses it. A room that three headings name is one place. A dress that is whole in one scene and torn in another is one element with two variants (5.11). A dress that one character wears and then another wears is one element with two uses, and that alone makes no variant.

**A confirmed new name.** **[review]** When the script gives an element another name, the element keeps its identifier (3.2). An issuer that ties the two names together can be wrong, so the writer or the production says whether they are one element. When one of them has, the element carries it in `renamed`, a list with one entry for each earlier name:

| Member | Required | Meaning |
|---|---|---|
| `from` | Yes | The earlier name |
| `atlas`, `atlas_version` | Yes | The Atlas version in which the name changed: the first one that has the new name |
| `confirmed_by` | Yes | The role that confirmed it: `writer` or `production` |

An entry names a role and never a person. An earlier name the script no longer uses, and that no entry lists, has not been confirmed. Every later version carries the list unchanged (3.6), and MAY add to it.

```json
{ "id": "el:harbor-pilot", "kind": "character", "names": ["TEODORA"],
  "renamed": [{ "from": "THE PILOT", "atlas": "https://issuer.example/atlas/tide", "atlas_version": "2", "confirmed_by": "writer" }] }
```

**What an Atlas does not claim.** An Atlas records what the script describes. It never claims that a list of what a character wears is everything the character has on.

**Clothing is a kind, and `worn_by` is a use.** The two say different things. `clothing` says what a thing is: clothes and accessories made to be worn. A coat on a hook is clothing. `worn_by` (5.2) says who has it on, in which scene. Something that was not made to be worn is a `thing`, and MAY carry `worn_by` while someone has it on, as a plaster cast on an arm does.

**Kinds by use.** An element's kind follows what the pages do with it, whatever the script calls it. A place a scene is set in is a place. A part of a body that has been taken from the body is a `thing`, even when someone then wears it.

**Two names, one thing.** When the pages do not show that two names mean one thing, an issuer records two elements. Joining two elements later is a correction (3.7). Splitting one is a new reading.

**Belonging.** `member_of` says that a person is one of a group, or that a person or a thing is one of a kind. It is one link for both. An element keeps its own scenes: a group in a scene does not put each member there. An element that stands for a kind carries `is_kind`, and no scene lists it unless the pages name the kind there. Two wine glasses that are not the same glass are two elements, each a member of the kind.

**A group and a kind.** A `group` is several people together in a scene, and a kind is a sort of person or thing whose members appear apart.

An invented example of a group, the ferry crew who stand on the deck together:

```json
{ "id": "el:bastier", "kind": "character", "names": ["BASTIER"], "member_of": ["el:ferry-crew"] }
{ "id": "el:ferry-crew", "kind": "group", "names": ["the ferry crew"], "count": 6 }
```

An invented example of a kind of person. Two deckhands are named, in different scenes, and nobody ever sees "the deckhands" together:

```json
{ "id": "el:deckhand", "kind": "character", "names": ["DECKHAND"], "is_kind": true }
{ "id": "el:deckhand-orla", "kind": "character", "names": ["DECKHAND ORLA"], "member_of": ["el:deckhand"] }
{ "id": "el:deckhand-pim", "kind": "character", "names": ["DECKHAND PIM"], "member_of": ["el:deckhand"] }
```

The same, for a thing:

```json
{ "id": "el:wine-glass", "kind": "thing", "names": ["wine glass"], "is_kind": true }
{ "id": "el:glass-1", "kind": "thing", "names": ["a wine glass"], "member_of": ["el:wine-glass"] }
```

**A number only from the pages.** `count` is never estimated. "Six fiddlers" gives 6. "A crowd" gives none.

**A different person each time.** A script may give one name (GUARD) to somebody else in each scene. An issuer MAY keep one element for them, with `one_per_scene`. It is not split into elements nobody can tell apart, and a Reader does not take it for one role.

```json
{ "id": "el:guard", "kind": "character", "names": ["GUARD"], "one_per_scene": true }
```

**A real person.** An issuer never decides that a character is a real person. The writer declares it.

```json
{ "id": "el:rosalind", "kind": "character", "names": ["ROSALIND"], "real_person": true, "by": "writer" }
```

**A name as a record.** An entry of `names` is a string, or a record that says who uses the name and where. A Reader MUST accept both. The record says what the pages show, and nothing about why.

| Member | Required | Meaning |
|---|---|---|
| `text` | Yes | The name |
| `used_by` | No | The elements who use it |
| `scenes` | No | The scenes it is used in |

```json
{ "id": "el:bastier", "kind": "character",
  "names": ["BASTIER", { "text": "Rosalind", "used_by": ["el:tomas"], "scenes": ["scene:1", "scene:3"] }] }
```

A heading mentions a place. It is not a place of its own. A shot heading that names a person or a thing (JEAN) mentions no place, and its scene has no `heading.place`. Two headings name one place when they mean the same location in the story. A scene's `heading.place` names the place element (5.4).

### 5.2 Facts and grades

A **fact** is one statement about an element. Every fact has an `id`, a grade and a source.

| Grade | Meaning | Who may change it |
|---|---|---|
| `stated` | The script says it outright | Only a new script draft |
| `implied` | The script's action or dialogue shows it | The writer may confirm or reject it |
| `declared` | The writer has fixed it, though the script does not say it | The writer |
| `open` | Undecided. The script leaves it unsaid | Settled per production (5.9), or declared by the writer |

A fact carries `attribute` and `value`, or `text`, or both.

| Field | Meaning |
|---|---|
| `id` | Required |
| `grade` | Required. One of the four grades. |
| `cite` | A citation (5.3). Required for `stated` and `implied`. |
| `by` | Required. Who recorded it: `script`, `writer`, or an envoy (an agent acting for an implementer, written `envoy:<namespace>/<agent>`). |
| `confirmed` | Required for `implied`. `true` once the writer has confirmed it. |
| `attribute` | What the fact is about, from the published attribute list |
| `value` | In the form the attribute's kind takes (below) |
| `carried` | `true` when the fact was kept from the parent in a scene read again, and the new reading did not find it again (3.6). Never `false`. |
| `of` | For `relation`: the other element |
| `text` | A sentence in the recorder's own words |

A `stated` fact SHOULD carry `attribute` and `value`. `text` is for a fact a writer declares in the writer's own words.

**Three kinds of attribute.** The attribute list is published with a version, and an Atlas names the version it uses in `world.attribute_list`. Version 0.4:

| Kind | What it records | The value is | Attributes |
|---|---|---|---|
| **Description** | What the script says of the element | The script's own words, which stand inside the cited quote | `age`, `appearance`, `mark`, `occupation`, `relation`, and for the world as a whole `period` and `country` |
| **Condition** | The state of the thing itself | A list of fixed choices, in the published order | `condition` |
| **Use** | The element's relation to another element | That element's identifier | `worn_by`, `held_by`, `location` |

**A mark on a person's body.** `mark` is for a scar, a tattoo, a birthmark or another lasting mark on a character. It is a fact about the character, in the script's words, and it holds from the scene that states it on. An Atlas never says how the mark is made to appear. A thing the character has on, such as a plaster cast or a ring, is an element with `worn_by`, not a mark. Hair is part of `appearance`.

```json
{ "id": "fact:orla-mark", "attribute": "mark", "value": "a compass tattooed on her wrist", "grade": "stated", "by": "script",
  "cite": { "scene": "scene:3", "line": 2, "quote": "a compass tattooed on her wrist" } }
```

No value is a sentence. For a condition or a use, the script's words stay in the citation's `quote`.

**Uses.** A use is recorded on the thing. A dress is worn by a character. A key is held by a character. A box is in a place, or on or in another thing. Each use has one value at a time. A use says nothing about the thing itself: the same dress, in the same condition, may be worn by one character and then by another. What a character wears and holds is read from the things whose uses name the character (5.6). An animal is a character (5.1), so an animal or a child somebody carries has no `held_by`. This version does not record who carries them.

**Conditions.** The conditions, in order: `dirty`, `wet`, `bloodied`, `bloodstained`, `torn`, `broken`, `burned`, `destroyed`, `empty`, `repaired`, `injured`, `ill`, `unwell`, `intoxicated`, `unconscious`, `comatose`, `dead`. `bloodied` and the seven from `injured` to `dead` are for a character or a group. `bloodstained` is for a thing or a place: blood on a thing is `bloodstained`, fresh or old. An issuer that reads blood on a thing records `bloodstained`, and on a person `bloodied`. `empty` is for a thing that holds something: a glass, a magazine, a room cleared of its furniture.

A condition is **passing** or **lasting**.

| | Conditions | How long it holds |
|---|---|---|
| Passing | `wet`, `bloodied`, `unwell`, `intoxicated`, `unconscious` | To the end of the scene that states it, and on through each next scene whose heading says the action is continuous. It holds in any other later scene only when the script states it again there. |
| Lasting | Every other | Until a change ends it |

`repaired` ends `torn` and `broken`. `comatose` is lasting: a character in a coma stays so until a change ends it.

**`ill` and `unwell`.** `ill` is lasting, for an illness the pages state. `unwell` is passing, for something the body does in the scene: a character vomits once, has a coughing fit, has a nosebleed. The test: when a line names an illness, or says it goes on, the condition is `ill`; when the body does something in the scene and nothing says it goes on, it is `unwell`. A character who faints is `unconscious`.

**Continuous action.** A heading says the action is continuous when its time of day is CONTINUOUS, CONTINUING or SAME. A passing condition holds across such a heading: a character who is wet in a corridor is still wet in the room the next heading walks into. It holds from scene to scene for as long as each next heading says so, and ends at the first heading that does not.

**An implied condition.** A script may show the cause of a condition and not state the condition: a man is stabbed in the chest, and the script does not say his shirt is bloodstained. An issuer MAY record the condition as a fact graded `implied`. Such a fact:

* has `attribute` `condition`, and a value from the list,
* cites the line that causes it,
* names in `by` who read it, and is never `script`,
* carries `confirmed: false` until the writer confirms it.

An implied condition that is not confirmed is a reading. It MUST be shown as a reading, it makes no variant (5.11) and it is no part of a character's look (5.6). Once the writer confirms it, it counts as a stated condition from the cited line on.

An implementer MAY add attributes and conditions under its namespace. Each is written `x-<name>:<word>`, such as `x-workshop:rusted`.

Rules:

1. An `implied` fact is a reading, not a statement. Implementations MUST show it as a reading until the writer confirms it.
2. No implementer may record a fact or settlement that contradicts a `stated` fact. A conforming render tool SHOULD reject a binding or depiction that does.
3. An `open` fact SHOULD be drawn as unresolved. For a person, that means a face simple enough that it suggests nobody in particular. In OMC form, an open attribute is left `null`.

### 5.3 Citations

A citation points into the exact script named by `work.script.hash`. It is `{ scene, line, quote }`. `line` is the block's number within its scene (3.4). The heading is 1. `quote` is a short run of the script's own words, about five to twenty, from the cited block.

```json
"cite": { "scene": "scene:4d8f218b", "line": 4, "quote": "rain still sheeting off the bay doors" }
```

**When a quote counts.** A citation's quote is matched against the cited block by its words alone, as 3.4 reduces them. It holds when it matches there once. A quote that matches nowhere in the block, or in more than one place, cites nothing, and the record it supports is not kept. An issuer quotes the words that state the fact, and never chooses a nearby sentence because of its punctuation.

**An Atlas without quotes.** An issuer MAY leave every quote out, so that a writer can hand the Atlas to anyone without handing over the script. It is an option, not the default: a quote is what lets a production see why a record is there.

* Each citation then carries `words: [from, to]`: the first and the last unit of the cited span, counted from 1 among the block's words as 3.4 reduces them. It carries no `quote`.
* **A unit** is a word: a run of letters, marks and digits between spaces. Thai, Lao, Khmer, Myanmar, Chinese and Japanese are written without spaces between words, so in those scripts each user-perceived character is one unit: one extended grapheme cluster, by the text segmentation rules of Unicode Standard Annex #29. A letter with its marks is one unit. A Khmer or Myanmar letter written under the letter before it, after U+17D2 or U+1039, is part of that letter's unit. Unicode has said so only since version 17, so it is stated here to keep the count the same everywhere.
* **Mixed scripts.** Inside a run between spaces, each character of one of those scripts is its own unit, and each unbroken stretch of other letters and digits is one unit. So `iphone的价格` is four units: `iphone`, `的`, `价`, `格`.
* A citation whose span counted characters says so in `unit`: `letters` when every unit in the span is such a character, `mixed` when the span holds both kinds. A citation without `unit` counted words.
* Units are for spans and counts only. A fingerprint (3.4) and the test of when a quote counts, above, use the words of 3.4 as they are, so the recipe is unchanged.
* The Atlas says so in the top-level member `citations`, with the value `by-block`, so a Reader does not report the missing quotes.
* Names, and description values such as `thirties`, stay. They are words from the pages, but few, and naming things is what an Atlas is for.
* Whoever holds the pages and the salt checks a citation by finding the block whose fingerprint is in the scene's `blocks` at `line`, and reading the words at the span. That gives the quote back.
* Without the salt, nothing about the text can be checked, and a rejection (3.7) can be found again only by its `cite.block`.

The span shows how many words a line has. With the salt kept private, it shows nothing else.

### 5.4 Scenes

A **scene** is an OMC `NarrativeScene`, with ARCLIVE properties.

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | |
| `told_order` | Yes | Its position in the telling (5.5) |
| `episode` | For series | The episode it belongs to |
| `scene_number` | No | The script's own label (OMC `sceneNumber`), e.g. `"12A"` |
| `heading` | No | Any of `setting` (`INT`, `EXT`, `INT/EXT`), `place` (the one place element it names, 5.1), `places` (below) and `time`, as the script gives them |
| `moment` | Yes | The story-time moment it occurs at (5.5) |
| `elements` | No | The elements in it, and how each is there (5.6) |
| `hash` | No | The scene's fingerprint (3.4) |
| `blocks` | No | The scene's block fingerprints, in order |
| `when` | No | Where the scene happens in story time, when that is not where it is told (below) |
| `identifiers` | No | Other identifiers (3.2) |

A scene also carries what 5.12 gives it.

`told_order` runs across the whole work, including every episode of a series, as one sequence from 1 with no gaps. `scene_number` is a label and may repeat or carry letters.

**A heading in parts.** A heading MAY also carry `places`: the places it names, from the outer place to the inner one. The last is the place the scene is set in, and is the same as `heading.place`. `setting` and `time` are as before.

INT. INN - CELLAR - NIGHT, an invented heading:

```json
{ "heading": { "setting": "INT", "places": ["el:inn", "el:cellar"], "place": "el:cellar", "time": "NIGHT" } }
```

**Told order and story order.** An Atlas tracks both. Every scene has a `told_order` and, through its moment, a `story_order`. Scenes that happen at the same time share one moment. A scene whose events do not happen where the scene is told carries `when`:

| Field | Required | Meaning |
|---|---|---|
| `relation` | Yes | `before`, `after` or `same` |
| `of` | Yes | The scene it is placed against |
| `grade` | Yes | `stated` when words in the scene say so (FLASHBACK, THREE YEARS EARLIER, MEANWHILE). `implied` when no words say so and the scene shows it. |
| `cite` | Yes | The words in the scene |
| `by` | Yes | `script` for `stated`. For `implied`, who read it. |
| `confirmed` | For `implied` | `true` once the writer has confirmed it |

A `stated` placement moves the scene's moment. An `implied` placement is a reading: it is shown to the writer as a proposal, and the scene keeps its moment in told order until the writer confirms it. Conditions and uses are followed in story order.

An issuer SHOULD publish `hash` and `blocks` for every scene. A likeness registry needs them to tell which scenes changed between two versions without holding the script.

An Atlas carries no description of a scene's action. An implementer that wants one uses its own namespace (14).

### 5.5 Told order, story order and moments

Every scene has a **told order** (`told_order`, its place in the telling) and, through its moment, a **story order** (`story_order`, its place in the story's chronology). Both are facts about the work, and both are in the Atlas. With the two, every implementer can keep continuity across flashbacks, reversed telling, and stories that open at the end.

A story may tell events out of order. A **moment** is a point in the story's own chronology.

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | |
| `story_order` | Yes | Its position in story time |
| `day` | No | A story day, as a number or label |
| `clock` | No | A time of day, if the story fixes one (`"03:45"`) |
| `relative_to` | No | Another moment, with an offset (`"-2y"`, `"+10min"`) |

Moments are ARCLIVE data in OMC form (3.3).

### 5.6 Appearances

A scene's `elements` lists who and what is in the scene. An entry holds identifiers and fixed choices, and no free text.

| Field | Required | Meaning |
|---|---|---|
| `element` | Yes | The element |
| `presence` | No | Absent when the element is there in person. Otherwise a list of how it is there: `heard`, `pictured` or both. Or `mentioned` alone, when it is only spoken of and is not there. |
| `by` | No | Who recorded that it is in the scene, as on a fact (5.2) |
| `variants` | For an element that has variants | The variants it is in during the scene, in order: the one it enters in, then each one a change in the scene produces |
| `worn_by`, `held_by`, `location` | No | The use in force during the scene, in order: the one the thing enters with, then each one a change in the scene gives it. `none` after a value means it was taken off, put down or taken away. |
| `carried` | No | `true` when the thing is in the scene only because its wearer is, and no line of the scene shows it |

**Present.** An element is in a scene when the script shows it there. A place is in a scene by the scene's heading. A scene set in a place that is inside a thing has the thing in it, in person: a scene in the back of an ambulance has the ambulance (5.1). A thing a character has on is in the scene with the character. A character who is only spoken of, remembered or imagined is not in the scene.

**Mentioned.** An issuer MAY list an element that a scene only speaks of, with `presence` `["mentioned"]`. Such an entry is not a presence: a Reader MUST NOT count it as an appearance, and it carries no `variants`, `worn_by`, `held_by` or `location`. `mentioned` never stands beside `heard` or `pictured`.

```json
{ "elements": [ { "element": "el:tomas", "by": "script" },
                { "element": "el:rosalind", "presence": ["mentioned"] } ] }
```

**Heard and pictured.** A character who is heard and not seen is in the scene: a voice on a telephone, a radio or a speaker, or from another room. `presence` is `["heard"]`. A character who is seen only in a picture or on a screen is in the scene, and `presence` is `["pictured"]`. Both matter to a likeness: a voice is a likeness, and so is a face in a photograph. A thing that is seen only in a picture or on a screen is `pictured` too.

**Intercut.** A scene may cut between two places, as a telephone call shown at both ends. A character seen at the far end is there in person, and the entry's `location` names the place the character is in. A character who is only heard has `presence` `["heard"]` and no `location`.

**A character's look.** A character's **look** in a scene is:

* the character's variant in the scene, and
* each thing in the scene whose `worn_by` or `held_by` names the character, with that thing's variant.

A look is read from the scene's entries. It is not a variant, it has no identifier and it is not stored on the character. It lists what the script puts on or in the hands of the character, and never claims to be a whole outfit (5.1). Two scenes show a character in the same look when both parts are the same.

**Clothes.** **[review]** A script seldom says when clothes come off. What the script puts on a character stays on until the script says it is off, or until the character is dressed again after a break in story time.

* **Within one unbroken stretch of story time**, new clothing adds to the old. A character in gloves who puts on a coat is in gloves and a coat. A stretch is one scene, and each scene after it whose heading says that the time runs on: CONTINUOUS, SAME, LATER, MOMENTS LATER.
* **After a break in story time**, clothing that the script names on the character starts a new outfit, and the earlier clothing ends. A piece carries over only when the script names it again in that stretch, or says that it is still worn. This end is the issuer's assumption, so it is not recorded as a change.
* **When the script names no clothing after a break**, the last outfit stays.

New clothing that plainly replaces the old counts as the script saying that the old is off, wherever it stands: a character in a raincoat who is "now in a tuxedo" is no longer in the raincoat. An issuer records that end as a change of `worn_by` to `none` (5.7), and cites the line that says it. Clothing that ends in a scene is in that scene only when a line of the scene shows it.

**Read, or carried.** Clothing that is carried forward into a scene whose lines do not show it is marked `carried: true` in that scene's entry. A reader of the Atlas can then tell what was read from the scene from what was assumed. `carried` appears only on an entry that has `worn_by`, and is never `false`: an entry without it was read from the scene.

### 5.7 Changes (state over time)

A **change** records that an element's condition changed, and why. It has the shape of a Metistry Atomic State Entry.

| Field | Required | PROVES element | Meaning |
|---|---|---|---|
| `id` | Yes | | |
| `element` | Yes | (the subject, a Locus) | The element that changed |
| `attribute` | Yes | | What changed: `condition`, `worn_by`, `held_by` or `location` |
| `prior` | Yes | Prior state | The value before |
| `result` | Yes | Result state | The value after |
| `at` | Yes | | The moment it takes effect |
| `origin` | Yes | Origin | The scene that causes it |
| `cause` | No | Origin | The `action` or `event` in that scene that causes it, by its identifier, when the Atlas lists one and the pages show that it does |
| `evidence` | Yes | Evidence | A citation (5.3) |
| `enters` | No | | `true` when the element comes into the scene already in the new state: it was in an earlier scene in story order, and no line of this scene before the cited one shows it. Only on a change of `condition` (5.11). Never `false`. |
| `verification` | No | Verification | How it was established: `script`, `writer`, or an envoy |
| `seal` | No | Seal | A seal reference (8.5) |

PROVES is a kit of parts, and a change uses the parts it needs: `verification` and `seal` are optional. A change with no seal can be sealed later without changing its shape. Who may record a change is set by section 9 and recorded on the commit that adds it.

An element's state at any moment is its prior state plus every change whose `at` falls at or before that moment in story order. Implementations SHOULD store the current state at rest, so a reader does not have to replay changes.

A change is recorded for a condition or a use only: `condition`, `worn_by`, `held_by` or `location`. `prior` and `result` take the form the attribute's value takes (5.2).

* For a use, `result` MAY be `none`: nobody wears it, nobody holds it, or the script puts it nowhere.
* `prior` MAY be `unstated` when the script does not give the earlier value.
* For `condition`, `prior` and `result` are the whole list before and after. An empty list means no condition.

`cause` names what happened in the story, and never why it matters (1.4). An invented example. A wave breaks over the pier and soaks a ledger:

```json
{ "id": "change:3b9d51e0", "element": "el:ledger", "attribute": "condition", "prior": [], "result": ["wet"],
  "at": "moment:4", "origin": "scene:71c0e5aa", "cause": "el:wave",
  "evidence": { "scene": "scene:71c0e5aa", "line": 7, "quote": "The wave takes the pier and the ledger with it." } }
```

A change of condition produces a variant (5.11). A change of use never does: a thing that changes hands, is put on, is taken off or is moved is the same thing in the same variant.

A change kept from the parent in a scene read again carries `carried: true`, as a fact does (3.6).

The end of a passing condition (5.2) is not recorded as a change. The script's words stay in `evidence.quote`. A change whose `result` is what is already so is not a change and MUST NOT be recorded.

### 5.8 World rules

A **world rule** is a fact about the whole world, not one element: its country, period, technology, physics or law. A Reader that draws or generates the story SHOULD check against them. A world rule catches a common continuity error: a vehicle with the steering wheel on the wrong side.

### 5.9 Settlements

When an implementer decides an `open` fact for a production (chooses a face, designs a room), that decision is a **settlement**. A settlement belongs to one production, is recorded with the depiction or binding that realizes it, and never changes the Atlas unless the writer promotes it to a `declared` fact (operation `promote-settlement`, 8.3). Two productions of the same story MAY settle the same open fact differently.

### 5.10 Bindings

A **binding** ties an element to an implementer's own asset.

| Field | Required | Meaning |
|---|---|---|
| `element` | Yes | The ARCLIVE element |
| `namespace` | Yes | The implementer namespace (`x-<name>`) |
| `asset` | Yes | The implementer's own identifier |
| `variant` | No | The variant the asset realizes (5.11) |
| `production` | No | The production it belongs to |
| `depicts_person` | No | `true` when the asset depicts a real person (default `false`) |
| `consent` | Required when `depicts_person` is `true` | A consent claim identifier (7.5) |

A production may build one variant more than once: a second garment in another size for a second wearer, a copy that can be broken, a spare. Each build is a binding that names the same variant. A build is never a variant. It belongs to one production and never changes the Atlas. A dress that two characters wear is one element in the Atlas, and whether it takes one garment or two to shoot is the production's decision.

### 5.11 Variants

A **variant** is an element in one condition. The element stays one record, and each variant is its child.

**Only a change of condition makes a variant.** A change of use never makes one. A dress that is torn is a second variant of the dress. A dress that a second character puts on is the same variant in a second use. A character who changes clothes is in the same variant, and has a different look (5.6).

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | `variant:`, the element's identifier without its prefix, a point, and the variant's number |
| `condition` | Yes | The conditions that hold, in the published order. Empty for the element with no condition stated. |
| `from` | For every variant a record produces | The fact or change after which it first holds |
| `since` | With `from` | The scene in which the variant first holds. It is a later scene than the one the record cites when the element is not seen again until then. |
| `scenes` | Yes | The scenes the element is in while the variant holds, in told order |

A variant holds identifiers and fixed choices. It holds no description and no use, except the stated `age` of rule 8 below.

**Variants are derived.** An issuer does not write variants by hand. It derives them from the element's stated and confirmed conditions and its changes of condition, in story order:

1. An element is in its first variant when the script first shows it. A condition the script states as it first shows the element is that variant's condition.
2. Each later fact or change of condition gives the element the condition that then holds. Records that cite one paragraph give one condition. A condition first stated in a later scene makes a second variant, because none was stated until then. The scene that states it lists the second variant alone when it states the condition as the element first appears there, and both variants when it states it afterward.
3. A passing condition ends where 5.2 says it ends, and the element is then in the variant of what remains.
4. The same set of conditions met again is the same variant. An element that is `wet` in two scenes far apart has one `wet` variant, and both scenes are in it.
5. A change that carries `enters` (5.7) finds the element already in the new state when the scene first shows it, and the element is in the new variant for the whole scene. Every other change leaves the element in two variants in its scene, in order: the one it had, then the new one. The first time the script shows an element, a change shown there leaves two.
6. An implied condition that is not confirmed makes no variant (5.2).
7. A variant the element is never seen in is left out.
8. Age is a description (5.2) and makes no variant by itself. When the pages state an age for a character that differs from the age they stated before, as a flashback to the character at eight does, the character is in a new variant from that scene, and the variant carries `age`, the stated words. The same stated age met again is the same variant. "From that scene" is in story order (5.5), and up to the next scene in story order that states another age. An issuer that cannot place the scene in story time, or cannot tell whether two ages in different words differ, makes no variant for it and SHOULD tell the writer.

An element with no stated condition, no change of condition and no second age (rule 8) has no variants. A variant's number is given once and kept in later versions, so a binding that names a variant (5.10) keeps its tie.

A Reader that holds the facts, the changes and the scenes can derive the same variants (12.1).

**Order.** Variants are listed in the order the story produces them, which is story order (5.5).

### 5.12 The state of the pages **[review]**

An Atlas is an inventory of the world according to a script, and a script's pages have a state of their own. Its scene numbers may be locked. Its pages may be locked. A new draft may mark what it changed. A script whose scenes are locked keeps their numbers, so a scene that leaves it is omitted and its number is kept. An Atlas MAY record the state of the pages, and the measures of each scene that can be counted from them. What anybody does with them, such as a schedule or a budget, belongs to their own tools, in their namespaces (14). Not every script is locked.

**Only what the file states.** An issuer records the state of the pages only as the source file states it, and never infers a lock. None of it changes a block's or a scene's fingerprint: scene numbers, revision marks and page breaks are not part of a block's words (3.4).

**On the script**, in `work.script.pages_state`:

| Field | Required | Meaning |
|---|---|---|
| `scenes_locked` | No | `true` when the file states that the scene numbers are locked |
| `pages_locked` | No | `true` when the file states that the pages are locked |
| `revisions` | No | The script's revision sets, as the file lists them and in its order. Each is `{ id, label, date }`: the file's own identifier, the set's name as printed ("Blue Rev."), and its date when the file gives one. |
| `current` | With `revisions` | The `id` of the set in force |
| `pages` | When `pages_locked` | The pages in order. Each is `{ label, revision }`, and `omitted: true` for a page that was emptied and keeps its label. A label is as printed: `55A`, or `10-11` for pages merged. |

No order of colors is fixed. It varies from script to script, and the file's own list is the order. A PDF lists no sets: an issuer reading one takes the revision lines its pages print ("Blue Rev. (10/02/26)"), in the order of their dates, numbers them as their `id`s, and takes the last as `current`. A PDF never states a lock.

**On a scene** (5.4):

| Field | Required | Meaning |
|---|---|---|
| `scene_number` | No | The number as printed: `55`, `55A`, `A56`. A label, not an identifier (5.4, OMC `sceneNumber`). |
| `omitted` | No | `{ last_live }`, when the scene is omitted (below). `last_live` is absent when no earlier version held the scene live. |
| `revision` | No | The `id` of the set in which the scene last changed |
| `pages` | No | `{ from, to }`: the labels of the pages the scene starts and ends on. `to` only when the file gives it: a Final Draft file gives the page a scene starts on and not the one it ends on. |
| `length` | No | `{ eighths, by }` (below) |
| `word_count` | No | `{ action, dialogue, unit? }` (below) |
| `block_revisions` | No | For each block in `blocks`, in the same order, the `id` of the set that marked it, or `null`. Only when the file carries revision marks. |

**An omitted scene stays.** A scene may be omitted from a script and brought back later. When the file says a scene is omitted, or when scene numbers are locked and a scene leaves the script, the scene stays in the Atlas:

* It keeps its identifier, its `scene_number`, and its records and fingerprints as they were in the last version in which it was live. `omitted.last_live` names that version.
* A Reader leaves omitted scenes out of orders, counts and measures unless it is asked to include them. An element that appears only in omitted scenes is found by that rule, and it is still there when the scene comes back.
* A scene that comes back keeps its identifier and its records. Only its blocks that changed are read again (3.6).
* An omitted scene is a changed scene for a consent when it comes back (7.7).

The Atlas does not hold the pages. It keeps the scene's inventory and names the version, and its fingerprints prove which pages are the right ones. The words come from whoever holds that version's pages.

A scene that leaves the script before scene numbers are locked is gone, as before. Its records stay in the earlier Atlas that held it, which the parent chain names (3.6). An issuer that is given that Atlas SHOULD give a scene that comes back with the same blocks, found in the same order (7.7), its earlier identifier.

**Base measures.** They are counts of what is on the pages. The core holds no weight, no multiple and no score.

* `length.eighths` is a scene's length in whole eighths of a page: 11 is 1 3/8. It is never reduced, so two eighths is 2. `length.by` says how it was measured: `file` when the source file states it, `layout` when the issuer measured it from a page layout, `lines` when it estimated it from the line count of a standard page. An issuer stores it because it needs the page layout, which a Reader does not have.
* `word_count` counts the words of the scene's `action` blocks and of its `dialogue` blocks, the ordinary way. It is not a citation's `words` (5.3), which are counted by the rule of 3.4. A word is a run of characters between spaces that holds at least one letter or digit, so "it's" is one word and a dash standing alone is none. In a script written without spaces, each character is counted as one unit, as in 5.3, and `word_count.unit` says so: `letters` when only such characters were counted, `mixed` when words and such characters were both counted. Without `unit`, every unit counted was a word.

**Derived by a Reader.** These are not stored. Every Reader derives them by these rules, so two Readers get the same numbers. Omitted scenes are left out.

| Measure | Rule |
|---|---|
| Interior or exterior, and time of day | `heading.setting` and `heading.time` (5.4) |
| Characters and groups | The scene's entries for them, by `presence`: in person, heard, pictured (5.6) |
| A place's first scene | Among the scenes whose `heading.place` is the place, the one with the lowest `told_order` |
| Things, clothing and vehicles | The scene's entries for them. A vehicle is a `thing` with `subtype` `vehicle`. |
| A look that changes | A character whose look (5.6) differs from its look in the character's scene before, in story order |
| Changes that take effect | The changes that cite the scene |
| An intercut | A scene in which a character's entry has a `location` other than the scene's `heading.place` (5.6) |

**Pointing to the latest.** An Atlas cannot say that it is the latest version. Its parent chain says what came before it, never what came after. A tool that knows MAY add a pointer in its namespace (14): an address where a holder can ask whether this is still the current version, answered at the tool's own levels of access. Such a pointer moves to the core only as section 14 allows.

---

## 6. Structure

Structure describes how a story is shaped: its strands, the terms of a structure profile and where they land, and its pulses. It is kept in structure records (6.3), never inside an Atlas's world.

### 6.1 Strands

A **strand** is one line of telling, such as a timeline, that the script cuts between.

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | |
| `name` | Yes | e.g. `"present"`, `"black and white"` |
| `direction` | No | `forward` or `backward` relative to story order |
| `baseline` | No | `true` for the one strand the others are set against |
| `scenes` | No | The scenes it holds, in told order |
| `converges_at` | No | A citation where this strand meets another |

### 6.2 Profiles

ARCLIVE's core is neutral about story methodology. A **structure profile** defines a set of structural terms and is published by a named steward.

| Field | Meaning |
|---|---|
| `profile` | The profile identifier, e.g. `storyflow/anchor-beats/1` |
| `steward` | Who maintains it |
| `source` | Where its terms are published |

Any methodology may publish a profile, on equal terms. A structure record MAY carry marks from more than one profile. Each profile SHOULD publish a machine-readable term list, so a Reader can check that a mark's term exists (12.1). The first profile is StoryFlow Anchor Beats (`profiles/`).

### 6.3 Structure marks

A **structure mark** places one profile term in the story.

| Field | Required | Meaning |
|---|---|---|
| `profile` | Yes | The profile |
| `term` | Yes | The term (e.g. `commitment`) |
| `kind` | Yes | `point` (lands at a place) or `span` (runs across a stretch) |
| `at` | For `point` | A citation |
| `from`, `to` | Both, for `span` | Citations |
| `episode` | No | For series |
| `attestation` | No | Who placed it, and on what basis |

Structure is not bound to scene boundaries. A structural term may land within a scene or run across several scenes, and different writers divide the same action into scenes differently. That is why marks cite a place in the script, not a scene alone.

An **attestation** records the source of a placement without revealing how it was reached:

```json
"attestation": { "by": "<steward>", "method": "analysis",
                 "analysis_version": "...", "atlas_version": "...", "seal": { ... } }
```

`method` is `analysis` (placed by an implementation's analysis), `steward` (placed by the profile steward's own people), `writer` (placed by the writer), or `envoy` (proposed by an agent and not yet confirmed). Any tool may place marks. Only a profile's steward can attest that a placement follows the steward's methodology.

**A structure record** is a document of its own (3.1). It names the Atlas version it marks:

| Member | Required | Meaning |
|---|---|---|
| `document` | Yes | `structure` |
| `arclive` | Yes | The version of this specification |
| `id` | Yes | The record's identifier |
| `atlas` | Yes | `{ id, version, fingerprint }`: the Atlas version it marks |
| `issuer` | Yes | Who made the record, as in 3.5, with `with_writer` |
| `profiles` | No | The profiles its marks use (6.2) |
| `marks` | Yes | The marks |
| `strands`, `pulses` | No | 6.1 and 6.4 |
| `extensions` | No | As in 14 |

**Every mark carries its label:** its `profile` and its attestation's `method`. A mark whose `method` is not `writer` is a reading until the writer confirms it, and a confirmed mark carries `confirmed: true`. A Reader MUST show a mark that is not confirmed as a reading, under its label, and never as the writer's.

**When the writer took no part.** A structure record made without the writer carries `issuer.with_writer: false`, as its Atlas does (3.5). No mark in it is confirmed, and a Reader says that the writer took no part.

A structure record under a profile carries the profile's terms and the attestation's members, and nothing more. How an analysis reached a mark stays with the analysis.

### 6.4 Pulses

A **pulse** describes timing and intensity within an episode: how a stretch should feel, measured in seconds. It is the home for the "beat sheets" that generative drama tools produce.

| Field | Required | Meaning |
|---|---|---|
| `episode` | Yes | |
| `order` | Yes | Its position in the episode |
| `function` | Yes | The tool's label (e.g. `hook`, `escalation`, `trigger`) |
| `feeling` | No | The tool's emotional label |
| `intensity` | No | A number on the tool's scale |
| `scale` | With `intensity` | The scale's maximum, e.g. `10` |
| `duration` | No | Seconds |
| `scenes` | No | The scenes it covers |
| `source` | Yes | The namespace that produced it |

A pulse says how a stretch should feel. Every value in it is the tool's own published label, so it is layer 2 (1.4). It says nothing about the story's structure, which structure marks carry (6.3).

### 6.5 The word "beat"

Tools use "beat" for very different things, from a structural turn across a whole story to a fifteen-second unit inside one episode. To keep these apart, the ARCLIVE core MUST NOT use "beat" unqualified as a type or field name. Story structure is carried as structure marks, named by their profile; timing and intensity are carried as pulses; an implementer's own "beat" stays in its namespace and maps to one of the two.

---

## 7. Consent

Consent is a claim a person makes about a portrayal (8.2). A likeness registry issues it and keeps it. None of it is in an Atlas.

### 7.0 Terms **[review]**

| Term | Meaning |
|---|---|
| **Performed** | The person gives the performance, and it is recorded |
| **Digital replica** | A generated representation that is readily identifiable as a particular person's voice or visual likeness. It is a digital replica whether or not the person is named, and when the person appears as a fictional character |
| **Synthetic performer** | A wholly generated performer based on no actual person |
| **Name credit** | The use of the person's name. It is separate from the portrayal |

A portrayal is `{ character, production, portrayal_type, likeness }`. `portrayal_type` is `performed` or `digital-replica`. `likeness` lists what of the person is portrayed: `visual`, `voice`, or both. A recorded voice performance is `performed` with `voice`, and a generated voice is a `digital-replica` with `voice`.

A synthetic performer is not a portrayal and needs no consent. Its binding has `depicts_person` false. A generated performer that is readily identifiable as a real person is a digital replica of that person.

### 7.1 Persons

A **person** is a real human who may be portrayed, voiced or credited. ARCLIVE does not store a person's identity record. It stores a reference to the service that holds one: a likeness registry, or a **person-checking service**, which checks people and need not license anyone's likeness.

| Field | Required | Meaning |
|---|---|---|
| `ref` | Yes | That service's identifier for the person |
| `registry` | Yes | Which likeness registry or person-checking service holds the record |
| `assurance` | Yes | How the person is known: one of the four words below |
| `human_reviewed` | Yes | Whether a human reviewed the registration |

| `assurance` | Meaning |
|---|---|
| `self` | The person said so. Nobody checked |
| `reviewed` | A person at the service that holds the record looked at evidence that this is a real, present person |
| `verified` | The person's legal identity was checked, by the service that holds the record or by a service it names |
| `attested` | An advocate vouches for the person, and the service that holds the record did not check the person itself (7.6) |

**Each word says what was done, and nothing more.** `reviewed` does not say that a legal name was confirmed. `verified` does not say that anyone at the service looked at the person. The words are not steps on a ladder, and a Reader MUST NOT treat one as including another.

A service MUST NOT write `verified` when no legal identity was checked. When `assurance` is `reviewed`, `human_reviewed` MUST be `true`. A service that relies on another to check legal identity MUST publish which one it uses.

A person-checking service SHOULD give each service that asks a different `ref` for the same person, so that two of them cannot match their records.

The verification method MUST NOT appear in a claim.

### 7.2 Likeness assets

A person's voice, image or video, or a digital replica, is referenced by hash and, where available, by its C2PA manifest. The asset itself MUST NOT be embedded in an ARCLIVE document.

### 7.3 Usage policies

A likeness registry keeps each person's usage policy.

A policy has an `id` and a `version`. It holds the person's standing terms: the uses the person welcomes, the uses the person rules out, and the person's **minimum visibility** (7.4.1).

The welcomed uses and the minimum visibility are public. The uses the person rules out are held by the likeness registry alone. They are never shown to a production and never written into a claim. A likeness registry that declines a brief because of one says only that one or more categories are unavailable, and MUST NOT say which.

A brief that discloses less than the minimum does not clear.

ARCLIVE defines two modes. Under `open-call`, the person's standing terms answer the brief. Under `ask-first`, the person reads it and answers. A likeness registry MAY define others in its own namespace.

**Uses no standing terms cover.** A likeness registry MAY set uses that always need the person's own answer, whatever the person's standing terms say: for example nudity, sex scenes and sexual violence. It MUST publish the list. A brief for one of these uses is an `ask-first` brief. **[review]**

### 7.4 Briefs

A **brief** is a production's request to portray a character. It is a document of its own.

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | |
| `production` | Yes | The requesting production |
| `by` | Yes | Who issues the brief for the production |
| `created_at` | Yes | |
| `about` | Yes | `{ atlas, atlas_version }`: the Atlas and the version the scenes are read from |
| `character` | Yes | The element |
| `portrayal_type`, `likeness` | Yes | Section 7.0 |
| `scenes` | Yes | The scenes the portrayal covers |
| `usages` | Yes | Categories of use (media, distribution, advertising, training) |
| `territory`, `term` | Yes | Where and for how long |
| `mode` | Yes | `open-call` or `ask-first`: how the production asks to be answered (7.3) |
| `discloses` | Yes | The visibility level the production will show the person (7.4.1) |
| `pages` | When `discloses` is `pages` | `{ hash, meta_key }`: the script pages the production attaches, by pages fingerprint (3.4) and location |
| `name_credit` | No | Whether the production asks to credit the person by name |
| `undertaking` | Yes | `{ by, at }`: who gave the production's undertaking, and when (below) |
| `registry`, `person` | No | The likeness registry and the person asked, when the brief is addressed to one person |

A brief names scenes. It does not carry them, and the pages are never in it.

**The mode.** A likeness registry answers an `open-call` brief from the person's standing terms alone. When those terms do not reach the use, it says so, and the production may send a new brief in the mode `ask-first`. A likeness registry never turns an `open-call` brief into a request to the person by itself. An `ask-first` brief goes to the person even when standing terms would have covered it.

To ask about a scene that fell outside a consent's terms (7.7), a production sends a new `ask-first` brief that names that scene.

**How long pages are held.** A likeness registry that receives pages MUST say, before it takes them, how long it holds them. It SHOULD delete the pages and the salt once nobody has to read them, and keep the fingerprints.

**The production's undertaking.** By issuing a brief, a production undertakes that the use stays within the categories the brief declares (`portrayal_type`, `likeness`, `usages`, `territory` and `term`) in every version of the Atlas, for as long as a consent that answers the brief stands. It is given once, in the brief. It is not repeated when the Atlas changes. **[review]**

Because a brief cites scenes, it can show the person exactly what the character does, where, and in what state, scene by scene. This is designed to support the specific description of intended uses that some digital-replica laws call for. **[review]**

#### 7.4.1 Visibility

Seeing how a likeness will be used is what lets a person agree to it. A production may not be free to show everything before release. Four levels set the balance. Each includes the ones before it.

| Level | The person is shown |
|---|---|
| `category` | The categories of use, the territory and the term |
| `character` | Also the character, and the facts on record about it |
| `scenes` | Also each covered scene: its heading, who and what is present and how (5.6), the character's look (5.6), and the changes that take effect there |
| `pages` | Also the script pages of the covered scenes |

1. The person's policy sets a minimum (7.3).
2. The brief declares what the production will disclose.
3. A brief clears only when what it discloses meets the minimum.
4. The claim records the level the person was shown, and whether pages were attached (7.5).

What is shown at the `scenes` level is read from the Atlas version the brief names. If a description that the writer did not write is ever shown, the claim says so and names who wrote it.

### 7.5 Consent **[review]**

A **consent** is a claim made by a person about a portrayal. It has two linked forms. **[review]**

**The instrument** is the human-readable document the person signs. It MUST:

1. present the intended uses, scene by scene where the person reviews the scenes (7.6),
2. where the person reviews the scenes, collect the person's initials on each, and a signature on the whole,
3. collect the attestation of the person's counsel or union representative when one takes part (7.6).

**The claim** is the machine-readable record, and is the authoritative source for the person's current terms.

The claim is a claim document (8.2) with `claim: "consent"`. Beside the fields every claim has, it carries:

| Field | Required | Meaning |
|---|---|---|
| `person` | Yes | A person reference (7.1) |
| `portrayal` | Yes | `{ character, production, portrayal_type, likeness }` (7.0) |
| `brief` | Yes | `{ id, hash }`: the brief the consent answers, by identifier and document fingerprint (3.4). The brief carries the production's undertaking (7.4). |
| `terms` | Yes | The terms the consent rests on (below) |
| `scope` | Yes | `{ scenes, usages, territory, term, name_credit }` |
| `scope.scenes` | Yes | Each is `{ scene, status, hash, initialed, changed }`, and `omitted` when the production omitted the scene (below) |
| `scope.name_credit` | No | Whether the production may credit the person by name |
| `consent_method` | Yes | How the person agreed: `confirm`, `sign` or `sign-countersign` (7.6) |
| `instrument` | When the person signed one | `{ hash, meta_key }`: the signed document's fingerprint and location |
| `attesting` | Yes | The attesting parties: the person, and counsel, a union or an advocate where one takes part. Each is `{ role, ref, signed_at }`: `role` is `person`, `counsel`, `union` or `advocate`, `ref` is the reference for that party, and `signed_at` is there when the party signed. |
| `representation` | Yes | 7.6 |
| `compensation` | No | A reference only. Terms are private. |
| `shown` | Yes | `{ level, pages_attached, description }`: what the person was shown (7.4.1) |
| `check` | On an entry issued because the Atlas changed | `{ result, read }` (7.7) |

**Terms.** Every consent names the terms it rests on. A person's concerns end where those terms end.

| `terms.kind` | The terms are | `terms` carries |
|---|---|---|
| `policy` | The person's standing terms. The person agreed in advance, and this use falls under them. | `id` and `version` of the policy, `mode`, and `categories`: the welcomed categories this use falls under |
| `agreement` | An agreement the person signed with an advocate (7.6), which the advocate holds. The person agreed in advance, there, and this use falls under it. | `held_by`: the advocate. `attested_at`: when the advocate stated that it holds the agreement. `mode`, `categories`, and `policy`: `{ id, version }` of the standing terms the advocate gave the likeness registry for the person |
| `agreed` | Terms set for this brief, when the person read it and agreed | `id` of the brief, `version` of the agreed terms (1 at signing, and one more each time the person and the production amend them), `mode`, and `policy`: `{ id, version }` of the person's policy, when it also applied |

The agreed terms themselves are the signed document in `instrument`. Under `confirm` nothing is signed for the use, so a claim need not carry one. A claim never holds a use the person rules out, and never says which term a use fell outside.

**What the scope says.** `usages` are categories of use from the list the likeness registry publishes. `territory` is `worldwide`, or the places the terms name, in words. `term` is a length of time in the form of ISO 8601, such as `P2Y` for two years. Where the terms name no other start, it runs from the `issued_at` of the first entry. A producer who plans to shoot later can name a start in the terms, and `term` then gives the start and the length, in the same standard's form: `2027-03-01/P2Y`. **[review]**

**Scenes.** `hash` is the scene's fingerprint in the Atlas version the entry names. For a `removed` scene it is the last fingerprint the scene had. `initialed` is `{ at, hash }`: when the person initialed the scene at signing, and the scene's fingerprint then. It is carried unchanged into every later entry. `changed` is true when the scene changed since the last entry that gave it a status other than `waiting` (7.7). A scene's `status` is:

| `status` | Meaning |
|---|---|
| `active` | The consent covers the portrayal in this scene |
| `outside` | In this Atlas version, the use in this scene is outside the terms (7.7) |
| `waiting` | The scene changed, and a person has to read it before the likeness registry can answer (7.7). It is not yet covered. It is not a refusal. |
| `declined` | The person declined this scene at signing |
| `removed` | The scene is no longer in the Atlas |

**A scene the production omits.** A scene the production omitted (5.12) is still in the Atlas, and it keeps its status in the consent. Its entry carries `omitted: true`, and nothing of the scene is made while it is omitted. When the scene comes back, it is a changed scene and is checked again (7.7), even when its fingerprint is the one it had.

**The end of a consent.** A consent ends in one of two ways, and each is a last entry with its own seal.

| `status` | When |
|---|---|
| `withdrawn` | The person took the consent back, directly or through the advocate that acts for the person |
| `expired` | The term is over |

From that entry's `issued_at`, the consent covers no scene, whatever each scene's `status` was. That entry carries no `check`, and no entry follows it. A production MUST NOT make anything new with the person's likeness under the claim. What a withdrawal means for work already finished, and for payment, is for the terms in `instrument`. A likeness registry MUST let a person withdraw, and MUST issue the `expired` entry when the term ends. **[review]**

### 7.6 How the person agreed, and representation

A likeness registry MAY issue a consent for any portrayal, including a digital replica, whether or not the person is represented. Representation is evidence. It is not a condition of issue.

`consent_method` records how the person agreed. Under `sign` and `sign-countersign` there is a signing ceremony. Under `confirm` nothing is signed for this use.

| `consent_method` | What took place | The claim must carry |
|---|---|---|
| `confirm` | The person agreed in advance to a category of use, and this use falls under it. The person did not review the scenes one by one. | `terms` of kind `policy` or `agreement` |
| `sign` | The person read the brief, initialed each scene and signed the whole. | `terms` of kind `agreed`, and `shown.level` of `scenes` or `pages` |
| `sign-countersign` | As `sign`, and a representative also signed. | As `sign` |

Every consent claim MUST record the evidence its likeness registry holds:

1. **What the person agreed to.** The terms in `terms`, the Atlas and its version in `about`, and in `scope.scenes` each scene with its fingerprint.
2. **What the person was shown.** `shown`. A scene the person initialed carries `initialed`. A scene without it was not reviewed one by one.
3. **Whether the person was represented.** `representation.type` is `counsel`, `union` or `none`. It MUST be present. `none` means neither counsel nor a union took part, and is a complete answer.
4. **What a representative attests,** when there is one. The representative is listed in `attesting` and named in `attested_by`.
5. **How the person is known.** `person.assurance`, with one of the four words of 7.1.

| Field | Meaning |
|---|---|
| `counsel_negotiated` | Counsel negotiated the licensing of the person's digital replica rights on the person's behalf |
| `terms_clear_and_conspicuous` | Counsel attests the commercial terms are stated clearly and conspicuously in the contract |
| `cba_covers_digital_replicas` | The union's collective bargaining agreement expressly addresses uses of digital replicas |

**An advocate.** A firm that manages the person's work, such as a management firm or a talent agency, is the person's **advocate**. An advocate is not representation: in the laws that ask whether a person was represented, the word means counsel or a union. An advocate is recorded in a member of its own, `advocate`, and never in `representation`. **[review]**

| Field | Required | Meaning |
|---|---|---|
| `advocate.ref` | Yes | The likeness registry's identifier for the firm |
| `advocate.agreement.held` | When the consent rests on the agreement | True: the firm states that it holds the person's signed agreement |
| `advocate.agreement.attested_at` | With `held` | When the firm said so |

**A consent that rests on an advocate's agreement.** Many people signed an agreement with a firm before a likeness registry existed. Those are terms the person already agreed to. A likeness registry MAY issue a consent that rests on them. The claim then has `terms` of kind `agreement`, lists the advocate in `attesting` and not the person, and has `person.assurance` of `attested` unless the likeness registry also checked the person. The agreement may be on paper and is private: the likeness registry holds the firm's statement, not the agreement. Such a claim has the `consent_method` `confirm` only. An advocate's statement is never recorded as the person's signature or initial. **[review]**

An initial is evidence of what the person read. It does not make the consent depend on the scene's text staying as it was (7.7).

**A license.** A likeness registry MAY wait to issue a consent until the production holds a license for the use. Until the claim is issued there is no consent, whatever the person answered. A license need not carry a payment. Its price and its terms of payment are not part of the claim. **[review]**

A likeness registry MUST NOT record a review, an initial, a showing or a representation that did not take place.

A reader with requirements of its own, such as a studio that accepts only represented consent for a digital replica, filters on these fields. ARCLIVE records the evidence and leaves that decision to the reader. **[review]**

### 7.7 Keeping consent current **[review]**

A consent rests on its terms (7.5), not on the wording of the script. The person agreed to a use. The person did not approve the script. A change to a covered scene does not by itself suspend a consent, and nobody is asked to initial a scene again.

An entry is pinned to an Atlas version. The scenes in its scope are its **covered scenes**, and their blocks in that version are its **covered blocks**.

**A later version.** A later version of the pinned Atlas is an Atlas with the same identifier and a higher version, or an Atlas from another issuer whose `parent`, followed back, reaches the pinned version (3.6). A likeness registry checks a later version from another issuer the same way. Where that Atlas says `parent.salt` is `new`, no fingerprint can be compared, and every scene in scope is treated as changed.

**Which scenes stay in scope.** In a later version, a scene is **in scope** when:

* it has a covered scene's identifier, or
* every block in it after its heading is a covered block, found in the same order, each covered block used once across all scenes.

The second case follows text that the writer split off, merged or moved under another identifier. Blocks are matched in order and used once because short blocks repeat: a character's name above a speech, or a one-word line, has the same fingerprint wherever it appears.

No other scene is in scope. A production adds a scene with a brief (7.4).

A covered scene is `removed` when its identifier is gone and none of its blocks were found. An omitted scene is not removed: its identifier is still in the Atlas (5.12).

**A scene that comes back.** A scene that was omitted and comes back is a changed scene. The check reads the use the production now intends for it, against the consent's terms. Bringing a scene back by generated images may be a different use from the one the person agreed to: a consent to a `performed` portrayal does not cover a scene made with a `digital-replica` (7.0).

**Which scenes changed.** A change to formatting, capitals, punctuation, white space or scene numbers changes no fingerprint (3.4) and is not a change. A scene in scope **changed** when its fingerprint is not a covered scene's fingerprint. It also changed when the Atlas's record of it differs: an element is present that was not, the portrayed character is present in a different way (in person, `heard` or `pictured`), or the portrayed character's look differs (5.6). A look differs when the character's variant differs, when the things worn or held by the character differ, or when one of those things is in a different variant. Variants are compared by what they hold, their `condition` and `age`, and an element with no variants is the same as one in a variant with no condition. So a first injury in a late scene does not change the scenes before it. A likeness registry that reads below the `scenes` level sees the fingerprints only.

**The check.** When a likeness registry receives a new version of an Atlas that a consent is pinned to, it MUST:

1. find the scenes in scope, and which of them changed,
2. check the use in each changed scene against the consent's terms,
3. issue a new entry pinned to the new version. The entry lists each scene in scope with its fingerprint, its `status`, and `changed` where it changed. It carries `check`.

The check reads no more than the brief disclosed (`discloses`, 7.4). It reads for one purpose: to see whether the use in a changed scene goes past the terms. This holds for a consent under standing terms too. Reading a scene for the check shows the person nothing, so `shown` does not change, and `check.read` may name a higher level than `shown.level`.

| `check.read` | The likeness registry reads | And relies on |
|---|---|---|
| `category` | Nothing of the scenes. The fingerprints show which scenes changed. | The production's undertaking |
| `character` | The facts on record about the character | The production's undertaking |
| `scenes` | For each changed scene: its heading, who and what is present and how, the character's look, and the changes that take effect there | The production's undertaking, because no action or dialogue is read |
| `pages` | The pages of the changed scenes. The salt shows they are the Atlas's pages (3.4). | Nothing more |

**What is compared.** The likeness registry compares what each changed scene has the character be, do, wear, hold or undergo, and the state the character is in, with the terms the consent rests on (7.5): the uses the person rules out, the uses the person welcomes, and what the agreed terms say. It also compares the portrayal type, the likeness, the usages, the territory and the term. A use is **outside the terms** when the person ruled it out, when it always needs the person's own answer (7.3) and has none, or when the agreed terms limit the use and this goes past the limit. Any other change is within them: a new line of dialogue, another thing in the hand or a new name for the character is no reason by itself.

The likeness registry holds those terms, and the claim does not. So nobody can repeat the check from the claim and the Atlas alone. A Reader checks which scenes changed and that the entry says so (12.1), and relies on the likeness registry for the rest.

An invented example. A person rules out smoking, and agrees to play Pell in two scenes. In the next version Pell strikes a match and burns a letter in one of them, and lights a cigarette in the other. Both scenes changed. The first is within the terms: nothing the person ruled out takes place. The second is `outside`. The entry says which scene, and never says why.

**A new name.** A character the writer renames keeps its identifier, so a consent follows it (3.6). The name stands in every cue and in most action lines, so every scene with the character changes, and every one waits for the check. An issuer that ties a new name to an old record SHOULD tell the writer, and a likeness registry SHOULD check that the writer or the production confirmed it is the same character. The Atlas says so in the character's `renamed` (5.1). The person who is portrayed is not asked: a new name is within the terms.

**What the check rests on.** Below the `pages` level a likeness registry cannot read the action or the dialogue. There the check rests on the production's undertaking, which the production gave once in the brief the claim names (7.4, 7.5). Nothing is asked of the production when a version changes.

**What the entry records.**

| `check.result` | Meaning | In the entry |
|---|---|---|
| `unchanged` | No scene in scope changed | Every scene keeps its status |
| `within` | Every changed scene is within the terms | Every scene keeps its status. The consent stands. Nobody is asked. |
| `outside` | The use in at least one changed scene is outside the terms | That scene's status is `outside`. The other scenes keep their status. |
| `waiting` | The check is not finished: at least one changed scene waits for a person to read it | That scene's status is `waiting`. A changed scene that has its answer has the status the answer gives it. |

A scene whose status is `outside` is not covered in that version. The terms never reached that use. A render tool MUST NOT use the scene until a later entry lists it `active`: after a version in which the use is within the terms, or after the person and the production amend the terms. Nobody is asked to initial it.

What a likeness registry does when a scene is outside the terms, whom it tells, in what order and how long it waits, is its own process. It may offer to put the scene to the person, or to find someone else for it. This specification records the outcome only.

**Between a new version and its entry.** An entry speaks for the version it names. In a later version, a scene is covered when its fingerprint there is the `hash` in the latest entry. A scene that changed waits for the entry that records the check, and is covered once an entry pinned to that version lists it `active`. A likeness registry SHOULD answer within seconds where its check is sure. The scenes that did not change stay covered while the production waits.

**A scene that waits for a person.** **[review]** Some scenes need a person to read them before the likeness registry can answer. It MUST then tell the production when the answer is due. It SHOULD issue the entry at once, with that scene `waiting`, so that the answers it already has reach the production. When the reading is done it issues the next entry, pinned to the same Atlas version, which gives the scene its status.

* `waiting` means not yet covered. A render tool MUST NOT use the scene until a later entry lists it `active`.
* `waiting` is not a refusal, and a Reader MUST NOT show it as one. It says that the answer is not in, and nothing about what the answer will be. The entry never says what in the scene needs a person.
* `waiting` stands only in an entry that carries `check` with the result `waiting`. The first entry of a consent never has it.

A likeness registry SHOULD publish how long such a reading takes it.

A likeness registry MUST NOT record a check it did not make. `check.read` MUST NOT name a level above what the likeness registry read, or above what the brief disclosed. This specification does not say how the check is made.

### 7.8 Consent inside media

ARCLIVE builds on the **CAWG Consent Assertion** (label `cawg.consent`), published by the Creator Assertions Working Group as a working draft (Version 1.0 Draft, 12 July 2026). The draft may change; ARCLIVE will follow it.

The CAWG assertion does not store consent. It carries a signed reference from a media file to the authoritative source of consent. In ARCLIVE, that source is the consent claim (7.5). A rendered file that depicts a real person SHOULD carry, in its C2PA manifest, a `cawg.consent` assertion with one entry in `consent_references`:

| CAWG field | ARCLIVE value |
|---|---|
| `uri` | The consent claim's `id`, which is the address its likeness registry serves it at |
| `reference_type` | `permission_record` |
| `consent_domain` | `identity` |
| `bound_actor` | A reference to the person's `cawg.identity` assertion |

The draft says a consent reference should carry the binding for its domain, and that for identity consent the binding is `bound_actor`. So an ARCLIVE entry SHOULD include `bound_actor`, which means the person needs a `cawg.identity` assertion in the same manifest. An entry without it still points at the consent claim, and does not tie the claim to a named person inside the file. The draft also leaves open whether the assertion keeps its own label or moves inside `cawg.metadata`; ARCLIVE will follow the published text.

The two designs agree on the point that matters most: the person's authority stays the source of current terms, and terms can change at the source without modifying the file. Section 7.7 is how ARCLIVE keeps that source current.

### 7.9 Depictions of real people

A depiction that binds a real person MUST reference an active consent whose scope covers the depicted scene. A depiction whose people are all `open` needs no consent. This keeps the faceless sketch the zero-friction default.

### 7.10 Usage events

A render tool records each use of a consented likeness as a usage event `{ consent, depiction, at, usage }`. Usage events are unsealed by default and are sealed when a payment is made against them.

---

## 8. Proof

### 8.1 Authorship and provenance **[review]**

Two records answer two different questions.

| | Authorship claim | Provenance record |
|---|---|---|
| Says | This writer wrote this work, and who attested to it: the writer, or another party (8.2) | These are the pages of this draft, and this draft came after that one |
| About | A work, from the first draft it covers | One draft of the script |
| Made | When a writer attests, or when another party attests to a writer's authorship. A new entry only when that changes: a writer joins, leaves or withdraws, or the other party takes the attestation back | For every draft, attested or not |
| Chain | Its own earlier entries | The draft before |
| In the Atlas | `proof.authorship` | `proof.provenance` |

**An authorship claim** is a claim (8.2). Its `about` names the work, as `{ work, from_script_hash }`: the Atlas's `id`, and the fingerprint of the first draft the attestation covers. It covers that draft and every later draft of the same work until a new entry says otherwise. When someone who is not named in the claim has written on the script, the claim's issuer SHOULD ask the writers to confirm the claim, and records the answer as a new entry. **[review]**

**A provenance record** says which draft an Atlas was read from. It is `{ script_hash, seal, previous }`:

| Field | Required | Meaning |
|---|---|---|
| `script_hash` | Yes | The fingerprint of the draft's pages (3.4) |
| `seal` | Yes | A seal reference (8.5) over the draft, made by the writing tool when the draft was saved |
| `previous` | No | The seal reference of the draft before, when there is one |

A provenance record carries no attestation and names no person. It is made for every saved draft, so an Atlas read from a draft nobody has attested still says which draft it was. A seal made before this version that carries an attestation inside it stays as it is and still checks.

An Atlas SHOULD carry `proof.provenance` for the draft it was read from. A Reader that has the pages checks that their fingerprint is `script_hash`. A Reader MUST NOT read a provenance record as a claim of authorship.

### 8.2 Claims

Authorship and consent are both **claims**. A claim is a document of its own. The party that issues and seals it is the **claim's issuer**. The claim's issuer serves it at a lasting https address, and that address SHOULD be the claim's `id`.

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | The claim's lasting identifier |
| `claim` | Yes | `consent` or `authorship` |
| `issuer` | Yes | The claim's issuer: a likeness registry, or the issuer of the Atlas |
| `issued_at` | Yes | |
| `entry` | Yes | This entry's position in the claim's history, from 1 |
| `about` | Yes | For consent, `{ atlas, atlas_version }`. For authorship, `{ work, from_script_hash }` (8.1) |
| `status` | Yes | `offered`, `active`, `withdrawn`, `expired`, `superseded` |
| `test` | When it is a test | True on a claim made to test a system. It stands for nothing (below). |
| `seal` | Yes | A seal reference (8.5) |

A claim that its person or its writer takes back is `withdrawn`. **[review]**

**A test.** A claim's issuer MAY issue claims to test a system. Each carries `test: true`, is sealed with a key that seals nothing else, and is served at an address that no real claim could have. Its key's entry in the published list says it is a test key. A Reader MUST NOT rely on a claim that carries `test`, and MUST refuse a claim without `test` whose seal was made with a test key. A test is never logged with a seal registry's real entries.

**What an authorship claim says.** It says that somebody attested to a writer's authorship of the work, from the draft that `about.from_script_hash` names (8.1). `role` says what that writer did: `writer`, `co-writer`, `adapter` or `translator`. The claim MAY name the writer in `writer`, and only when the writer agreed to be named there. A claim without `writer` does not say who the writer is, and a Reader MUST NOT present it as if it did. An issuer issues no authorship claim when nobody has attested.

**Who attested.** An authorship claim MUST carry `attesting`, a list of exactly one attesting party, as `{ role, ref, signed_at }`. Two parties who attest make two claims, so either can take its own back.

| `attesting.role` | Who attested |
|---|---|
| `writer` | The writer, to their own authorship |
| `issuer` | A person who works for the claim's issuer, and who is not a writer of the work |
| `third-party` | Anybody else |

An automatic check is attested by whoever runs it, so one that the claim's issuer runs has the role `issuer`. The check itself is a method and never an attesting party.

`ref` is an identifier that the claim's issuer can trace to the person or the organization. It MAY be opaque, and it SHOULD be when that party has not agreed to be named. `signed_at` is when they attested, and is optional.

* A writer attests only to their own authorship. An issuer MUST NOT use the role `writer` for a statement that someone else made for the writer.
* Another party MAY attest whether or not the writer has. Its claim does not say that the writer attested, signed or agreed to anything.
* A Reader that shows an authorship claim MUST show which of the three attested. It MUST NOT show an attestation by the issuer or a third party as the writer's own.

A claim is never edited. Each change of state (a new Atlas version checked, a scene found outside the terms, amended terms, a withdrawal, an expiry) is a new entry with the next `entry` number and its own seal, whose `parent` names the seal before it. The address serves the latest entry. The claim's issuer keeps every earlier entry and serves it on request.

A claim's issuer SHOULD log each entry with a seal registry (2.2).

An Atlas's issuer MAY also carry the writer's authorship claims inside the Atlas, in `proof.authorship`. A copy there MUST match the claim that the claim's issuer serves.

**What a seal covers.** The sealed entry MUST include the document's fingerprint (3.4), so a verifier can tell that the text it was shown is the text that was sealed.

### 8.3 Proposals and commits

The writer is the authority over the Atlas. Everyone else proposes.

A **Proposal** is a document of its own (3.1):

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | |
| `atlas`, `base_version` | Yes | The Atlas and the version the proposal was made against |
| `by` | Yes | Who proposes: `writer`, or an envoy |
| `state` | Yes | `pinned` (held for review) or `preview` (shown in place, not yet part of the Atlas) |
| `created_at` | Yes | |
| `operations` | Yes | One or more operations |

An **operation** is `{ op, target, value, reason }`. `target` names the record changed; `value` carries the new record in Atlas form. The operations are:

| `op` | Target | Value |
|---|---|---|
| `add-element`, `add-scene`, `add-moment`, `add-change`, `add-binding` | (none) | The new record |
| `update-element`, `update-scene` | The record | The changed record |
| `retire-element` | The element | (none) |
| `add-fact` | The element | The new fact |
| `update-fact` | The fact | The changed fact |
| `confirm-fact`, `reject-fact` | The implied fact | (none) |
| `promote-settlement` | The element | The new `declared` fact, with `settlement: { depiction, production }` naming its source |

A **commit** applies proposals, or the writer's own operations, and creates a new Atlas version. Only committed changes appear in the Atlas, in `proof.commits`:

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | |
| `by` | Yes | The writer, or someone the writer delegates |
| `at` | Yes | |
| `proposals` and/or `operations` | At least one | What the commit applies |
| `creates_version` | Yes | The Atlas version it creates |
| `seal` | No | A seal reference |

An envoy MUST NOT commit.

### 8.4 Seals are required

This section requires seals on authorship and consent claims. ARCLIVE does not define a seal. It links to the Metistry open specification, [section 7](https://github.com/Metistry-Dev/metistry/blob/main/spec/07-proof-of-change.md), which does.

That section is in **early access**. The Nexus Seal is in production use in early implementations. Metistry publishes a summary of the seal and the full text of section 7.6 (seal references). The full normative text and the verification keys are available to implementers on request, through Metistry. Until that text is public, an implementer that issues sealed claims needs early access.

**Without early access.** Everything but the seal can be built and tested. A claim made to test a system or to show its shape MAY carry a seal reference whose `standard` is `example/unsigned`. Its `id` is any value in the form of a fingerprint, and points at nothing. It carries `test: true` (8.2), it proves nothing, and a Reader MUST NOT rely on it.

### 8.5 Seals

A **seal reference** is `{ standard, id, at }`, with the optional fields defined in [Metistry specification section 7.6](https://github.com/Metistry-Dev/metistry/blob/main/spec/07-proof-of-change.md#seal-reference). For a Nexus Seal, `standard` is `metistry/nexus-seal` and `id` is the seal's digest, written as `sha256:` followed by the digest. A seal reference never carries the evidence it seals.

What MUST be sealed:

* authorship claims,
* consent claims, with every later entry,
* usage events at payment.

Everything else MAY be sealed. Changes to an Atlas, depictions and unpaid usage events otherwise live in append-only storage, where updates create new versions and history is kept.

An implementation that seals MUST publish the public keys needed to verify its seals. For a Nexus Seal, the signature methods are those of [Metistry specification section 7.4.1](https://github.com/Metistry-Dev/metistry/blob/main/spec/07-proof-of-change.md#signature-methods).

Verification is federated, as Metistry section 7.5 describes. An implementation that seals MAY run its own verifier and name it in a seal reference's `verifier` field. Metistry's verifier can check any Nexus Seal whose keys are published.

### 8.6 Meta Keys

A **Meta Key** is a URI that resolves to deeper evidence: a signed instrument, a process record. An ARCLIVE document holds the key, never the evidence.

---

## 9. Authority

| Actor | May |
|---|---|
| Writer | Commit; confirm or reject implied facts; declare facts; promote settlements |
| Production | Settle open facts for its own production; issue briefs |
| Person | Grant, decline or withdraw consent |
| Implementer's envoy | Read; propose; record depictions, bindings and usage events |
| Analysis | Propose implied facts, and place structure marks in a structure record, with attestations |

Every proposal and commit is traced: who acted, what changed, and when.

---

## 10. Drawing from an Atlas

An Atlas never says how its world will look. A Reader MAY draw it, generate it or picture it in any other way, by its own mapping (3.3). Two rules hold for every such Reader, because they protect people and the writer:

* It MUST NOT show a recognizable real person without a consent (7.9).
* It MUST show an `open` fact (5.2) as unresolved, unless the fact has been settled for that production (5.9).

Example 3 in Appendix B shows a storyboard made this way.

---

## 11. Privacy

These are design choices, stated openly.

1. No biometrics. Persons are referenced, likeness assets are hashed.
2. The uses a person rules out never leave the likeness registry that holds them.
3. Compensation terms are referenced, never stored.
4. Verification appears as a level, never as a method.
5. Faces stay open by default.
6. How an implementation analyzes a story stays with the implementation (1.4). A structure record carries results and attestations, not reasoning.

---

## 12. Conformance

A **role** is what an implementer does. An implementer may take one role or several.

| Role | An implementation |
|---|---|
| **Issuer** | Produces Atlases that pass the checks of 12.1 and, when given a parent, starts from it (3.6) |
| **Reader** | Reads Atlases, runs the Reader checks (12.1), honors grades, never contradicts a `stated` fact |
| **Proposer** | Reader, plus produces Proposals and records bindings and depictions |
| **Annotator** | Reads an Atlas and adds its own namespace to it, without reading the script. It passes on everything else unchanged (14). |
| **Likeness registry** | Keeps persons and policies, issues consent claims, and runs the signing ceremony |
| **Sealer** | Seals claims and verifies seals |
| **Seal registry** | Keeps a log as section 2.2 describes, publishes its head, answers by digest and by fingerprint with an inclusion proof, and offers no listing of its entries |
| **Witness** | Keeps the last head it signed for each log it follows, and signs a new head only after it checks a consistency proof from that one (2.2) |

Conformance is self-certified. An implementation that passes the public conformance suite for a role may describe itself as ARCLIVE-conformant for that role, naming the suite version it passed. There is no gatekeeper and no fee. Because the suite is public, anyone can re-run it to check the claim.

**Measuring an issuer.** **[review]** Scripts used to measure an issuer are never used to write its instructions or its examples. Examples in an issuer's instructions are invented. A measured result is kept apart from anyone tuning the issuer until the measurement is done. To measure, a checker, a person or a program, checks each record against the pages, without knowing which run produced it, and marks it right, wrong, or listed twice. A person checks a sample of those marks. Results that are all right or all wrong mean the check is broken.

### 12.1 Reader checks

A JSON Schema cannot check everything this specification requires.

A Reader given an Atlas MUST check that:

1. every identifier a record points at exists in the Atlas: scene places, moments, episodes, changes and bindings; every identifier in a fact's or a change's value, a place's `within`, an element's `merged_into` and `split_from`, a scene's `when.of`, and an entry's `variants`, `worn_by`, `held_by` and `location`,
2. identifiers are unique within the Atlas, including fact identifiers,
3. `told_order` runs from 1 with no gaps or repeats,
4. a scene's `heading.place` is a place element,
5. every `kind` is one of the nine of 5.1, and `subtype` is on a `thing` only,
6. every `condition` is on the list of the version the Atlas names, or in an implementer's namespace,
7. each variant a scene lists for an element is a variant of that element, and the scene is in that variant's `scenes`,
8. each `from` names a fact or a change in the Atlas,
9. no two variants of one element have the same `condition` and the same `age`,
10. a fact graded `implied` carries `confirmed` and names in `by` who read it, and the same holds for a `when` graded `implied`,
11. no variant's `from` names an implied fact that is not confirmed,
12. where `citations` is `by-block`, every citation carries `words` and no `quote`, and `from` is not after `to`,
13. every extension block carries `written_against`, on a record and in `detached`,
14. every identifier in `member_of`, in a name's `used_by` and `scenes`, in a heading's `places` and in an assumption's `elements` names a record in the Atlas, no element is a member of itself, and what `member_of` names is a `group` or carries `is_kind`,
15. a heading's `places`, where it is there, ends with `heading.place`,
16. `mentioned` stands alone in `presence`, and its entry carries nothing else that says how the element is there,
17. `count` is on a `group` only, and `real_person` only on an element whose `by` is `writer`,
18. nothing in the Atlas goes past its `work.depth`: an Atlas at `pages` or `inventory` holds no facts, changes, uses or variants,
19. `essential` and `essential_by` stand together, and every `action`, `sound` and `event` is essential, unless a person went through the list (`work.made.elements` is `person` or `mix`),
20. a change's `cause` names an `action` or an `event` that is in the change's `origin` scene,
21. `enters` is on a change of `condition` only, and the first variant the change's `origin` scene lists for the element does not have the change's `prior` as its condition,
22. where a scene carries both `hash` and `blocks`, the `hash` is the fingerprint of those `blocks` (3.4).

A Reader given an Atlas, its pages and its salt MUST also check that each citation's block has the fingerprint at its `line` in the scene's `blocks`, and, where `citations` is `by-block`, that the block has at least as many words as `words.to`.

A Reader SHOULD derive each element's variants from its facts and changes (5.11) and report any that differ from the ones the Atlas carries.

A Reader given an Atlas and its parent MUST also check that:

1. `parent.id`, `parent.version` and `parent.fingerprint` are the parent's,
2. every element identifier in the parent is in the Atlas, active or retired,
3. no identifier of the parent names an element of another `kind`, unless a `kind` correction names it,
4. every record of the parent whose `by` is `writer`, every `declared` fact and every confirmed reading is in the Atlas unchanged, unless the scene it cites is gone or its fingerprint differs, or a rejection names it or its element. An omitted scene is not gone (5.12),
5. where `parent.salt` is `kept`: for each scene whose fingerprint is the same in both, every fact, change and `when` of the parent that cites the scene is in the Atlas with the same identifier, or a `drop` correction names it, or it is a record of an element that a `retire` correction names or that names such an element. Every such record in the Atlas that the parent lacks is named in an `add` correction. A fact's value is the parent's. A change's `prior` and `result` MAY differ when the fingerprint of an earlier scene differs (3.6),
6. every correction's `target` names a record in the parent or, for `add`, in the Atlas, and its `into` or `new` names an element in the Atlas. A rejection repeated from the parent MAY name a record of an older Atlas,
7. an element that carries `merged_into` is retired, and the element it names is active,
8. every rejection in the parent is in the Atlas, unless an `add` whose `by` is `writer` names its `target`, or no block of the Atlas has the fingerprint in its `cite.block` and `parent.salt` is `kept`. Where `parent.salt` is `new`, a missing rejection is shown to the writer as a question and is not an error,
9. no rejected record is in the Atlas: no fact or change from the block in a rejection's `cite.block` has the element, attribute and value of its `record`,
10. every scene of the parent that was omitted, or that is omitted in the Atlas, is in the Atlas with its identifier and `scene_number`, and an omitted scene's records and fingerprints are those of the version its `omitted.last_live` names,
11. every extension block, structure record and `detached` entry of the parent is in the Atlas unchanged, on the same record or in `detached`, unless the Atlas's issuer knows the namespace and wrote the block again with a later `written_against`,
12. every entry of an element's `renamed` in the parent is in the Atlas unchanged, on the same element.

A Reader makes these checks from the two documents. It needs no script and no salt.

A Reader given a claim and the Atlas it is about MUST check that:

1. the claim's `about.atlas` is the Atlas's identifier, and `about.atlas_version` is a version the Reader holds,
2. every scene in a consent's scope exists in that version, unless its status is `removed`, and the portrayed character is a character element,
3. each scene's `hash` in the claim equals that scene's `hash` in that version,
4. a consent names its terms: a `confirm` claim's terms are of kind `policy` or `agreement`, a claim whose terms are of kind `agreement` names the same firm in `terms.held_by`, `advocate.ref` and `attesting`, and a `sign` claim's are of kind `agreed` and it was shown at the `scenes` level or above,
5. a binding that depicts a person names a consent whose latest entry is `active`, and which lists the scene with status `active` and with the fingerprint the scene has in the version the Reader works from,
6. the claim does not carry `test`, and the key that sealed it is not a test key,
7. a consent has a scene whose status is `waiting` when its `check.result` is `waiting`, and only then. It does not hold for a last entry (7.5), which carries no `check`,
8. an authorship claim names exactly one attesting party, with its role (8.2).

A Reader given two Atlas versions and the claim entries pinned to each SHOULD check that:

1. the later entry carries `check`,
2. every scene in scope whose fingerprint differs between the two versions has `changed` in the later entry,
3. each `initialed` in the later entry is the one in the earlier entry,
4. a scene that was `waiting` in the earlier entry, and has the same fingerprint in the later one, has `changed` there.

A structure record an Atlas carries MAY name an earlier version of that Atlas, or an Atlas it was made from, because an issuer carries a record unchanged (3.6). A Reader shows such a record as written against that earlier version, and MUST NOT read its marks as marks on this one.

A Reader given a structure record MUST check that the Atlas version it names is the one the Reader holds, unless the record was carried, that every scene its marks cite is in that version, that each term is in its declared profile where the profile publishes a term list, and that at most one strand is the baseline.

`tools/check.py` makes the checks on one Atlas, `tools/parent_checks.py` those on an Atlas and its parent, and `tools/claim_checks.py` those on a claim and its Atlas and on two entries. `tools/covered_scenes.py` says which scenes of a later version a consent covers, and which of them changed (7.7). None of them checks a document against its schema: `tools/README.md` shows how. `python tools/test_all.py` runs every test in this repository.

### 12.2 Continuity checks

A Reader check asks whether an Atlas is well formed. A **continuity check** asks a question about the story the Atlas records. Its finding is a question for the writer and never an error, because a script may intend what it finds. Each is a query over the records, and none needs a model.

| Check | It finds |
|---|---|
| Used after it is gone | An element in a scene after a change made it `destroyed`, or a character after `dead`, with no later change |
| Before its cause | A variant listed in a scene that comes, in story order, before the scene of the record that produces it |
| Worn or held by someone who is not there | A thing in a scene whose `worn_by` or `held_by` names a character who is not in the scene |
| Two answers and no change between | Two facts that give one condition or use different values, with no change recorded between them |
| A reading not yet confirmed | An implied condition, or an implied `when`, that the writer has not confirmed or rejected |
| In two places at once | One character in two scenes at one moment, in different places |
| A place used after it is destroyed | A scene whose heading names a place after a change made the place `destroyed` |

The first, second, fifth and sixth read story order (5.5). They are right as far as the Atlas's story order is right: a scene whose `when` is still a reading keeps its moment in told order (5.4). The last also gives the last moment at which a place is whole.

---

## 13. Stewardship

ARCLIVE is held in stewardship through the Legacy Impact Futures Trust, following the precedent of the Metistry open specification:

* The specification text is licensed CC BY 4.0 and the schemas and tools Apache 2.0. Copyright is held by the Legacy Impact Futures Trust.
* The Legacy Impact Futures Trust owns and runs the ARCLIVE seal registry. Anyone may run a conforming seal registry, and anyone may be a witness (2.2). The steward is not an issuer, a likeness registry or a render tool. Conformance stays self-certified, so running a seal registry gives nobody the power to admit or exclude an implementer.
* Each structure profile names its own steward, publicly. A profile's terms may be used by anyone; only its steward may attest placements (6.3). A methodology is protected by attestation, not by a restrictive license.
* Any methodology may publish a profile on the same terms. The core never requires one.

**Building with ARCLIVE.** In alphabetical order:

* **[Corale](https://corale.net/atlas)**: A service that runs the open ARCLIVE issuer: a tool sends a script and gets an Atlas back. In early access, on request.
* **[Personance](https://personance.co)**: Lets people set the terms for their own likeness. Consent claims tied to a story's scenes are in testing.
* **[StoryFlow](https://storyflowlabs.com)**: Issues Atlases and publishes the Anchor Beats profile. A free Atlas tool that runs in the browser is in testing.

The project's trustee has provided example implementations for public review.

The Trust lists any implementation on the same terms: open an issue with a name, a link and one sentence. Two seats are open: seal registry operator and witness.

No witness signs the ARCLIVE seal registry's heads at launch, unless a party other than its operator runs one. A witness that the operator runs, or that comes from the same provider, shows nothing a reader does not already have. The ARCLIVE site says this in plain words beside the head, and lists the witness seat as open.

---

## 14. Extensions **[review]**

Anyone may add a namespace to an Atlas, without asking. A namespace begins with `x-`. What a namespace holds is its owner's own: sizes and budgets, factors for a schedule, a choice of technique, a result of its own analysis that it chooses to publish (1.4), an address that says which version is current. This specification sets how a namespace travels, and nothing about what is in it.

**Where an extension sits.** An `extensions` member MAY sit at the top of a document and on any record that has an `id`: an element, a variant, a scene, a fact, a change or a structure mark. A moment carries none, because an issuer works the moments out again for each version. An extension about a moment sits on a scene at that moment. It holds one block for each namespace, as `extensions.<namespace>`.

**What every block carries.** Each block carries one core member, which anyone can read without knowing the namespace: `written_against`, as `{ id, version }`, the Atlas version the block was written against. Whoever writes the block sets it. Whoever carries the block leaves it alone. Everything else in the block is the namespace's own.

**The rules.**

* An extension never changes what a core member means. A Reader that ignores every extension still reads the document correctly.
* A Reader that does not know a namespace skips it and does not fail.
* An issuer that makes a new Atlas from a parent carries every block it does not know, unchanged, on the same record (3.6). A block it does know, it MAY write again, and then sets `written_against` to the new version.
* When the record a block sits on leaves the Atlas, the issuer moves the block, unchanged, to the top-level list `detached`, as `{ record, namespace, block }`. An element never leaves: a retired element keeps its blocks (3.6), and so does an omitted scene (5.12). The namespace's owner takes a detached block out when it has no more use for it.
* The document fingerprint leaves out every `extensions` member and `detached` (3.4). Adding, carrying or taking out a block never changes the fingerprint, so a seal or a claim over the Atlas still matches.
* A namespace's owner MAY seal its own block. The block then carries `seal`, a seal reference (8.5) over the SHA-256, in the form of RFC 8785, of `{ record, block }`: the identifier of the record the block sits on, or the document's for a block at the top, and the block without its `seal`. A sealed block cannot be moved to another record without its seal failing. Whoever carries a sealed block leaves it as it is. **[review]**
* **Sealed or not.** An unsealed block sits outside every fingerprint, so anyone who holds the file can change it unseen. A Reader SHOULD show whether each block it presents is sealed, and by whom. A block that says which version is the latest, and is not sealed by its namespace's owner, is unverified, and a Reader says so.
* **Two copies of one version.** Two annotators may each add to their own copy of the same Atlas version. The copies have the same document fingerprint, and they join by taking every namespace from both. Where both copies hold a block for the same namespace on the same record and the two differ, the copies do not join on that block: the namespace's owner says which stands, and a Reader shows both until then.

**A service that adds.** An **annotator** reads an Atlas and adds its own namespace. It does not read the script, so it is not an issuer (3.5). It passes on everything it does not read, unchanged, and never changes a core member or another namespace's block. What it hands on is the same Atlas, at the same version and with the same document fingerprint, with its block added.

**A Reader's scope.** A Reader MAY state its scope: the kinds of element and the namespaces it reads, as `{ kinds, namespaces }`. One Reader reads places and skips clothing. Another, for lengths and budgets, reads everything. A scope says what a Reader uses. It never limits what an annotator passes on. Specialized Readers MAY run one after another, each reading its own scope and adding its own namespace.

**Moving to the core.** A field that two or more independent implementers use in the same sense may be proposed for the core in a minor version. Implementations that come from one provider count as one implementer for this purpose. The example implementations the project's trustee provided count as one.

**Namespaces in use.** This repository keeps a plain list of namespaces in use, in `extensions/NAMESPACES.md`, so that two implementers do not pick the same one. Adding a line is the only step. The list grants nothing: a namespace that is not on it is as valid as one that is.

**A worked example.** Invented.

1. Draft 3 of a script has an Atlas at version 3. A workshop's tool reads it and adds a block to the gurney, under `x-workshop`: its size and a budget.

```json
"extensions": {
  "x-workshop": {
    "written_against": { "id": "urn:uuid:0b5e6f4c-8d1a-4b6e-9c2f-3a7d1e5b9c40", "version": "3" },
    "size_cm": [200, 70, 95],
    "budget": { "amount": 1800, "currency": "USD" }
  }
}
```

2. The writer changes scene 12. An issuer that has never heard of `x-workshop` makes version 4 from version 3.
3. The gurney is still in the script, so version 4 carries the `x-workshop` block on it, unchanged. It still says it was written against version 3. Version 3's document fingerprint is the same as before the block was added, so version 4's `parent` still matches it.
4. The workshop's Reader opens version 4 and finds its own block. It sees that scene 12's fingerprint changed since version 3, and that the gurney is in scene 12, so it checks its numbers.
5. A Reader that reads only places opens the same file, does not know `x-workshop`, and skips it. A budgeting Reader reads all of it.

**A tool's own factors.** Invented. A scheduling tool keeps its factors in its namespace, by scene identifier. Which phase the work is in is the tool's own business too: an Atlas records none, and starts from a parent made in any phase. This tool keys its factors by phase, since phases overlap:

```json
"extensions": {
  "x-scheduler": {
    "written_against": { "id": "urn:uuid:0b5e6f4c-8d1a-4b6e-9c2f-3a7d1e5b9c40", "version": "4" },
    "scenes": {
      "scene:4d8f218b": { "production": { "eighths": 11, "factor": 1.5, "hours": 4.1 }, "post-production": { "factor": 2.0, "hours": 9.0 } },
      "scene:ca6d2640": { "production": { "eighths": 3, "factor": 1.0, "hours": 0.8 } }
    }
  }
}
```

When version 5 arrives, the tool compares each scene's fingerprint and `length.eighths` with version 4 and works out again only the scenes that changed. Identifiers hold from draft to draft, so the rest stand.

---

## 15. Versioning

ARCLIVE uses semantic versioning. Before 1.0, minor versions may break compatibility. A document's `arclive` member names the version it conforms to.

---

## 16. Open decisions

| # | Decision | Status |
|---|---|---|
| D1 | Publish told order and story order | **Resolved.** Both are in the Atlas, under these plain names (5.5). |
| D2 | Which terms enter the Anchor Beats profile beyond the anchors and spans | **Resolved.** None. The profile holds the seven Anchor Beats and the three spans. A term's identifier is the same in every format. Display names per format come later. |
| D3 | Copyright and licensing | **Resolved** (section 13). |
| D4 | OMC-JSON details | **Resolved** against OMC-JSON v2.8 (section 3.3). |
| D5 | Consent inside media | **Resolved** (7.8): build on the CAWG Consent Assertion draft. |
| D6 | Who owns and runs the ARCLIVE seal registry | **Resolved.** The Legacy Impact Futures Trust. Anyone may run another (2.2, 13). |
| D7 | Review | Sections marked **[review]**. |
| D8 | Availability of the seal specification | **Resolved** (8.4). ARCLIVE links to Metistry specification section 7 now. Seals stay required, and the Nexus Seal specification is in early access through Metistry. |
| D9 | How something that happens is held (5.1) | **Resolved.** It is an element of a kind of its own, `event`. |

---

## Appendix A. What a Reader needs from OMC

Section 3.3 is the binding, and it is normative. Verified against OMC-JSON v2.8.

## Appendix B. Examples of another mapping

**These are examples. They are not part of the standard**, and nothing in an Atlas depends on them. They show three Readers mapping the same story side again for their own work, as 3.3 allows. The story, the tools and their terms are invented.

The story's side, as the Atlas gives it. Wen, a lamplighter, throws a storm lantern across a flooded street:

```json
{ "id": "el:wen", "kind": "character", "names": ["WEN"], "essential": true, "essential_by": "person",
  "facts": [{ "id": "fact:1", "attribute": "appearance", "value": "a burn scar along the jaw", "grade": "stated", "by": "script",
              "cite": { "scene": "scene:2", "line": 3, "quote": "a burn scar along the jaw" } }] }
{ "id": "el:lantern", "kind": "thing", "names": ["the storm lantern"], "essential": true, "essential_by": "person" }
{ "id": "el:lantern-throw", "kind": "action", "names": ["hurls the lantern"], "essential": true, "essential_by": "person" }
```

**Example 1. A generative video tool**, in its own namespace. It chooses reference images, a motion prompt and a clip length. A production that filmed the scene would choose none of these.

| In the Atlas | In this tool |
|---|---|
| `el:wen` | A character reference: three images and a fixed seed |
| `el:lantern` | An object reference, kept in frame until it lands |
| `el:lantern-throw` | One clip of five seconds, with a motion prompt and a strength |

```json
"extensions": { "x-example-video": { "written_against": { "id": "urn:uuid:0b5e6f4c-8d1a-4b6e-9c2f-3a7d1e5b9c40", "version": "3" },
  "clips": [{ "element": "el:lantern-throw", "references": ["el:wen", "el:lantern"], "seconds": 5, "motion": "overhand throw, left to right", "strength": 0.7 }] } }
```

**Example 2. A computer animation tool**, in another namespace. The same three elements become a rig, a model and an animation.

| In the Atlas | In this tool |
|---|---|
| `el:wen` | A character rig, with the scar in its skin texture |
| `el:lantern` | A model with a rigid body, so that it falls by physics |
| `el:lantern-throw` | A keyed animation on the rig, which lets go of the model at frame 14 |

```json
"extensions": { "x-example-animation": { "written_against": { "id": "urn:uuid:0b5e6f4c-8d1a-4b6e-9c2f-3a7d1e5b9c40", "version": "3" },
  "animations": [{ "element": "el:lantern-throw", "rig": "wen_v2", "releases": { "element": "el:lantern", "frame": 14 }, "frames": [1, 36] }] } }
```

**Example 3. A storyboard tool**, in a third namespace. It calls its document a board. It chooses a style, and for each frame a lens, a shot size and a camera movement.

| In the Atlas | In this tool |
|---|---|
| `el:wen` | A drawn figure with the scar, and with no face, since the pages leave the face open (10) |
| `el:lantern` | Lit, and the only warm color in the frame |
| `el:lantern-throw` | Two frames: the wind-up, and the lantern over the water |

```json
"extensions": { "x-example-board": { "written_against": { "id": "urn:uuid:0b5e6f4c-8d1a-4b6e-9c2f-3a7d1e5b9c40", "version": "3" },
  "style": { "medium": "ink and wash", "faces": "left blank" },
  "frames": [{ "scene": "scene:2", "elements": ["el:wen", "el:lantern", "el:lantern-throw"], "model_made": false,
               "shot": { "shot-size": "close-up-shot", "camera-angle": "low-angle", "camera-movement": "push-in" } }] } }
```

This tool takes its shot words from the [MovieLabs Creative Vocabulary](https://cv-mc.movielabs.com/cinematography.html), version 1.0 (July 2026). In OMC form, each frame is an `Asset` with `functionalType` `artwork.storyboard.frame`.

All three blocks can travel on one Atlas, and none of them changes a word of it. A Reader that knows none of them skips all three.

---

## Appendix C. Glossary

* **Atlas**: the whole file that records one story's world, with its citations and its writer's authorship record.
* **Attestation**: a record of who placed a structure mark, and on what basis.
* **Binding**: a link from an element to an implementer's own asset.
* **Change**: a state change of an element, with its cause.
* **Commit**: the writer's application of proposals or operations, creating a new Atlas version.
* **Consent**: a person's sealed claim covering a portrayal in specific scenes.
* **Element**: anything that exists inside the story world.
* **Envoy**: an agent acting for an implementer, which may propose but not commit.
* **Essential**: said of an element that turns or affects a storyline of a lead or supporting character, defines such a character, or defines their world (5.1).
* **Fact**: one graded, cited statement about an element.
* **Implementer**: anyone whose software reads or writes ARCLIVE records.
* **Issuer**: whoever reads a script and produces an Atlas (3.5).
* **Kind**: what an element is; or, with `is_kind`, an element that stands for a sort of person, thing or act.
* **Moment**: a point in the story's own chronology.
* **OMC form**: an Atlas written as OMC-JSON entities (3.3).
* **Proposal**: a document of operations offered for the writer's review.
* **Pulse**: timing and intensity within an episode, measured in seconds.
* **Reader**: whoever reads an Atlas.
* **Seal registry**: a log of sealed entries, which publishes its head and never its entries (2.2).
* **Settlement**: a production's decision about an open fact.
* **Story order**: the order of events in the story's chronology.
* **Strand**: one line of telling the script cuts between.
* **Structure mark**: one profile term placed in the story.
* **Structure profile**: a published set of structural terms with a named steward.
* **Structure record**: the document that holds structure marks (6.3).
* **Told order**: the order in which the script tells its scenes.
* **Variant**: an element in one condition (5.11).
