// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A PDF -> FOUNTAIN. A PDF is a picture of a screenplay rather than a screenplay: the structure is in the MARGINS, not
// in the words, so reading one takes a pipeline rather than a parser. The pipeline keeps x and y all the way through
// classification and FITS a scaled margin template rather than flattening the page to text. The stages live under
// pdf/, in order:
//
//   pdf/extract.ts    bytes -> physical lines with left edges
//   pdf/furniture.ts  headers, banners, scene numbers off
//   pdf/margins.ts    fit action / dialogue / paren / cue
//   pdf/classify.ts   lines -> kinded elements
//   pdf/emit.ts       elements -> Fountain, escaped
//   pdf/quality.ts    is this reading good enough to use
//
// WHAT IS NOT DONE, and is a refusal rather than a silence: OCR. A PDF whose text layer is missing or is noise is
// refused with a plain sentence.
//
// THE TRAP THIS FILE IS BUILT AROUND. A file that is not a PDF but is handed to a PDF reader can be laid out on a page
// and clipped at the right edge, every long line losing its last letters, with a good verdict and no warnings, because
// the element counts all stay plausible and only the WORDS are shaved. So this reader dispatches on what the BYTES say, not on a name, and a file that does not claim to
// be a PDF is refused before a single line is read.

import { extractPdf } from './pdf/extract.ts';
import { normalizeKey, readPageMarks, stripFurniture, stripSceneNumberColumn, stripSceneNumbers } from './pdf/furniture.ts';
import type { PageMarks } from './pdf/furniture.ts';
import type { PdfLayout } from '../../issuer/src/layout.ts';
import { dominantAlphabet, READABLE_ALPHABETS } from './language.ts';
import { fitMargins } from './pdf/margins.ts';
import { classify, foldCueSpellings, linePitch, SCENE_HEADING } from './pdf/classify.ts';
import { renderFountain } from './pdf/emit.ts';
import { scoreConversion } from './pdf/quality.ts';
import type { QualityReport } from './pdf/quality.ts';
import { describeMargins, median } from './pdf/model.ts';
import type { Element, PhysLine } from './pdf/model.ts';

/** Below this the text layer is OCR noise rather than words. */
const JUNK_OCR_RATIO = 0.45;
const MIN_TOKENS_PER_PAGE = 30;

/** What a title page says, when the file has one. Free-form by nature: shown to a person, never trusted. */
export interface PdfTitlePage {
  title: string | null;
  author: string | null;
  extras: string[];
}

export interface PdfConversion {
  /** Fountain screenplay text. No title page: see pdf/emit.ts. */
  body: string;
  titlePage: PdfTitlePage;
  report: QualityReport;
  pageCount: number;
  /** THE DOCUMENT'S OWN PARAGRAPHS, in order, as read off the page, for when the screenplay reading does not pass
   *  (convert.ts) */
  paragraphs: string[];
  /** WHAT FOUNTAIN HAS NO PLACE FOR, returned beside it: each paragraph's page label and revision mark, and each scene's
   *  length measured from the page (kit/issuer/src/layout.ts reads it) */
  layout: PdfLayout;
}

/** A PDF says what it is in its first five bytes, and a file that does not say it is not one. Some exports carry a
 *  few bytes of junk in front, which every reader tolerates, so the header is looked for in the opening stretch rather
 *  than only at offset zero. */
export function looksLikePdf(bytes: Uint8Array): boolean {
  let head = '';
  for (let i = 0; i < Math.min(bytes.length, 1024); i++) head += String.fromCharCode(bytes[i]);
  return head.includes('%PDF-');
}

const BY_LINE = /^(written\s+by|screenplay\s+by|story\s+by|by)\b[\s:.]*(.*)$/i;
/** THE THAI BY-LINE: "เขียนโดย" (written by), "เขียนบทโดย" and "บทภาพยนตร์โดย" (screenplay by), "บทโดย", and "โดย" (by)
 *  standing alone. No \b: a word boundary is defined by Latin letters and never falls after a Thai one. */
const BY_LINE_THAI = /^(?:(?:เขียนบทโดย|เขียนโดย|บทภาพยนตร์โดย|บทโดย)[\s:.]*|โดย(?:[\s:.]+|$))(.*)$/;
/** The by-line of a cover, in either language: the name it carries, or '' when the name is on the next line. Null when
 *  the line is not a by-line. */
function byLine(text: string): string | null {
  const en = BY_LINE.exec(text);
  if (en) return (en[2] ?? '').trim();
  const th = BY_LINE_THAI.exec(text);
  return th ? (th[1] ?? '').trim() : null;
}
const CONTACT = /@|\d{3}[.\-\s]?\d{3}[.\-\s]?\d{4}/;

/** READ THE COVER, WHERE THERE IS ONE, and take those lines out of the screenplay.
 *
 *  A cover page is not the script, and left in the body its lines become the screenplay's first action blocks: the
 *  title, then the by-line, then a phone number, before FADE IN.
 *
 *  The test is narrow, because the cost of a false positive is deleting real pages. Page one qualifies only when it is
 *  SHORT, carries no scene heading and no FADE IN, and names either an author or a contact. A first page that is
 *  already the screenplay fails all three and stays exactly where it is. */
function readTitlePage(lines: PhysLine[]): { titlePage: PdfTitlePage; body: PhysLine[] } {
  const empty: PdfTitlePage = { title: null, author: null, extras: [] };
  const first = lines.filter((l) => l.page === 0);
  const rest = lines.filter((l) => l.page !== 0);
  if (!first.length || !rest.length) return { titlePage: empty, body: lines };
  if (first.length > 12) return { titlePage: empty, body: lines };

  // A RUNNING HEADER IS NOT THE TITLE. A script can print its title, "| Draft 2" and the page number at the top of every
  // page, the cover included. A cover line that stands, digits apart, at the top of three or more other pages is the
  // header.
  const topOf = new Map<number, PhysLine>();
  for (const l of rest) {
    if (!l.text.trim()) continue;
    const top = topOf.get(l.page);
    if (!top || l.y < top.y) topOf.set(l.page, l);
  }
  const headers = new Map<string, number>();
  for (const l of topOf.values()) headers.set(normalizeKey(l.text), (headers.get(normalizeKey(l.text)) ?? 0) + 1);
  const texts = first
    .map((l) => l.text.trim())
    .filter(Boolean)
    .filter((t) => (headers.get(normalizeKey(t)) ?? 0) < 3);
  if (texts.some((t) => SCENE_HEADING.test(t))) return { titlePage: empty, body: lines };
  if (texts.some((t) => /^FADE\s+IN\b/i.test(t))) return { titlePage: empty, body: lines };

  const byIndex = texts.findIndex((t) => byLine(t) !== null);
  const hasContact = texts.some((t) => CONTACT.test(t));
  if (byIndex < 0 && !hasContact) return { titlePage: empty, body: lines };

  // the title stands above the by-line; a cover whose first line IS the by-line (its title in a picture) names no
  // title, rather than calling "By A. Writer" one
  const title = (byIndex < 0 ? texts[0] : texts.slice(0, byIndex)[0]) ?? null;
  let author: string | null = null;
  if (byIndex >= 0) {
    const named = byLine(texts[byIndex]);
    // "BY" alone on its own line: the name is the next line.
    author = named || texts[byIndex + 1]?.trim() || null;
  }
  const spoken = new Set([title, author, byIndex >= 0 ? texts[byIndex] : null].filter(Boolean));
  const extras = texts.filter((t) => !spoken.has(t));

  return { titlePage: { title, author, extras }, body: rest };
}

/** THE WHOLE CONVERSION: bytes in, Fountain plus a verdict out.
 *
 *  Throws with a plain sentence wherever the file cannot honestly become pages. A refusal a person can read beats a
 *  screenplay that is silently wrong. */
export async function convertPdf(bytes: Uint8Array, maxPages?: number): Promise<PdfConversion> {
  if (!looksLikePdf(bytes)) {
    throw new Error('that file is not a PDF, whatever it is named');
  }

  // A PRIVATE, PLAIN Uint8Array. pdf.js refuses a Node Buffer by name, and a Buffer under about 8KB is a view into a
  // shared pooled ArrayBuffer, so anything that reads the underlying buffer rather than the view reads somebody else's
  // bytes. And pdf.js may transfer and detach what it is given, which would leave the caller holding an empty file.
  // The copy costs a millisecond on a feature screenplay.
  const extracted = await extractPdf(new Uint8Array(bytes), maxPages);
  if (!extracted.lines.length) {
    throw new Error('the PDF had no text in it, so it is a picture of a screenplay and not one');
  }
  if (extracted.quality.tokens < MIN_TOKENS_PER_PAGE) {
    throw new Error(
      'the PDF has no text layer, which means it is a scan. Reading a scan needs OCR and this ' +
        'converter does not do that',
    );
  }
  // AN ALPHABET THE CONVERTER DOES NOT READ YET is refused in its own words, rather than told it is "a scan whose OCR
  // went wrong", which is not true of it.
  const top = extracted.quality.alphabet;
  if (top && top.share >= 0.5 && !READABLE_ALPHABETS.has(top.alphabet)) {
    throw new Error('it is written in an alphabet this converter does not read yet. It reads scripts in the Latin alphabet and Thai so far');
  }
  if (extracted.quality.wordiness < JUNK_OCR_RATIO) {
    throw new Error(
      'the text in that PDF does not read as words, so it is a scan whose OCR went wrong rather ' +
        'than a screenplay this can read',
    );
  }

  const out = convertLines({ lines: extracted.lines, pageWidth: extracted.pageWidth, pageCount: extracted.pageCount, notes: extracted.notes });
  // REPORTED, NEVER REFUSED. A word the page split and nothing could rejoin is still a readable screenplay with a
  // visible typo in it; the count is reported, and the pages come in.
  const unplaced = extracted.split.unresolved;
  if (unplaced) {
    out.report.warnings.push(
      `${unplaced} word${unplaced === 1 ? '' : 's'} look split by a space that is not on the page, and nothing else in the screenplay says where ${unplaced === 1 ? 'it joins' : 'they join'}`,
    );
  }
  return out;
}

/** FROM LINES ON A PAGE TO FOUNTAIN: everything after the extraction. A Word file that is a printed page in disguise
 *  (a PDF opened in Google Docs and saved as Word: docx.ts) rebuilds these same lines from its paragraphs and takes
 *  this same road, so the two can never disagree about what a cue is. Page 0 is the cover, when there is one. */
export function convertLines(input: { lines: PhysLine[]; pageWidth: number; pageCount: number; notes?: string[] }): PdfConversion {
  const { titlePage, body } = readTitlePage(input.lines);

  // each page's label and revision line, read before the furniture that carries them is taken off
  const marks = readPageMarks(body);
  const stripped = stripFurniture(body);
  const notes = [...(input.notes ?? []), ...stripped.notes];

  const column = stripSceneNumberColumn(stripped.lines);
  if (column.changed) notes.push(`stripped a scene-number column from ${column.changed} lines`);

  // Fit once to learn where the action margin is, take the scene numbers off the headings, then refit: removing them
  // shifts left edges, and the second fit is the one that is used.
  fitMargins(column.lines);
  // in a script mostly in an alphabet that is not the Latin one, the writer's "Scene 12" label marks a heading whatever
  // follows it (pdf/furniture.ts)
  const alphabet = dominantAlphabet(column.lines.map((l) => l.text).join(' '));
  const lines = stripSceneNumbers(column.lines, { labelsAlone: Boolean(alphabet && alphabet.alphabet !== 'latin') });
  const model = fitMargins(lines);

  const elements: Element[] = classify(lines, model, input.pageWidth);
  const folded = foldCueSpellings(elements);
  if (folded.length) {
    notes.push(`read ${folded.length} cue spelling${folded.length === 1 ? '' : 's'} as the character named everywhere else: ${folded.join(', ')}`);
  }
  const text = renderFountain(elements);

  // Does this document use the INT./EXT. convention at all? Asked of the LINES rather than the elements, so a script
  // that slugs its scenes but whose margins collapsed is still judged on having lost them.
  const slugConvention = lines.some((l) => l.sceneLabel || SCENE_HEADING.test(l.text.trim()));

  const report = scoreConversion(elements, model, notes, text, slugConvention);
  report.notes.push(`margins: ${describeMargins(model)}`);

  return { body: text, titlePage, report, pageCount: input.pageCount, paragraphs: elements.map((el) => el.text), layout: layoutOf(elements, lines, marks) };
}

/** THE LAYOUT: what the pages print about themselves, put on the paragraphs, and each scene's length measured.
 *
 *  A SCENE'S LENGTH ON THE PAGE. A page's text area is eight eighths. It runs from where the pages' first lines stand to
 *  one line below where the full pages' last lines stand (the median of each), so it is measured from the script and
 *  not assumed. A scene runs from its heading to the next scene's heading, or to one line below its own last line
 *  when it is the last scene. On a page it leaves for the next, it runs to the foot of the text area; on a page it
 *  carries on from, it runs from the top. The sum, in eighths of the text area, is rounded up to whole eighths, and
 *  is never under one: a production counts part of an eighth as an eighth. With fewer than three pages to measure from, the text area is 54 lines, as on a standard page. */
function layoutOf(elements: readonly Element[], lines: readonly PhysLine[], marks: Map<number, PageMarks>): PdfLayout {
  const pitch = linePitch(lines);
  const pageIds = [...marks.keys()].sort((a, b) => a - b);
  const firstY = new Map<number, number>();
  const lastY = new Map<number, number>();
  for (const l of lines) {
    if (!l.text.trim()) continue;
    firstY.set(l.page, Math.min(firstY.get(l.page) ?? Infinity, l.y));
    lastY.set(l.page, Math.max(lastY.get(l.page) ?? -Infinity, l.y));
  }
  const tops = [...firstY.values()];
  const lasts = [...lastY.values()].sort((a, b) => a - b);
  // a full page: its last line stands within a line of the lowest quarter of last lines
  const full = lasts.filter((y) => y >= lasts[Math.floor(lasts.length * 0.75)] - pitch);
  const top = median(tops, 72);
  const bottom = lasts.length >= 3 ? median(full, top + 53 * pitch) + pitch : top + 54 * pitch;
  const bodyHeight = Math.max(pitch, bottom - top);
  const labelOf = (page: number): string | undefined => marks.get(page)?.label;

  /** the height on the pages between two points, in points of text area */
  const between = (a: { page: number; y: number }, b: { page: number; y: number }): number => {
    if (a.page === b.page) return Math.max(0, b.y - a.y);
    let total = Math.max(0, bottom - a.y);
    for (const p of pageIds) if (p > a.page && p < b.page) total += bodyHeight;
    return total + Math.max(0, b.y - top);
  };

  const heads = elements.map((el, i) => (el.kind === 'scene' ? i : -1)).filter((i) => i >= 0);
  const paragraphs: PdfLayout['paragraphs'] = elements.map((el) => {
    const revision = (el.marked ?? []).map((p) => marks.get(p)?.revision).find(Boolean);
    const page = el.from ? labelOf(el.from.page) : undefined;
    return { kind: el.kind, text: el.text, ...(page ? { page } : {}), ...(revision ? { revision } : {}) };
  });
  heads.forEach((h, n) => {
    const el = elements[h];
    const next = heads[n + 1];
    const end = next !== undefined ? elements[next - 1] : elements[elements.length - 1];
    if (!el.from || !end.to) return;
    const stop = next !== undefined && elements[next].from ? (elements[next].from as { page: number; y: number }) : { page: end.to.page, y: end.to.y + pitch };
    const to = labelOf(end.to.page);
    if (to) paragraphs[h].to = to;
    if (/^OMITTED$/i.test(el.text.trim())) return;
    // a part of an eighth counts as an eighth, as a production counts it (a hair over, under a twentieth, does not)
    paragraphs[h].eighths = Math.max(1, Math.ceil((between(el.from, stop) / bodyHeight) * 8 - 0.05));
  });
  return { pages: pageIds.map((p) => ({ ...(marks.get(p)?.label ? { label: marks.get(p)?.label } : {}), ...(marks.get(p)?.revision ? { revision: marks.get(p)?.revision } : {}) })), paragraphs, bodyHeight };
}
