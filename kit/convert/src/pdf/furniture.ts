// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE PRODUCTION APPARATUS, TAKEN OFF BEFORE ANYTHING IS READ.
//
// A shooting script is full of things that are not the screenplay: CONTINUED: banners, the (MORE) catchword at a page
// foot, revision slugs like "4/12/01 Revision (Blue)", scene numbers printed in both margins, running headers and page
// numbers.
//
// FREQUENCY ALONE IS NOT A SAFE SIGNAL, and this is the part worth keeping in mind before touching anything here. In
// one feature, a lead's cue lands in the top band of twenty different pages, so "strip whatever repeats at the top"
// deletes real dialogue. Everything below is therefore either anchored to a named artifact by regex, or must repeat in
// the margin band while NEVER ONCE appearing in the body, which is true of a running header and false of any cue.

import type { PhysLine } from './model.ts';

/** Banners that are never screenplay content. Allows the scene-numbered forms a shooting script uses:
 *  "2 CONTINUED: 2", "2 CONTINUED: (2) 2", and the spaces a scan scatters inside them. */
const CONTINUED =
  /^(\d{1,4}[A-Z]{0,2}\s+)?\(?\s*CONTINUED\s*\)?\s*:?\s*(\(\s*\d+\s*\))?(\s+\d{1,4}[A-Z]{0,2})?\s*[.:]?\s*$/i;
/** "(MORE)" sometimes shares its line with the page-foot catchword. */
const MORE = /^\(\s*MORE\s*\)(\s*\(?\s*CONTINUED\s*\)?\s*:?)?$/i;
const REVISION = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\s+.*\b(revision|rev\.?|draft|pages?)\b/i;
const REVISION_COLOR =
  /^\(?(blue|pink|yellow|green|goldenrod|salmon|cherry|buff|tan|white)\s+(revision|pages?|draft)\)?$/i;
/** FINAL DRAFT'S OWN REVISION HEADER, "Blue Rev. (10/07/26)", "Double Pink Rev. (1/4/27)", "2nd Blue Rev. (...)": the
 *  form Final Draft prints at the top of a revised page, which would otherwise be read as a line of action */
const REVISION_HEADER = /^((double|2nd|third|3rd)\s+)?[a-z]+\s+rev\.?\s*\(\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\s*\)$/i;
const PAGE_NUMBER = /^[A-Za-z]?\d{1,4}[A-Za-z]?\s*\.?$/;
/** A locked script's page label: "12.", "12A.", "A12.", always with its full stop. */
const PAGE_LABEL = /^[A-Za-z]?\d{1,4}[A-Za-z]{0,2}\.$/;
/** No letter of ANY alphabet. "No letter from A to Z" would be every line of a Thai screenplay, and Thai lines that
 *  happened to stand at the top or the foot of a page would be dropped as page numbers. */
const NO_LETTERS = /^[^\p{L}]+$/u;

/** A scene number printed in a margin: "42", "A12", and the reel-prefixed form an older shooting script uses
 *  ("A-12", "B-23"). Without the hyphen form those numbers survive into the text, pin the slug lines to the number
 *  column, and drag the fitted action margin far left of the body. */
const SCENE_NUMBER = /^[A-Z]{0,2}-?\d{1,4}[A-Z0-9]{0,2}\.?$/;

/** A revision mark lives in the right margin of a shooting script and means "this line changed". Extraction glues it
 *  onto the end of whatever line it sits beside, which splits a character in two: MARA and "MARA *" count as separate
 *  people. Seen on dozens of cues in a single shooting script. */
const REVISION_MARK = /[\s'"]*\*+[\s'"]*$/;

const SLUG_START = /^(INT|EXT|I\/E|E\/I)/i;
/** "Scene 12", "Scene 11.A", "SC. 4", and the Thai "ฉากที่ 12" and "ฉาก 12" (scene number 12), at the head of a line. */
const SCENE_LABEL = /^(?:scene|sc\.?|ฉากที่|ฉาก)\s*\d{1,4}(?:[.\-]?[A-Za-z0-9]{1,2})?(?=[\s.:\-\u2014]|$)[.:]?/i;

/** Collapse a line to a page-invariant shape. Digits become '#', and a letter suffix directly after a number goes
 *  too: a shooting script paginates A-pages as "2.", "2A.", "2B.", which would otherwise split one running header into
 *  half a dozen rarer variants and drop each below the repeat threshold. */
export function normalizeKey(text: string): string {
  return text
    .trim()
    .replace(/\d+/g, '#')
    .replace(/#[A-Za-z]{1,2}\b/g, '#')
    .slice(0, 60);
}

/** The marker a (MORE) leaves behind, so the page-break stitcher knows a speech was cut here. It leads with NUL
 *  because it has to be a string no page can ever contain. */
export const MORE_MARK = '\u0000MORE';

export interface FurnitureResult {
  lines: PhysLine[];
  notes: string[];
}

/** Remove headers, footers and production banners. */
export function stripFurniture(lines: PhysLine[], band = 0.09): FurnitureResult {
  const notes: string[] = [];
  if (!lines.length) return { lines, notes };

  const pageIds = new Set(lines.map((l) => l.page));
  const nPages = Math.max(1, pageIds.size);

  // Page furniture only exists where there are pages. A source carrying one synthetic page would have the band cover
  // the first and last 9% of the WHOLE document, and any cue confined to the opening and closing scenes would look
  // exactly like a running header: a feature whose diner scenes bookend it would lose the people in that diner.
  const paged = nPages >= 5;
  /** which page of the document each page id is, counting from 1 */
  const ordinal = new Map([...pageIds].sort((a, b) => a - b).map((id, i) => [id, i + 1]));

  // Per-page vertical extent, so the band works for an unusual page size as well as letter.
  const extent = new Map<number, [number, number]>();
  for (const line of lines) {
    const got = extent.get(line.page);
    if (!got) extent.set(line.page, [line.y, line.y]);
    else extent.set(line.page, [Math.min(got[0], line.y), Math.max(got[1], line.y)]);
  }

  const inMargin = (line: PhysLine): boolean => {
    const [top, bottom] = extent.get(line.page) ?? [0, 1];
    const span = Math.max(1.0, bottom - top);
    const rel = (line.y - top) / span;
    return rel <= band || rel >= 1.0 - band;
  };

  const marginCounts = new Map<string, number>();
  const bodyCounts = new Map<string, number>();
  for (const line of lines) {
    const key = normalizeKey(line.text);
    const target = inMargin(line) ? marginCounts : bodyCounts;
    target.set(key, (target.get(key) ?? 0) + 1);
  }

  // A running header repeats in the margin band on a good share of pages and never appears anywhere else. The share
  // can be well under half once a script mixes revision colors, so the "never in the body" half of the test carries
  // the weight, and that half is what makes it safe: a lead's cue also lands in the band on some pages, but it occurs
  // constantly in the body, so it is protected.
  const repeated = new Set<string>();
  if (paged) {
    for (const [key, count] of marginCounts) {
      if (count >= Math.max(3, nPages * 0.25) && !(bodyCounts.get(key) ?? 0)) repeated.add(key);
    }
  }

  // A SHORT DOCUMENT'S PAGE LABELS. A few pages out of a locked script carry labels like "12." and "12A.", which do not
  // count from 1, so the test below cannot see them. A label with its full stop, standing alone in the top band, on
  // every page of the document and nowhere else, is the page's label and not a line of the screenplay.
  const labelAt = new Set<PhysLine>();
  if (!paged && nPages >= 2) {
    const tops = lines.filter((l) => inMargin(l) && PAGE_LABEL.test(l.text.trim()) && l.y - (extent.get(l.page)?.[0] ?? 0) <= 1);
    if (new Set(tops.map((l) => l.page)).size === nPages && tops.length === nPages) for (const l of tops) labelAt.add(l);
  }

  const kept: PhysLine[] = [];
  const dropped = new Map<string, number>();
  const drop = (reason: string) => dropped.set(reason, (dropped.get(reason) ?? 0) + 1);

  // a revision mark printed as its own run, at a height no words share, is put on the line beside it after the loop
  const loneMarks: PhysLine[] = [];
  for (const line of lines) {
    let text = line.text.trim();
    if (!text) continue;
    if (labelAt.has(line)) {
      drop('page label');
      continue;
    }
    if (/^\*+$/.test(text)) {
      loneMarks.push(line);
      drop('revision mark');
      continue;
    }
    // A HEADER OF FURNITURE ONLY: "Blue Rev. (10/02/26)" and "12A." printed at one height, which the extractor gives as
    // one line with a wide gap between them
    if (inMargin(line) && /\S\s{3,}\S/.test(text) && text.split(/\s{3,}/).every((part) => isFurniturePart(part.trim()))) {
      drop('revision slug');
      continue;
    }

    if (CONTINUED.test(text)) {
      drop('CONTINUED');
      continue;
    }
    if (MORE.test(text)) {
      // Marked rather than dropped: the stitcher needs to know a speech was cut here.
      kept.push({ ...line, text: MORE_MARK });
      continue;
    }
    if (REVISION.test(text) || REVISION_COLOR.test(text) || REVISION_HEADER.test(text)) {
      drop('revision slug');
      continue;
    }
    const withoutMark = text.replace(REVISION_MARK, '');
    let revised = false;
    if (withoutMark !== text && withoutMark.trim()) {
      drop('revision mark');
      text = withoutMark;
      revised = true;
    }

    // A SHORT DOCUMENT HAS PAGE NUMBERS TOO: a four-page treatment would keep "2", "3" and "4" as lines of their own.
    // Under five pages the band rules above are off, for the reason given there, so the test here is the narrow one:
    // a bare number in the margin that IS the number of the page it stands on.
    if (!paged && nPages >= 2 && inMargin(line) && /^\d{1,2}\.?$/.test(text) && Number.parseInt(text, 10) === ordinal.get(line.page)) {
      drop('page number');
      continue;
    }
    if (paged && inMargin(line)) {
      if (PAGE_NUMBER.test(text) || NO_LETTERS.test(text)) {
        drop('page number');
        continue;
      }
      if (repeated.has(normalizeKey(text))) {
        drop('running header');
        continue;
      }
    }
    kept.push(text === line.text && !revised ? line : { ...line, text, ...(revised ? { revised: true as const } : {}) });
  }
  for (const m of loneMarks) {
    const beside = kept.filter((l) => l.page === m.page && Math.abs(l.y - m.y) <= 3).sort((a, b) => Math.abs(a.y - m.y) - Math.abs(b.y - m.y))[0];
    if (beside) kept[kept.indexOf(beside)] = { ...beside, revised: true };
  }

  for (const [reason, count] of [...dropped].sort((a, b) => b[1] - a[1])) {
    notes.push(`stripped ${count} x ${reason}`);
  }
  return { lines: kept, notes };
}

const isRevisionLine = (text: string): boolean => REVISION.test(text) || REVISION_COLOR.test(text) || REVISION_HEADER.test(text);
const isFurniturePart = (part: string): boolean => isRevisionLine(part) || PAGE_LABEL.test(part) || PAGE_NUMBER.test(part);

/** What one page prints about itself, in its top and bottom margins: its label as printed ("12", "12A"), and its
 *  revision line ("Blue Rev. (10/02/26)"). */
export interface PageMarks {
  label?: string;
  revision?: string;
}

/** READ EACH PAGE'S LABEL AND REVISION LINE before the furniture is taken off. Only the top and bottom ninth of a page
 *  is looked at, and only a part of a line that is wholly a label or wholly a revision line counts, so no line of the
 *  screenplay can be taken for one. A page that prints no label gets none, except a first page whose next page prints
 *  a plain number: the first page of a script is often printed without its "1." */
export function readPageMarks(lines: readonly PhysLine[], band = 0.09): Map<number, PageMarks> {
  const out = new Map<number, PageMarks>();
  const extent = new Map<number, [number, number]>();
  for (const l of lines) {
    const got = extent.get(l.page);
    extent.set(l.page, got ? [Math.min(got[0], l.y), Math.max(got[1], l.y)] : [l.y, l.y]);
  }
  for (const page of extent.keys()) out.set(page, {});
  for (const l of lines) {
    const [top, bottom] = extent.get(l.page) as [number, number];
    const rel = (l.y - top) / Math.max(1, bottom - top);
    const atTop = rel <= band;
    if (!atTop && rel < 1 - band) continue;
    const marks = out.get(l.page) as PageMarks;
    const parts = l.text.trim().split(/\s{3,}/).map((p) => p.trim());
    // only a line that holds nothing but a label and a revision line counts: a heading's scene number in the top band
    // ("20   INT. HOUSE - DAY   20") is not the page's label
    if (!parts.every(isFurniturePart)) continue;
    for (const part of parts) {
      if (!marks.revision && isRevisionLine(part)) marks.revision = part.replace(/\s+/g, ' ');
      // a label is read at the top of the page, where a production prints it
      else if (atTop && !marks.label && !isRevisionLine(part)) marks.label = part.replace(/\.$/, '');
    }
  }
  const pages = [...out.keys()].sort((a, b) => a - b);
  const first = out.get(pages[0]);
  const second = pages.length > 1 ? out.get(pages[1])?.label : undefined;
  if (first && !first.label && second && /^\d+$/.test(second) && Number(second) > 1) first.label = String(Number(second) - 1);
  return out;
}

/** Remove a scene-number column sitting LEFT of the body text.
 *
 *  A shooting script numbers every scene in its own column, and not only on scene headings:
 *
 *      43.2  |1 INT. HIGH SCHOOL CLASSROOM - DAY 1
 *      43.2  |2 We are in a contemporary HIGH SCHOOL CLASSROOM where...
 *
 *  This has to run BEFORE margin calibration. Left in place it drags the fitted action margin left of where the body
 *  sits (67 instead of 80 on one shooting script), which then mis-buckets everything downstream. The number is only
 *  stripped from lines that start in the outlier column, so ordinary action beginning with a digit at the normal
 *  margin is untouched. */
export function stripSceneNumberColumn(lines: PhysLine[]): { lines: PhysLine[]; changed: number } {
  const body = lines.filter((l) => l.text.trim());
  if (body.length < 40) return { lines, changed: 0 };

  const hist = new Map<number, number>();
  for (const l of body) {
    const bin = Math.round(l.x0 / 4) * 4;
    hist.set(bin, (hist.get(bin) ?? 0) + 1);
  }
  if (!hist.size) return { lines, changed: 0 };

  // The body margin is the LEFTMOST heavily-used column, not the heaviest one. In most scripts the heaviest column is
  // dialogue, and re-seating stripped lines there moves scene headings two inches right and destroys the fit.
  const major = [...hist.keys()]
    .filter((x) => (hist.get(x) ?? 0) / body.length >= 0.15)
    .sort((a, b) => a - b);
  if (!major.length) return { lines, changed: 0 };
  const bodyMargin = major[0];

  const left = [...hist.keys()].filter(
    (x) => x < bodyMargin - 20 && (hist.get(x) ?? 0) / body.length < 0.25,
  );
  if (!left.length) return { lines, changed: 0 };
  const column = left.reduce((best, x) => ((hist.get(x) ?? 0) > (hist.get(best) ?? 0) ? x : best));

  let changed = 0;
  const out = lines.map((line) => {
    if (!line.text.trim()) return line;
    if (Math.abs(Math.round(line.x0 / 4) * 4 - column) > 8) return line;
    const tokens = line.text.trim().split(/\s+/);
    if (tokens.length < 2 || !SCENE_NUMBER.test(tokens[0])) return line;
    let rest = tokens.slice(1);
    if (rest.length > 1 && rest[rest.length - 1] === tokens[0]) rest = rest.slice(0, -1);
    changed += 1;
    // Re-seat the line at the body margin so calibration sees it where it belongs.
    return { ...line, text: rest.join(' '), x0: bodyMargin, sceneNumbered: true, sceneNumber: tokens[0] };
  });
  return { lines: out, changed };
}

/** Remove the scene numbers printed left AND right of a scene heading.
 *
 *  A shooting-script heading reads "42  INT. COURTHOUSE - DAY  42". Both numbers must go, or the heading is not
 *  recognized and the leading digits push the line's left edge off the action margin.
 *
 *  The two numbers are ONE fact: a shooting script prints the same number on both sides of a heading. So the trailing
 *  strip fires only where the leading one did, and only where the trailing token repeats it. A trailing strip gated on
 *  nothing (any line of three or more tokens whose last token was number-shaped lost it) deletes real words, every one
 *  of them a number, and nothing reports it, because a deleted word changes no element count and no score. The
 *  repeat test also settles "42 INT. ROOM 237", which ends in a number that is part of the location. */
export function stripSceneNumbers(lines: PhysLine[], opts: { labelsAlone?: boolean } = {}): PhysLine[] {
  return lines.map((line) => {
    const text = line.text.trim();
    if (!text) return line;
    // "Scene 12 EXT. ..." AND "ฉากที่ 12 ...": THE WRITER'S OWN LABEL, KEPT. Unlike a production's number in the margin,
    // the word is part of the line the writer typed, and a Thai script can have it standing alone ("Scene 11.B") and
    // straight in front of Thai ("Scene 4 ห้องครัว / DAY"), so taking it off would leave a heading with nothing in it.
    // The line is marked as a heading and left as written. In a script in the Latin alphabet the label counts only
    // where INT. or EXT. follows it, so a line of action that opens "Scene 5 of the play" stays action.
    const label = SCENE_LABEL.exec(text);
    if (label) {
      const after = text.slice(label[0].length).trim();
      return SLUG_START.test(after) || opts.labelsAlone ? { ...line, sceneLabel: true } : line;
    }
    let tokens = text.split(/\s+/);
    if (tokens.length < 2) return line;

    // Shift x0 right to where the words after the number start, so margin snapping still works. A number printed in
    // its own column stands well left of the heading, with the gap between them kept as spaces on a monospaced page.
    const pitch = (line.x1 - line.x0) / Math.max(1, line.text.length);
    const startOf = (token: string) => line.x0 + Math.max(token.length + 1, line.text.indexOf(token, tokens[0].length)) * pitch;
    // "13 OMITTED 13": a scene the production took out, numbered like the rest
    if (SCENE_NUMBER.test(tokens[0]) && /^OMITTED$/i.test(tokens[1]) && (tokens.length === 2 || (tokens.length === 3 && tokens[2].toUpperCase() === tokens[0].toUpperCase()))) {
      return { ...line, text: tokens[1], x0: startOf(tokens[1]), sceneNumbered: true, sceneNumber: tokens[0] };
    }
    if (!(SCENE_NUMBER.test(tokens[0]) && SLUG_START.test(tokens[1]))) return line;
    const number = tokens[0];
    const x0 = startOf(tokens[1]);
    tokens = tokens.slice(1);
    if (tokens.length > 2 && tokens[tokens.length - 1].toUpperCase() === number.toUpperCase()) {
      tokens = tokens.slice(0, -1);
    }
    return { ...line, text: tokens.join(' '), x0, sceneNumbered: true, sceneNumber: number };
  });
}
