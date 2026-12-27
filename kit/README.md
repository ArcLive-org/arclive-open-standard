# The ARCLIVE kit

**A draft.** It works to the ARCLIVE 0.2.0 draft (`../SPEC.md`). Nothing here is in force.

| Folder | What it is |
|---|---|
| [`issuer/`](issuer/) | The baseline issuer: reads a screenplay and issues an Atlas. A command-line tool and a library. |
| [`service/`](service/) | The same issuer as a web service: a job for each script, and a signed notice when it is done. |
| [`convert/`](convert/) | The converter add-on: turns a screenplay's PDF or Word file into Fountain for the issuer. Contributed by StoryFlow Labs. Its own package (`npm install` in `convert/`). |
| [`count/`](count/) | The count add-on: a first Atlas with no model, from the names on the pages joined by rules (`arclive-issue count`); the sorted count, where a model you choose sorts those names (`arclive-issue sort`); and the report's list of what a reading may have missed. Its own package (`npm install` in `count/`). |
| [`by-hand/`](by-hand/) | Reading a script by hand in the browser: the design, and the code that proposes candidates. |
| [`demands/`](demands/) | An example of another mapping, for people who schedule and budget a script. No part of the standard. |

[`NEW-VERSIONS.md`](NEW-VERSIONS.md) suggests how a new version of an Atlas, or a change to a consent, reaches other tools.

An Atlas can be made in three ways, and each can stand alone. A **person** can go through the result of any of them, and decides what is essential.

The figures below were measured on the version before this one. New figures will follow.

| | What it does | Elements found | Entries that are no element | Listed twice | Cost a script |
|---|---|---|---|---|---|
| **The free rules** (`count/`) | Code finds the names and joins them. No model. | 449 of 794 (57%) | 94 | 163 | nothing |
| **The sorted count** (`count/`) | Code finds the names, and a model gives each one a short code. | 608 of 794 (77%) | 29 | 77 | $0.27 and $0.45 |
| **One full reading** (`issuer/`) | A model reads the pages. It also gives descriptions, conditions, changes and uses. | 708 of 794 (89%) | 14 | 46 | $1.63 and $2.25 |

These are the totals for two feature screenplays that nothing here was tuned on, and the cost is at the models' list price. They count every person, group, place, thing, piece of clothing and vehicle the pages make part of the story's world, whether or not it matters to the story (section 5.1). [The figures by kind](count/README.md#how-much-it-finds) are in the count's read-me. The issuer makes two readings by default and joins them, which costs twice as much as one.

The rules also suggest which elements are essential to the story. Between half and three quarters of those suggestions are right, and they miss more than half of what is essential, so a person decides.

## Getting it

Clone the repository. The kit is not on a package registry. It needs Node.js 22.18 or later, and the issuer and the service install nothing. From the `kit/` folder:

```
node --experimental-strip-types issuer/bin/arclive-issue.ts prepare SCRIPT.fountain --issuer-id urn:uuid:...
```

The converter and the count each need one install first: `npm install` in `convert/` or `count/`.

To run every test, from the top of the repository: `python tools/test_all.py`.

The schemas, tools and this kit are under the Apache License 2.0. See `../LICENSE` and `../NOTICE`.
