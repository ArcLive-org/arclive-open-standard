# The count, the rules and the sorted count

**A first Atlas with no model.** This add-on reads a screenplay's elements by code alone: it finds the names on the pages and joins the ones that are the same thing by rules. The baseline issuer then makes the Atlas from that reading with its own `finish()`, so the identifiers, fingerprints, presence and checks are the same as for any other reading. The [sorted count](#the-sorted-count) is the next step up: a model you choose sorts the names the count found.

It runs in Node and in a browser. Its one dependency is [compromise](https://github.com/spencermountain/compromise) (MIT), which finds the noun phrases in the action. It also carries a table made from [Princeton WordNet 3.0](https://wordnet.princeton.edu/) (src/wordnet-data.ts, 587 KB, about 234 KB compressed; made by tools/make-wordnet.py), under WordNet's own license, which is copied at the top of that file. The table gives each English noun the type of its most used sense, so the count can leave out words that name an act, a feeling, a quantity or an event, and can tell a person or a made thing from the rest. The core kit stays free of dependencies: the issuer loads this add-on by path only when it is asked to, as it loads the converter.

```
cd kit/count && npm install
node --experimental-strip-types --no-warnings ../issuer/bin/arclive-issue.ts count script.fountain --issuer-id urn:uuid:...
```

## What it reads

| | How |
|---|---|
| People who speak | The cues, read by the issuer's own cue reader. A name in capitals, or the same words in the action ("Mara" for MARA), joins the person whose cue name it is, or ends or starts with. A voice cue (TOMAS'S VOICE) and a title or an age before the same name (YOUNG TOMAS) are the same person. Two names one letter apart become a question. |
| Other people | A phrase whose head word is a sort of person ("the deputy"). The same words again, after *the* or *his* or with no article, are the same person. |
| Places | The place in each scene heading. Headings with the same words are one place. A place with a name of its own inside a longer heading (MARLOW, in FERRY OFFICE - MARLOW) is a place too. A phrase that ends with that place's head word in its scene joins it ("the office" in SHERIFF'S OFFICE). A room, a building or a stretch of ground the action names is a place too, never a thing, and "the porch" in any scene is the one heading that ends in that word. |
| Things | Noun phrases in the action. Inside a scene, one head word is one thing. In a later scene, *the*, *his*, *her* or no article joins the thing named before; *a* or *an* joins it only when one earlier thing could be meant (the same last word, one and not several, nobody's in particular, no other describing words, nobody else wearing it), and otherwise starts a new one and becomes a question for a person. *Another* always starts a new one, and two owners make two things (Tomas's satchel, Bastier's satchel). |
| Kinds | Clothing words make clothing, vehicle words a vehicle (in the Atlas, a thing with `subtype` `vehicle`), animals a character. A vehicle is kept wherever it is named, and so are clothing, containers, furniture, documents, money, instruments, weapons, cloth, plants and parts of a building. Any other thing is kept when it is held, worn, named in capitals, or in two scenes or more; the rest is left out. |
| Left out | Parts of a body, words the rules cannot tell from a turn of phrase (a door, a wall, the sky), acts, sounds and events ("takes a bow", "a nod", "a loud pop"), which a person can add when one is essential, measures, what stands in brackets after a name, and words that direct the camera. |

What it does not read: descriptions, conditions, uses, story order, and whether a person is heard or pictured rather than there. Those need a reading of what the words mean.

## A later draft

`laterDraft(found, earlier, changed)` (src/later.ts) reads a new draft from the Atlas of the earlier one. The count reads the whole new draft; then what the earlier Atlas settled is put over what the rules say, so nobody makes the same corrections twice. Names joined there are joined here, a thing has the kind it has there, and what was left out stays out while its scenes do not change. Every element keeps its identifier, and only a scene that changed can add something new or raise a question.

```
node ... arclive-issue.ts count draft-2.fountain --parent "out/TITLE.atlas.json" --key "out/TITLE.atlas-key.private.json" --issuer-id urn:uuid:...
```

Without the key file nothing says which scenes changed, so every scene is read again (3.6). The names, kinds and joins still carry over; what was left out is judged by the rules again.

## Its record

The Atlas carries an extension block at the top, which every Reader may skip and which the document fingerprint leaves out:

```json
"extensions": { "x-arclive-kit": { "written_against": { "id": "...", "version": "1" }, "reading": "count-and-rules", "model": "none", "rules": 4, "assumptions": { "list": 4, "off": [], "on": [] } } }
```

`rules` is the version of the rules, and a tag in this repository has the same number (`rules-4`). Any change to what the rules do gets a new number. `assumptions` names the numbered list the rules follow ([ASSUMPTIONS.md](ASSUMPTIONS.md)) and only the names switched away from their default.

The report's first note says the same in words.

## The sorted count

The middle step between the free rules and a full reading. Code finds every name on the pages, as above, and settles the people who speak and the places in the headings. A model then answers one short code for each other name: what sort of thing it is, and whether it is new or already on the list. It never writes a name of its own, so everything in the list is on the pages. A last question looks over the finished list for entries that are one and the same.

```
node --experimental-strip-types --no-warnings ../issuer/bin/arclive-issue.ts sort script.fountain --issuer-id urn:uuid:... --read-with "./my-model.sh"
```

It works with any model you set. The command reads a question on standard input and writes the answer on standard output, as for a reading. From code: `sortedCount(blocks, ask)` (src/sorted.ts).

- **How good it is.** It finds far more than the rules alone, with about a third of the wrong entries. A full reading finds more ([figures](#how-much-it-finds)).
- **What it costs.** From $0.27 to $1.06 a script at list price, on five feature screenplays with a mid-size model. Four of the five cost less than $0.70. The longest one cost $1.06.
- **What it does not do.** It goes as far as depth `inventory`: the elements, their names and the scenes they are in. Descriptions, conditions, changes and uses need a full reading. It makes a first version only. For a later draft, use `count` or `run`.
- **What was tested.** Hosted models of three sizes from one maker, and one small open model on a laptop, which could not do it. No others were tested.
- **The check.** Every name has a number. Code checks that every number came back with a code it can use, and asks again for the ones that did not, up to three times. If some are still missing, it stops and makes no Atlas.
- **How a Reader tells.** `work.made.elements` is `rules` for the count, `mix` for the sorted count and `model` for a full reading. A person's corrections also make a `mix`, so the kit's block says which it was: `"reading": "sorted-count"`.

## The same pages, the same reading

Nothing in the count or the rules is random, and both walk the pages in order. The same pages give the same reading, line for line. (A sorted count can differ a little from run to run, because a model answers.) The Atlas's own identifiers and salt are new each time, as for every first Atlas (3.6).

## Possibly missed

`possiblyMissed(blocks, atlas)` lists the people and things the count reached in three scenes or more that an Atlas lists under no name: the same words, or the same last word ("the brass key" covers "the key"). A word for an act or an event that the pages mostly write without *the*, an owner or another noun ("work", "a stop") is left out. The issuer adds the list to its report (`unsure.possiblyMissed`) whenever this add-on is installed, for any reading, so a writer can look at what a reading may have passed over. It is a list to look at, not a correction.

## Questions that settle many names at once

`src/signals.ts` reads what the pages signal about a story's own assumptions, and turns it into one question in place of many. It changes nothing by itself; a person answers.

| Signal | The question it makes |
|---|---|
| `laterPatterns` | Things named again with *a* or *an*, in two parts: clothes and things somebody has, and everything else. It says what the pages show: "A coat is named in 9 scenes and worn by 4 different people." |
| `groupSets` | Three or more groups that share a word for who they are: "These groups look like one group." Off unless `groups-alike` is switched on ([ASSUMPTIONS.md](ASSUMPTIONS.md)). |
| `kindMembers` | The people whose names end in the same word as a kind of person: THE FERRY PILOT and A RIVER PILOT, for PILOT. |
| `otherNames` | A name used in speech, and hardly ever in the action, that is said to a speaker whose cue is another name: "BASTIER is called Rosalind in 3 scenes. Is Rosalind BASTIER?" |

## Pairs, one at a time

`askable` (src/signals.ts) picks the pairs worth asking: one of the two is in the Atlas already, or both are of a known kind, and neither is an act. An answer can change the Atlas, or the pair is not asked.

A person can say two things with one name are two things: `answerOf(items, { apart, mentions })` writes the second one as its own element, with its own scenes.

## How much it finds

Three ways of making the list, each run once on two feature screenplays that nothing here was tuned on: the rules (version 4), the sorted count, and one full reading with the kit's own instructions. Nobody read the lists, only the scores. An answer key and a checker, which is a model too, decided what is in each script and what is essential.

**What is counted:** every person, group, place, thing, piece of clothing and vehicle the pages make part of the story's world, whether or not it matters to the story (section 5.1 of the specification).

The figures below were measured on the version before this one. New figures will follow.

| Script A | The rules | The sorted count | One full reading |
|---|---|---|---|
| People who speak | 35 of 35 | 35 of 35 | 35 of 35 |
| People named only in the action | 8 of 14 | 9 of 14 | 12 of 14 |
| Groups of people | 17 of 23 | 20 of 23 | 21 of 23 |
| Places | 56 of 71 | 62 of 71 | 64 of 71 |
| Things | 67 of 155 | 94 of 155 | 143 of 155 |
| Clothing | 13 of 29 | 16 of 29 | 26 of 29 |
| Vehicles | 4 of 8 | 6 of 8 | 8 of 8 |
| **All** | **200 of 335 (60%)** | **242 of 335 (72%)** | **309 of 335 (92%)** |
| **Essential elements** | **48 of 75 (64%)** | **58 of 75 (77%)** | **69 of 75 (92%)** |
| Listed, and not an element | 25 | 5 | 6 |
| Listed a second time | 51 | 23 | 15 |
| Cost at list price | nothing | $0.27 | $2.25 |

| Script B | The rules | The sorted count | One full reading |
|---|---|---|---|
| People who speak | 70 of 70 | 70 of 70 | 70 of 70 |
| People named only in the action | 16 of 42 | 26 of 42 | 31 of 42 |
| Groups of people | 20 of 44 | 32 of 44 | 29 of 44 |
| Places | 56 of 90 | 69 of 90 | 85 of 90 |
| Things | 53 of 147 | 117 of 147 | 123 of 147 |
| Clothing | 22 of 49 | 35 of 49 | 44 of 49 |
| Vehicles | 12 of 17 | 17 of 17 | 17 of 17 |
| **All** | **249 of 459 (54%)** | **366 of 459 (80%)** | **399 of 459 (87%)** |
| **Essential elements** | **74 of 96 (77%)** | **85 of 96 (89%)** | **86 of 96 (90%)** |
| Listed, and not an element | 69 | 24 | 8 |
| Listed a second time | 112 | 54 | 31 |
| Cost at list price | nothing | $0.45 | $1.63 |

These figures replace the ones for version 3. That measurement left out furniture and scenery nobody touches, and section 5.1 does not. The answer keys are longer now, so a percentage here and one from before cannot be compared.

The tables leave out actions, sounds and events, which the rules and the sorted count never list. Script A has 18 essential ones and script B has 12.

In script B many people share one name, which the rules do not expect.

**A person decides what is essential.** Between half and three quarters of the rules' suggested tags are right, and they miss more than half of what is essential. What matters to a story is a judgment: when the same script was labeled twice, the two passes did not agree on every element. The suggestions are a start for a person, never an answer.

## What it is for

The rules alone give a reliable list of the people who speak and most of the places. They miss more than half of the things and the clothing, and they list things that are not elements. So they are a starting point for a person, a sorted count or a reading, not an Atlas to hand out as it is.
