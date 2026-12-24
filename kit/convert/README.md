# The converter add-on

Contributed to ARCLIVE by StoryFlow Labs, Inc. Copyright Legacy Impact Futures Trust, under the Apache License 2.0.

Turns a screenplay's PDF, Word file or Final Draft file into Fountain text, so the issuer reads every format with the
same Fountain reader and the same page rules (`kit/issuer/src/source.ts`). It is kept apart from the core kit because it
needs two dependencies, and the core kit installs nothing.

```
cd kit/convert
npm install
npm test
```

With it installed, the issuer reads a `.pdf` or a `.docx` like any other script:

```
node --experimental-strip-types kit/issuer/bin/arclive-issue.ts prepare SCRIPT.pdf --kind feature --issuer-id https://example.org
```

The issuer reads `.fdx` directly with the kit's own Final Draft reader (`kit/issuer/src/fdx.ts`), which also keeps a
production's state. The converter uses that same reader for a Final Draft file and writes its paragraphs out as
Fountain, so the two cannot read one file two ways.

## Use

One function, `convert(bytes, filename)` in `src/convert.ts`:

```ts
import { convert } from './src/convert.ts';
const { format, fountain, title, titlePage, refused, notes } = await convert(bytes, 'script.pdf');
```

| Field | What it is |
|---|---|
| `format` | `pdf`, `docx`, `fdx` or `fountain`: what the file is, read from its bytes first and its name only when the bytes do not say |
| `fountain` | the script as Fountain text, with no title page. Empty when refused. |
| `title` | the title, when the file's title page gives one |
| `titlePage` | the rest of the title page, when the file has one: `credit` ("Written by"), `author`, and every other line in `extras` |
| `refused` | why a file in one of the four formats could not be read, in a plain sentence |
| `notes` | what the reading did and noticed: the PDF reading's verdict and score, the Word file's shape, what Fountain could not carry |

A file in a format it does not read (`.doc`, `.rtf`, `.celtx`, `.highland`, anything else) makes `convert` throw, with a
sentence that says what to save it as instead.

It runs in Node and in a browser: nothing in `src` touches a file system. It uses no model and sends nothing anywhere.

## What it reads

| Input | How it is read |
|---|---|
| PDF with a text layer | From where each line starts on the page: the action, dialogue, parenthetical and cue margins are fitted to the script's own page, then each line is given a kind and the result is checked (`src/pdf/`). Any app that prints text works: Final Draft, Fade In, WriterDuet, Highland, screenplain, a browser's Print to PDF, Pages. Latin-alphabet scripts and Thai scripts. |
| PDF that is a scan | Refused: there is no text to read, and this does no OCR. |
| PDF in another alphabet | Refused, saying so. It reads the Latin alphabet and Thai. |
| PDF that does not read as a screenplay | A treatment, an outline, or a page whose layout could not be read is brought in as its own paragraphs, with lines the page broke joined back, and a note says so. The screenplay reading is not used when its verdict is poor. A PDF under 12 paragraphs is too short to judge its layout, so it is brought in this way too, and the note says so and asks the writer to check the result. |
| Word (.docx), styled | Paragraphs in screenplay styles (Scene Heading, Slugline, Character, Dialogue, Parenthetical, Transition, Shot, Action; the names vary by app): the style gives the kind. |
| Word (.docx), indented | No screenplay styles, but laid out by hand with indents, tabs or spaces: the margins give the kind, fitted as a PDF's are. |
| Word (.docx), printed | A PDF opened in Google Docs and downloaded as Word: one paragraph a printed line, with the page numbers as words. Rebuilt as lines on a page and read by the PDF reader. |
| Word (.docx), plain | Paragraphs only, read as Fountain text. When the file makes its blank lines with empty paragraphs (Fountain typed into Word), each paragraph is one line. |
| Google Docs | Arrives as a `.docx` (File, Download, Microsoft Word), and is read as one of the four Word shapes above. |
| Final Draft (.fdx) | Read by the kit's own reader (`kit/issuer/src/fdx.ts`): each `<Paragraph>`'s `Type` in `<Content>`, its text runs and their bold, italic and underline, dual dialogue, script notes and the title page, with no XML library. No Final Draft version is checked or required. |
| Fountain, .txt, .md | Handed back as it is. |

An app's automatic (CONT'D) on a cue is taken off, as Final Draft keeps it: as a setting, not as words.

## Nothing is added to the words

A parenthetical is a line wholly in parentheses, as in Fountain. A line that opens with a note in parentheses and goes
on past it, "(laughing) That is so weird", is a line of the speech, and so is a Parenthetical paragraph with no
parentheses in a Word or Final Draft file. No parenthesis is ever added to make one (`test/parenthetical.test.ts`).

## What Fountain carries, and what it cannot

| | PDF | Word | Final Draft |
|---|---|---|---|
| Scene numbers | kept, as `#12#` | not in the file | kept, as `#12#` |
| Omitted scenes | kept, as the page prints them (`13 OMITTED 13`) | not in the file | kept, the same way |
| Dual dialogue | run together (below) | not in the file | kept: the second cue carries Fountain's `^` |
| Italic, bold, underline | not read | kept, as `*italic*`, `**bold**`, `_underline_` | kept, the same way |
| Script notes | not shown by a PDF | not read | kept, as `[[...]]` on a line of their own |
| Page labels (12, 12A) | in the layout (below) | left out | left out |
| Scene lengths | in the layout, measured from the page | not in the file | left out |
| Revision marks and sets, locked pages | marks and revision lines in the layout; no lock | not in the file | left out, and a note says so |
| Centered text | not read | kept, as `> THE END <` | kept, as `> THE END <` |
| Shot paragraphs | not read | action | action, in the capitals the Shot kind sets |

For the state of a Final Draft file's pages, use the issuer's own FDX reader.

## A PDF's layout, beside the Fountain

Fountain has no place for page labels, revision marks or a scene's length on the page, so for a PDF read as a
screenplay `convert` also returns `layout` (its type is `PdfLayout` in `kit/issuer/src/layout.ts`):

- every page in order, with the label it prints at its top (`12`, `12A`) and its revision line (`Blue Rev. (10/02/26)`);
- every paragraph, with the label of the page it starts on and, when a revision mark (an asterisk in the right margin)
  stands beside one of its lines, that page's revision line;
- on each scene heading, the label of the page the scene ends on, and its length in eighths measured from the page.

The issuer puts the layout back on the paragraphs (`applyLayout`), so an Atlas made from a PDF takes its page labels,
revision sets, revision marks and lengths (`by: "layout"`) from the PDF itself. A short PDF brought in as paragraphs has
no layout. Page labels are read only from a line in the top ninth of a page that holds nothing but a label and a
revision line, so a heading's scene number is never taken for one.

**How a length is measured.** A page's text area is eight eighths. It runs from where the pages' first lines stand to
one line below where full pages' last lines stand (the median of each). A scene runs from its heading to the next
heading; on a page it leaves it runs to the foot of the text area, and on a page it carries on from it runs from the
top. The total is rounded up to whole eighths, since a production counts part of an eighth as an eighth. Checked on a
feature PDF that Final Draft printed, beside the Final Draft file of the same script, the measured lengths matched the
file's own more often than the estimate from the lines did.

## What a PDF cannot show

- **Two speeches side by side** (dual dialogue) run together: the two columns are read as one line each.
- **Locks, and the order of revision sets.** A PDF prints revision lines and marks but does not say a page is locked,
  so no lock comes from a PDF. Nor does it list its sets: they are the revision lines its pages print, ordered by their
  dates (or as first printed, when a line has no date), each numbered as its identifier, the last one in force.
- **A line the writer ended near the column edge** looks the same as a line the page wrapped, so a speech written as
  several short lines can read as fewer, longer paragraphs.

## Dependencies

| Package | License | What it does |
|---|---|---|
| `unpdf` | MIT | Reads a PDF's text and positions. It bundles Mozilla's pdf.js, Apache-2.0. |
| `jszip` | MIT or GPL-3.0-or-later, used here under MIT | Opens a Word file, which is a zip. Its dependencies are MIT, ISC (`inherits`), and MIT and Zlib (`pako`). |

The tests and the type check also use `typescript` and `@types/node`, which are not part of the converter.

## Tests

`npm test` runs every case on invented scripts: PDFs written out in PDF syntax inside the tests (`test/pdf-builder.ts`),
Word and Final Draft files built in the tests, and two PDF fixtures, Night Shift (printed from the kit's own Fountain
file) and a locked page written by `test/fixtures/make-production.py`. `npm run check` type-checks.

The code is under the Apache License 2.0. See `LICENSE` and `NOTICE` at the top of this repository.
