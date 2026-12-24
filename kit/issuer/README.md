# The ARCLIVE baseline issuer

**A draft.** It issues Atlases in the shape of the ARCLIVE 0.2.0 draft (`SPEC.md`). Nothing here is in force.

An **issuer** reads a script and produces an Atlas: who and what is in the story's world, which scenes each is in, what the pages state about each, and what changes. This folder is one issuer that anyone can run. It is a baseline, not the only way: section 3.5 of the draft lets an issuer use any method. An Atlas says what kind of method made each part (rules, a person, a model or a mix), and never names a product.

## How it works

The work is split between code and a **reading**.

1. **Code reads the pages.** It finds the scenes, the people who speak (from the cues) and the place each scene heading names, and gives each a short handle.
2. **A reading** lists the elements and every name the pages use for each, the facts the pages state, and the changes they show. Each fact and change cites a paragraph by number with a short quote copied from it. The form of the reading is set out in full in the prompt (`src/pass.ts`).
3. **Code builds the Atlas.** It finds the scenes each element is in by its names, builds the variants from the changes, gives identifiers, and computes the fingerprints. It then checks every string in the Atlas against the pages. An Atlas that fails the check is not written.

The kit does not say what makes the reading. It may be a person who writes it by hand, a program, or a language model the issuer chooses. The tests in `test/` use a reading written by hand.

**What a reading costs.** With a language model, one reading of a feature screenplay cost $1.63 and $2.25 at list price in the last test. The kit makes two readings by default, so about $3 to $5 a script. In earlier tests, a top model at medium effort gave nearly the same elements for about a quarter less, and smaller models lost 10 to 20 points of the elements found, so the kit's default reading stays as it is.

**Cheaper ways to a list.** With the count add-on ([`../count`](../count/)), `count` makes a first Atlas by rules with no model, and `sort --read-with COMMAND` has a model sort the names the rules found. Both stop at depth `inventory`.

## Run it

Node.js 22.18 or later. No packages to install.

```
node --experimental-strip-types bin/arclive-issue.ts prepare SCRIPT.fountain --issuer-id https://issuer.example > prompt.txt
# make the reading from prompt.txt, by any method, into answer.txt
node --experimental-strip-types bin/arclive-issue.ts finish SCRIPT.fountain --issuer-id https://issuer.example --answer answer.txt --out out/
```

Or both steps at once, with a **reading command**: any command that reads the prompt on standard input and writes the answer on standard output. ("Reader" in the draft means a program that reads an Atlas, so the kit does not use the word for this.)

```
node --experimental-strip-types bin/arclive-issue.ts run SCRIPT.fountain --issuer-id https://issuer.example --read-with "./my-model.sh" --out out/
```

`finish` and `run` write three files:

| File | What it is | Who sees it |
|---|---|---|
| `TITLE.atlas.json` | The Atlas | Anyone the writer shows it to |
| `TITLE.atlas-key.private.json` | The salt, and this issuer's table of ids | The writer, and the next issuer the writer gives the pages to |
| `TITLE.report.json` | What was read, counts by kind, what is unsure, and what the check found | The writer |

The script is a Fountain file (`.fountain`, `.txt`), a Final Draft file (`.fdx`), or a JSON list of paragraphs: `[{ "kind": "scene", "text": "INT. KITCHEN - NIGHT" }, ...]`, where `kind` is `scene`, `action`, `character`, `parenthetical`, `dialogue` or `transition`.

## The page reader's rules

Every format is read into the same paragraphs, and then the same rules run on them (`src/source.ts`). So one script in two formats gives the same scenes, the same kinds of paragraph and the same fingerprints (draft, 3.4). A reader that does not is not offered. Each rule has a test in `test/issuer.test.ts`, named by its number.

| Rule | What it does |
|---|---|
| R1 | A scene starts at a heading that begins INT, EXT, EST, INT./EXT., EXT./INT. or I/E, or that the file marks as a heading. |
| R2 | A scene number on either side of a heading (`#12A#` in Fountain, `12A ... 12A` on a printed page, `Number=` in Final Draft) is kept as the scene's number, never as part of its words. |
| R3 | A shot (ANGLE ON, CLOSE ON, INSERT, someone's POV, BACK TO SCENE, LATER...) never starts a scene and is never a character. Final Draft's Shot paragraphs are read as action, in the capitals the Shot kind sets them in. |
| R4 | An INTERCUT line never starts a scene and is never a character. |
| R5 | What a page layout adds is left out: (MORE), (CONTINUED), CONTINUED:, page numbers, revision asterisks in the margin. |
| R6 | A character's (CONT'D) is left out of the cue. |
| R7 | An omitted scene ("42 OMITTED", or a Final Draft heading that says OMITTED) is a scene with no words that keeps its number. |
| R8 | A parenthetical is words wholly in parentheses. A paragraph that goes on after the closing parenthesis is dialogue. |
| R9 | One speech is one paragraph. Dialogue that follows dialogue, with nothing between them, is joined to it, so a speech broken into several paragraphs, or into short lines on a page, reads the same in every format. A parenthetical between them keeps them apart. |
| R10 | A paragraph that is only a standard transition phrase is a transition, whatever the file says: FADE IN, FADE OUT, FADE TO, FADE TO BLACK, FADE TO WHITE, FADE UP, CUT TO, CUT TO BLACK, SMASH CUT TO, MATCH CUT TO, JUMP CUT TO, HARD CUT TO, QUICK CUT TO, TIME CUT, DISSOLVE TO, MATCH DISSOLVE TO, CROSS DISSOLVE TO, WIPE TO, IRIS IN, IRIS OUT. The list is closed, and compared by words, so capitals and punctuation do not matter. A line someone speaks keeps its kind. |

Final Draft paragraphs of a kind the kit does not have (Shot, General, and any other) are read as action, and the command-line tool says how many.
Dual dialogue is read as both speeches in order, the second cue marked `dual`. A script note is kept beside its paragraph
and a scene's arc beats are left out: neither is the script's words. A paragraph's italic, bold and underline are kept
as `runs` for the converter to write out again; no fingerprint uses them.

## The state of the pages and base measures

The issuer records only what the file states (draft, 5.12), and never infers a lock.

| | Fountain | Final Draft | PDF |
|---|---|---|---|
| Scene number as printed | `#12A#` | `Number=` on the heading | the number in the margin |
| Omitted scene | `42 OMITTED` | a heading that says OMITTED | `42 OMITTED 42` as printed |
| Length in eighths | estimated from the lines (`by: "lines"`) | the file's own (`by: "file"`) | measured from the page (`by: "layout"`) |
| Pages a scene starts and ends on | no | starts on, `Page=` | both, from the labels the pages print |
| Revision sets, the set in force, each paragraph's mark | no | yes, when any paragraph carries a mark | yes, from the pages' revision lines and margin marks |
| Locked pages | no | only when the file lists locked pages | never: a PDF does not say |
| Word counts, action and dialogue | yes | yes | yes |

The estimate counts a standard page as 50 lines, action 61 characters wide, dialogue 35, parentheticals 25. On two scripts Final Draft wrote, it came within 1.5% of Final Draft's own total, and within about half an eighth of each scene on average.

The state of a PDF's pages comes from the PDF: the converter returns it beside the Fountain, and `src/layout.ts` puts it
back on the paragraphs (kit/convert/README.md, "A PDF's layout"). A PDF lists no revision sets, so its sets are the
revision lines its pages print, ordered by date and numbered 1, 2, ...; the last is the set in force.

An omitted scene keeps its identifier, its fingerprints and what was in it, as they were in the last version in which it was live, and names that version (`omitted.last_live`). A character or thing seen only in omitted scenes stays live. A Reader leaves omitted scenes out of counts unless asked.

## What other implementers add

This issuer writes no namespace of its own (draft, 14). It carries every block another implementer added under its own label (`extensions.x-...`) to the same record in the next version, unchanged. A block whose record left the script goes, unchanged, to the top-level list `detached`. Structure records and detached blocks are carried as they were. None of it is read, checked or counted in the document fingerprint.

## The next draft

Give the Atlas before it and its key file:

```
node --experimental-strip-types bin/arclive-issue.ts run SCRIPT-v2.fountain --issuer-id https://issuer.example \
  --parent "out/TITLE.atlas.json" --key "out/TITLE.atlas-key.private.json" --read-with "./my-model.sh" --out out-v2/
```

Only the scenes that changed are read. Every element, scene, variant, fact and change that is still in the script keeps its identifier (section 3.6). A scene whose fingerprint did not change keeps its records without being read again.

- **The same issuer** keeps the Atlas's id and raises its version.
- **Another issuer** gives a new id and names the first Atlas as its parent. With the key file the salt is kept, and nothing that did not change is read again. Without it the salt is new and every scene is read.

## The salt

An Atlas never holds its salt. The salt keys the fingerprints of the script's lines, so whoever has the salt and the Atlas can test a guess at a line. It travels in the key file, with the pages, and only where the pages go.

The key file also holds this issuer's table: which heading each scene id was given to, and the number given to each variant. With it, an issuer that keeps nothing between drafts gives each draft the ids it would have given had it kept them. Another issuer may use the salt alone.

The key file names the fingerprint of its Atlas. A tool that changes the Atlas after the issuer made it, such as one where a person tags what is essential or confirms a reading, writes the key file again with `keyFile()` (`src/salt-file.ts`). Otherwise the next draft is refused.

## Read the result against the script

An Atlas that passes every check can still be wrong. The checks find a string that is not on the pages. They do not find a thing the reading missed. Read the Atlas scene by scene beside the script, and read these lists in the report, under `unsure`:

* `renamed`: what the pages now call by another name, and the reading tied to its old record. **Have the writer or the production confirm each one before a consent relies on it**, and give the answer in `renamed` (below). A consent names a character by identifier, so it follows the character to the new name.
* `ages`: characters whose age is stated in different words in different places. This issuer makes no variant for an age (5.11, rule 8).
* `conditions`, `variants` and `unconfirmed`: what one reading alone found, or read from a cause.
* `carried`: what was kept from the parent and not found again.
* `leftOut`: lines of the reading that were not used, each with why.

What this issuer does not do: it cannot tell a change the pages show from one that took place before the scene, when the first line to show the element is the line of the change. It marks that change `enters: true` (5.7), which is what the pages say. It does not record who carries an animal or a child (5.2). It does not write a group's `count` (5.1): add it by hand when the pages give a number.

## Options

| Option | |
|---|---|
| `--title`, `--kind`, `--language`, `--draft` | The work. `--kind` is feature, short, series, micro-series, episode or other. The default is feature, whatever the script's length. |
| `--issuer-id`, `--issuer-name` | Who issues the Atlas (3.5). Required: an https address under the issuer's domain, or a `urn:uuid:`. |
| `--envoy` | The name the issuer's readings carry in `by`. Default `envoy:<issuer host>/reading`. |
| `--people FILE` | Optional. The writer's own list of characters: `[{ "name": "MARA", "cues": ["MARA", "MARA (V.O.)"] }]`. |
| `--made model\|person\|rules` | `finish` and `run`: what made the reading (3.5). The default is model, so say `person` when a person wrote it. |
| `--answer FILE` | `finish`: the reading. Give it twice to join two readings. |
| `--join union\|agreed` | Two readings: keep what either found, or only what both found. |
| `--sections N` | `run`: read in sections of about N scenes, each told what the sections before it found. A first version of more than 30 scenes is read in sections of about 25 unless `--sections 0` is given. |
| `--read-with COMMAND` | `run` and `sort`: the reading command. |
| `--readings 1\|2` | `run`: how many readings to make. Default 2. |

## From code

```ts
import { prepare, finish, issue } from './src/issue.ts';

const done = await issue({ script, issuer, parent, key }, async (prompt) => myModel(prompt));
// two readings by default; { readings: 1 } for one
// done.atlas, done.key (text, private), done.report
```

## A name the writer adds

A reading can miss a name the writer wants on the list. Give it in `added`, with the kind of element it is:

```ts
const done = finish({ script, issuer, parent, key, added: [{ name: 'stretcher', kind: 'thing' }] }, answers);
```

The name is found on the pages in every scene, whether or not the scene is read again. Its element says `by: writer` (5.1), and every later version keeps it (3.6). A name that is not on the pages is left out, and the report says so. `kind` is `character`, `thing`, `clothing` or `group`. The command-line tool has no option for this yet.

## A new name somebody confirms

The report lists under `unsure.renamed` each element the pages now call something else. When the writer or the production says it is the same one, finish again with the same answers and say so:

```ts
const done = finish({ script, issuer, parent, key, renamed: [{ element: 'el:...', from: 'THE PILOT', confirmed_by: 'writer' }] }, answers);
```

The element then carries the earlier name, this version and the role that confirmed it (5.1), and every later version keeps them. When the answer comes after a version was handed out, give it with the next one, and say in which version the name changed: `at: { atlas, atlas_version }`. The command-line tool has no option for this yet.

## Two readings, and what the writer confirms

By default the issuer makes two readings of the same prompt and joins them. The report then lists, under `unsure.conditions`, each condition that only one of the two readings found, and under `unsure.variants` each variant built on one of them. With one reading (`--readings 1`), every condition is listed, and every variant built on one. A tool shows these to the writer to confirm. A condition is where two readings of one script differ most.

When it joins two readings, the issuer counts these as one:

- **One element under two names.** A thing, a piece of clothing or a vehicle one reading calls "lamp" and the other "brass storm lamp", or "the sled" and "a sled": one name ends with the whole of the other, leaving out an opening "the", "a" or "his", and both readings cite one paragraph for it.
- **One condition, two sets of words.** Two condition records on one element that cite one paragraph, whatever words each gave.
- **One change, two paragraphs.** Two changes of condition on one element in one scene, where every condition one adds is among the other's ("dead" and "dead+injured").

Each joined record carries every condition either reading gave, and is listed to confirm when the two differ.

## How the reading is made

- **A long script in sections.** A first version of more than 30 scenes is read in sections of about 25 scenes. Each section is shown the elements found so far, by handle, and every speaking character, so a thing first seen in scene 3 keeps one record when it comes back in scene 60. The answers are joined into one.
- **One order, every run.** The places from the headings and the speaking characters from the cues, both found by code; then the people who never speak; then the things that change or change hands; then what the pages state about each; then the changes.
- **Worked examples, never the rest of the script.** Each borderline choice is made against the worked examples in the prompt, not against other things in the same script. A thing is not left out because the script has bigger props. Every worked example in the prompt is invented, and none comes from a screenplay.
- **A refused line, asked again.** When a line of the reading is refused (a quote not on the pages, a condition not on the list, a handle never declared), an issuer may ask once more for that line, giving the reason. What is still refused is listed in the report. The baseline issuer does not ask again yet: it lists every refused line, with why, under `unsure.leftOut`.

## Measuring an issuer

- Scripts used to measure an issuer are never used to write its instructions or its examples. A measured result is kept apart from anyone tuning the issuer until the measurement is done.
- A checker, a person or a program, checks each record against the pages, without knowing which run produced it, and marks it right, wrong, or listed twice. A person checks a sample of those marks.
- Results that are all right or all wrong mean the check is broken.

## Tests

```
node --experimental-strip-types --test test/*.test.ts
```

## An Atlas made without the writer

`--without-writer` (or `with_writer: false` on the issuer given to `finish`) writes `issuer.with_writer: false` (draft, 3.5), for an Atlas made without the writer taking part, as an example made from a released film is. The kit makes no authorship claim in any case.

## An Atlas without quotes

`--no-quotes` (or `quotes: false` in `finish`, or a job's `quotes: false` in the service) makes an Atlas without quotes (draft, 5.2). The Atlas is made and checked with its quotes first. Then each citation's quote becomes `words: [from, to]`, the first and the last word of the quote among its block's words as 3.4 reduces them, and the Atlas says `citations: "by-block"`. Names and description values stay. The key file is made over the Atlas as it is handed out.

A later version made from such an Atlas, with its key, gets the quotes back from the new pages and the salt before it starts. A line still in the script has the same fingerprint, so its words are found. The next version has quotes again unless it is asked for without them.

## What it does not do yet

- It reads Fountain, Final Draft and paragraph lists, and a PDF or a Word file with the converter add-on (`kit/convert`), which turns them into Fountain first and has its own dependencies so that the kit itself still installs nothing.
- A scene cut before scene numbers are locked and brought back later gets a new identifier. Section 5.12 says an issuer SHOULD give it its earlier one; this issuer does not yet look in Atlases older than the parent.
- It issues no claims. An authorship claim is issued by a claim's issuer (section 8.2), apart from the Atlas.
- The structure of a story (beats, spans) is kept in a structure record (3.1), apart from the Atlas. This issuer makes none.

## License

Apache License 2.0. See `LICENSE` and `NOTICE` at the top of this repository.

## Scoring an Atlas against a key

`arclive-score` compares an Atlas with a key for the same script: another Atlas that a person has checked (one made by
hand, for one), or a key file listing the elements, `{ "arclive-key": 1, "elements": [ { "kind", "names", "scenes" } ] }`,
with scenes in told order from 1. It prints, by kind, how many of the key's elements the Atlas found, how many of its own
elements list nothing in the key (wrong, or true and missing from the key: `--json` lists them for a person to look at),
and how many list a key element a second time; then the scenes each found element is placed in.

```
node --experimental-strip-types issuer/bin/arclive-score.ts ATLAS.json KEY.json [--json]
```

An Atlas element lists a key element when they share a name, compared as the issuer compares words; failing that, when
the last word of a name matches (a plural s set aside) and the two share a scene. Tests: `issuer/test/score.test.ts`.
