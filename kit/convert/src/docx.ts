// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// READING A WORD FILE AS A SCREENPLAY.
//
// Reading a Word file as raw text keeps the words and throws away every style and indent. That reads a treatment
// correctly, and it reads a screenplay as nothing but action and scene headings: no cue, no line of dialogue, because
// a Fountain reader needs a cue directly above its speech and raw text puts a blank line between every paragraph.
//
// A Word file holding a screenplay comes in one of four shapes, and the file itself says which:
//
//   STYLED     its paragraphs carry screenplay styles ("Scene Heading", "Character", "Dialogue"...): the styles say
//              the kind. Microsoft's own screenplay template and most screenwriting apps' Word export.
//   INDENTED   no screenplay styles, but laid out by hand with indents, tabs or spaces, as a screenplay is on the
//              page: the margins say the kind, fitted the way the PDF reader fits them (pdf/margins.ts).
//   PRINTED    a printed page in Word's clothing: a PDF opened in Google Docs and downloaded as Word. One paragraph
//              per printed line, placed by measurements copied off the page, the page numbers and the app's (CONT'D)s
//              as ordinary words. Its lines are rebuilt as lines on a page and read by the PDF reader itself
//              (pdf.ts convertLines), so the two cannot disagree.
//   PLAIN      paragraphs and nothing else: a treatment, an outline, a script typed Fountain-style. Read as Fountain
//              text, then the lines a copy out of a PDF broke are joined back (rewrap.ts).
//
// (CONT'D) ON A CUE WHERE THE SAME PERSON SPEAKS AGAIN is a screenwriting app's automatic continued, written into the
// words when the app printed the page. Final Draft keeps the same thing as a setting and never in a cue's words, and
// this reader follows Final Draft: it is taken off the cue.

import { convertLines } from './pdf.ts';
import { parseFountain } from './fountain-read.ts';
import { physLine } from './pdf/model.ts';
import type { PhysLine } from './pdf/model.ts';
import { fitMargins } from './pdf/margins.ts';
import { nearest } from './pdf/model.ts';
import type { MarginModel } from './pdf/model.ts';
import { SCENE_HEADING } from './pdf/classify.ts';
import type { QualityReport } from './pdf/quality.ts';
import { rejoinWrappedLines } from './rewrap.ts';
import { leftEdge, openDocx, readBody } from './docx-xml.ts';
import type { DocxBody, DocxPackage, DocxParagraph } from './docx-xml.ts';
import type { ScriptBlock, ScriptBlockKind, ScriptRun } from './blocks.ts';

export type DocxShape = 'styled' | 'indented' | 'printed' | 'plain';

export interface DocxTitlePage {
  title: string | null;
  author: string | null;
  credit: string | null;
  extras: string[];
}

export interface DocxReading {
  shape: DocxShape;
  blocks: ScriptBlock[];
  titlePage: DocxTitlePage;
  /** how many cues carried an automatic (CONT'D), taken off the words */
  continueds: number;
  /** a printed page's own numbering: how many page numbers it carried in its words, and were taken out */
  pageNumbers: number;
  /** the PDF reader's verdict on a printed page */
  report: QualityReport | null;
  notes: string[];
}

// ---- what a line is -------------------------------------------------------------------------------------------------

/** A SCREENPLAY STYLE'S KIND, by its name. Names vary by app ("Scene Heading", "Slugline", "Screenplay - Character",
 *  "DIALOGUE"); the words are what is looked for. A Shot is an action line. */
export function kindOfStyle(name: string | null): { kind: ScriptBlockKind; as?: string } | null {
  if (!name) return null;
  const n = ` ${name.toLowerCase().replace(/[^a-z]+/g, ' ').trim()} `;
  if (/ (scene heading|scene header|sceneheading|slug ?line|slug|scene) /.test(n) && !/ heading [0-9]/.test(n)) return { kind: 'scene' };
  if (/ (parenthetical|paren|parens|wryly) /.test(n)) return { kind: 'parenthetical' };
  if (/ (dialog|dialogue) /.test(n)) return { kind: 'dialogue' };
  if (/ (character|character name|character cue|cue) /.test(n) && !/ extension /.test(n)) return { kind: 'character' };
  if (/ transition /.test(n)) return { kind: 'transition' };
  if (/ shot /.test(n)) return { kind: 'action', as: 'Shot' };
  if (/ (action|description|general) /.test(n)) return { kind: 'action' };
  return null;
}

const TRANSITION = /^(CUT|SMASH CUT|MATCH CUT|HARD CUT|JUMP CUT|DISSOLVE|FADE|WIPE|IRIS|TIME CUT|INTERCUT|BACK TO|FLASH ?CUT)\b.*(TO|OUT|IN|BLACK)\s*[:.]?$|^[A-Z0-9\s'&.,()-]*\bTO:$/;
const CONTD = /[\s\u00a0]*\(\s*CONT['\u2019]?D\.?\s*\)/i;
const EXTENSION = /[\s\u00a0]*\([^)]*\)/g;
const PAGE_NUMBER = /^\d{1,4}\.?$/;
const BY_LINE = /^(written\s+by|screenplay\s+by|teleplay\s+by|story\s+by|by)\b[\s:.]*(.*)$/i;
const CONTACT = /@|\d{3}[.\-\s]?\d{3}[.\-\s]?\d{4}|\b(draft|copyright|\u00a9|wga|registered)\b/i;
/** Words wholly in parentheses: a parenthetical. "(laughing) That's weird" goes on past its closing parenthesis and is
 *  a line of the speech, as Fountain reads it. */
const WHOLLY_IN_PARENTHESES = /^\([^()]*\)$/;

const isUpper = (t: string) => {
  const letters = t.replace(/[^A-Za-zÀ-ɏ]/g, '');
  return letters.length > 0 && letters === letters.toUpperCase();
};

/** A cue: a name, short, with no sentence's punctuation at its end ("BEN SR." is a name, "HE WALKS IN." is not). */
function cueShaped(text: string): boolean {
  const stem = text.replace(EXTENSION, '').trim();
  if (!stem || stem.length > 45 || stem.split(/\s+/).length > 6) return false;
  if (/^["\u201C'\u2018]/.test(stem)) return false;
  if (/[?!,;:"\u201D]$/.test(stem)) return false;
  if (stem.endsWith('.')) return (stem.split(/\s+/).pop() ?? '').length <= 4;
  return true;
}

/** a paragraph's words for reading: line breaks and tabs as spaces, the ends trimmed */
const wordsOf = (p: DocxParagraph) => p.text.replace(/[\t\n\u00a0]+/g, ' ').replace(/\s+$/, '').replace(/^\s+/, '');

// ---- the title page -------------------------------------------------------------------------------------------------

function readCover(texts: string[]): DocxTitlePage {
  const byIndex = texts.findIndex((t) => BY_LINE.test(t));
  const title = (byIndex < 0 ? texts.find((t) => !CONTACT.test(t)) : texts.slice(0, byIndex).find((t) => !CONTACT.test(t))) ?? null;
  let author: string | null = null;
  let credit: string | null = null;
  if (byIndex >= 0) {
    const m = BY_LINE.exec(texts[byIndex])!;
    const named = m[2]?.trim();
    credit = m[1].replace(/\s+/g, ' ').replace(/^by$/i, 'by');
    credit = credit.charAt(0).toUpperCase() + credit.slice(1).toLowerCase();
    author = named || texts[byIndex + 1]?.trim() || null;
  }
  const spoken = new Set([title, author, byIndex >= 0 ? texts[byIndex] : null].filter(Boolean));
  return { title, author, credit, extras: texts.filter((t) => !spoken.has(t)) };
}

/** THE TITLE PAGE OF A WORD SCREENPLAY: the paragraphs before its first page break, when they read as one (short, no
 *  scene heading, with pages after them). A file with no page break before its first scene has no title page here. */
function titleSplit(body: DocxBody): { paras: number[]; page: DocxTitlePage } {
  const none = { paras: [], page: { title: null, author: null, credit: null, extras: [] } };
  const ps = body.paragraphs;
  let end = -1;
  for (let i = 0; i < Math.min(ps.length, 60); i++) {
    if (i > 0 && ps[i].breakBefore) {
      end = i - 1;
      break;
    }
    if (ps[i].breakAfter) {
      end = i;
      break;
    }
  }
  if (end < 0 || end >= ps.length - 1) return none;
  const cover = ps.slice(0, end + 1);
  const texts = cover.map(wordsOf).filter(Boolean);
  if (!texts.length || texts.length > 25) return none;
  if (texts.some((t) => SCENE_HEADING.test(t) || /^FADE\s+IN\b/i.test(t))) return none;
  return { paras: cover.map((p) => p.index), page: readCover(texts) };
}

// ---- reading a line's runs ------------------------------------------------------------------------------------------

const sameWear = (a: ScriptRun, b: ScriptRun) =>
  Boolean(a.bold) === Boolean(b.bold) && Boolean(a.italic) === Boolean(b.italic) && Boolean(a.underline) === Boolean(b.underline);

/** The runs of one or more paragraphs as one line: joined by a space, line breaks and tabs as spaces, the ends
 *  trimmed, neighbors worn the same way merged. Word's caps setting draws a run in capitals, so it reads in capitals. */
function runsOf(paras: readonly DocxParagraph[], drawn = true): ScriptRun[] {
  const raw: ScriptRun[] = [];
  paras.forEach((p, k) => {
    if (k > 0) raw.push({ text: ' ' });
    for (const r of p.runs) {
      const run: ScriptRun = { text: (drawn && r.caps ? r.text.toUpperCase() : r.text).replace(/[\t\n\u00a0]/g, ' ') };
      if (r.bold) run.bold = true;
      if (r.italic) run.italic = true;
      if (r.underline) run.underline = true;
      raw.push(run);
    }
  });
  while (raw.length && !raw[0].text.trim()) raw.shift();
  if (raw.length) raw[0] = { ...raw[0], text: raw[0].text.trimStart() };
  while (raw.length && !raw[raw.length - 1].text.trim()) raw.pop();
  if (raw.length) raw[raw.length - 1] = { ...raw[raw.length - 1], text: raw[raw.length - 1].text.trimEnd() };
  const out: ScriptRun[] = [];
  for (const x of raw) {
    // a space carries no emphasis worth keeping apart
    const last = out[out.length - 1];
    if (last && (sameWear(last, x) || !x.text.trim())) last.text += x.text;
    else if (x.text) out.push({ ...x });
  }
  return out;
}

const plain = (runs: readonly ScriptRun[]) => !runs.some((r) => r.bold || r.italic || r.underline);

interface Line {
  kind: ScriptBlockKind;
  paras: number[];
}

/** ONE LINE OF THE SCRIPT, from the paragraphs it was read from: its kind, its words in capitals where the page draws
 *  them so (with the casing as typed kept beside them), and its emphasis. */
function blockOf(line: Line, body: DocxBody): ScriptBlock {
  const paras = line.paras.map((i) => body.paragraphs[i]);
  let runs = runsOf(paras);
  const words = runs.map((r) => r.text).join('');
  let typed: string | undefined;
  let kind = line.kind;
  if (kind === 'scene' || kind === 'character' || kind === 'transition') {
    // the casing as typed, under any capitals a style draws over it ("Int. kitchen" in a Scene Heading style)
    const asTyped = runsOf(paras, false)
      .map((r) => r.text)
      .join('');
    if (asTyped.toUpperCase() !== asTyped && kind !== 'transition') typed = asTyped;
    runs = runs.map((r) => ({ ...r, text: r.text.toUpperCase() }));
  }
  // A paragraph in a Parenthetical style whose words are not wholly in parentheses is kept as the file has it, with
  // nothing added: words with no parentheses, or words that go on past the closing one, are a line of the speech.
  if (kind === 'parenthetical' && !WHOLLY_IN_PARENTHESES.test(words.trim())) kind = 'dialogue';
  const merged: ScriptRun[] = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && sameWear(last, r)) last.text += r.text;
    else merged.push({ ...r });
  }
  const text = merged.map((r) => r.text).join('');
  const block: ScriptBlock = { kind, text };
  if (!plain(merged)) block.runs = merged;
  if (typed) block.typed = typed;
  // action the file centers on the page, written as Fountain's > THE END <
  if (kind === 'action' && paras.length && paras.every((p) => p.props.jc === 'center')) block.centered = true;
  return block;
}

// ---- (CONT'D) -------------------------------------------------------------------------------------------------------

const nameKey = (cue: string) => cue.replace(EXTENSION, '').replace(/\s+/g, ' ').trim().toUpperCase();

/** THE APP'S AUTOMATIC (CONT'D), TAKEN OFF: on a cue whose person also spoke the last speech of the same scene. One
 *  anywhere else (the first speech of a scene, or after someone else spoke) is the writer's own and stays. */
export function foldContinueds(blocks: readonly ScriptBlock[]): { blocks: ScriptBlock[]; count: number } {
  let last: string | null = null;
  let count = 0;
  const out = blocks.map((b) => {
    if (b.kind === 'scene') {
      last = null;
      return b;
    }
    if (b.kind !== 'character') return b;
    const name = nameKey(b.text);
    const auto = CONTD.test(b.text) && last === name;
    last = name;
    if (!auto) return b;
    count += 1;
    const strip = (s: string) => s.replace(CONTD, '').replace(/\s+$/, '');
    const next: ScriptBlock = { ...b, text: strip(b.text) };
    if (b.runs) next.runs = b.runs.map((r) => ({ ...r, text: r.text.replace(CONTD, '') })).filter((r) => r.text);
    if (b.typed) next.typed = strip(b.typed);
    return next;
  });
  return { blocks: out, count };
}

// ---- the shapes -----------------------------------------------------------------------------------------------------

/** a paragraph's width on the page in points, from its words and its font: a screenplay's Courier is 0.6 of its size */
function widthOf(p: DocxParagraph, words: string): number {
  // the size most of its words are set in (Google's conversion can set one character of a line larger than the rest)
  const run = [...p.runs].sort((a, b) => b.text.trim().length - a.text.trim().length)[0];
  const size = (run?.size ?? 24) / 2;
  const mono = /courier|mono|prime|consol|menlo/i.test(run?.font ?? 'Courier');
  return words.length * size * (mono ? 0.6 : 0.5);
}

/** WHERE A PARAGRAPH'S WORDS START, in points from the page's left edge, as drawn: a right-aligned or centered line
 *  starts where its width puts it. */
function drawnLeft(p: DocxParagraph, words: string, tabInterval: number): { x0: number; x1: number } {
  const s = p.section;
  // a right-set or centered paragraph of more than one line is placed by its first line, which a screenplay page wraps
  // at about sixty characters; its whole length would put its left edge off the page
  let first = words;
  if (p.props.jc !== 'left' && p.props.jc !== 'both' && words.length > 64) {
    first = '';
    for (const w of words.split(' ')) {
      if (first && first.length + 1 + w.length > 64) break;
      first = first ? `${first} ${w}` : w;
    }
  }
  const width = widthOf(p, first);
  const leftMargin = (s.left + p.props.left) / 20;
  const rightEdge = (s.width - s.right - p.props.right) / 20;
  if (p.props.jc === 'right') return { x0: rightEdge - width, x1: rightEdge };
  if (p.props.jc === 'center') {
    const mid = (leftMargin + rightEdge) / 2;
    return { x0: mid - width / 2, x1: mid + width / 2 };
  }
  const x0 = s.left / 20 + leftEdge(p, tabInterval);
  return { x0, x1: Math.min(rightEdge, x0 + width) };
}

/** THE PAGE NUMBERS A PRINTED PAGE CARRIES AS WORDS: the longest run of paragraphs that are only a number, counting up
 *  one by one from page 1 or 2, as page numbers do and nothing else on a page does. */
function pageNumberRun(body: DocxBody): Array<{ at: number; n: number }> {
  const found = body.paragraphs
    .map((p) => ({ at: p.index, t: wordsOf(p) }))
    .filter((x) => PAGE_NUMBER.test(x.t))
    .map((x) => ({ at: x.at, n: parseInt(x.t, 10) }));
  let best: Array<{ at: number; n: number }> = [];
  for (const first of [1, 2]) {
    const chain: Array<{ at: number; n: number }> = [];
    let next = first;
    for (const f of found) if (f.n === next) {
      chain.push(f);
      next += 1;
    }
    if (chain.length > best.length) best = chain;
  }
  return best;
}

/** WHETHER THE PAGES ARE LAID OUT LIKE A SCREENPLAY: a fair share of the paragraphs stand an inch or more right of
 *  the leftmost text, where cues and dialogue stand. A treatment is all at the margin. */
function laidOut(body: DocxBody, skip: ReadonlySet<number>): boolean {
  const xs: number[] = [];
  for (const p of body.paragraphs) {
    const w = wordsOf(p);
    if (!w || skip.has(p.index)) continue;
    xs.push(drawnLeft(p, w, body.styles.tabInterval).x0);
  }
  if (xs.length < 20) return false;
  const sorted = [...xs].sort((a, b) => a - b);
  const leftmost = sorted[Math.floor(sorted.length * 0.05)];
  return xs.filter((x) => x >= leftmost + 50).length / xs.length >= 0.2;
}

/** THE PRINTED PAGE, REBUILT AS LINES ON A PAGE for the PDF reader: each paragraph a line, at the left edge it was
 *  drawn at, on the page its page number says. Each page is lined up on its own action margin first, because a page
 *  read off a scan drifts (an action margin can wander from 85 to 122 points page to page). */
function printedLines(body: DocxBody, numbers: ReadonlyArray<{ at: number; n: number }>): { lines: PhysLine[]; pageWidth: number; pages: number } {
  const numberAt = new Set(numbers.map((x) => x.at));
  const first = numbers[0];
  // the pages: everything before the first number is the cover when the numbering starts at 1, page 1 otherwise
  const startPage = first && first.n === 1 ? 0 : 1;
  type Row = { p: DocxParagraph; words: string; page: number; x0: number; x1: number; gap: boolean; glued?: boolean };
  let rows: Row[] = [];
  let page = startPage;
  for (const p of body.paragraphs) {
    if (numberAt.has(p.index)) {
      page += 1;
      continue;
    }
    const words = wordsOf(p);
    if (!words) continue;
    const { x0, x1 } = drawnLeft(p, words, body.styles.tabInterval);
    // a blank line's worth of space above it, or none: the gap is what tells one block from the next
    rows.push({ p, words, page, x0, x1, gap: p.props.before >= 60 });
  }
  // EACH PAGE LINED UP ON THE SCRIPT'S OWN COLUMNS. The action margin is where the scene headings start, across the
  // whole script. Each page is then moved, by no more than 40 points, to where its lines set from the left best meet
  // the three columns a screenplay page has (action, dialogue an inch right of it, cues two inches right). Only lines
  // set from the left count: a right-set line's left edge is worked out from its length. A page of nothing but speeches
  // meets the columns at its own place, so it is not slid a whole column across.
  const fromLeft = (r: Row) => r.p.props.jc === 'left' || r.p.props.jc === 'both';
  const slugs = rows.filter((r) => fromLeft(r) && SCENE_HEADING.test(r.words)).map((r) => r.x0).sort((a, b) => a - b);
  const home = slugs.length ? slugs[Math.floor(slugs.length / 2)] : 108;
  const columns = [home, home + 72, home + 144];
  const shifts = new Map<number, number>();
  for (const pg of new Set(rows.map((r) => r.page))) {
    const on = rows.filter((r) => r.page === pg && fromLeft(r));
    if (!on.length) continue;
    let best = 0;
    let bestCost = Infinity;
    for (let s = -40; s <= 40; s += 1) {
      let cost = 0;
      for (const r of on) {
        const d = Math.min(...columns.map((c) => Math.abs(r.x0 + s - c)));
        // a scene heading is certainly on the action margin, so it is held to it
        cost += SCENE_HEADING.test(r.words) ? 3 * Math.min(Math.abs(r.x0 + s - home), 30) : Math.min(d, 30);
      }
      if (cost < bestCost - 1e-9 || (Math.abs(cost - bestCost) < 1e-9 && Math.abs(s) < Math.abs(best))) {
        best = s;
        bestCost = cost;
      }
    }
    shifts.set(pg, best);
  }
  for (const r of rows) {
    const s = shifts.get(r.page) ?? 0;
    r.x0 += s;
    r.x1 += s;
  }

  // THE CUES: an upper-case name standing well right of the action margin, with space above it (a line of a lyric
  // set in capitals has none) and its speech directly under it. The space Google measured is not enough on its own: a
  // cue can have as little as 45 twips above it and a speech's first line as much as 71.
  const plainlyAction = (r: Row) => SCENE_HEADING.test(r.words) || (Math.abs(r.x0 - home) < 25 && r.words.length >= 40);
  const isCueRow = (i: number) => {
    const r = rows[i];
    const prev = rows[i - 1];
    const next = rows[i + 1];
    if (!isUpper(r.words) || !cueShaped(r.words) || /:$/.test(r.words) || r.x0 < home + 100) return false;
    const spaceAbove = !prev || prev.page !== r.page || r.p.props.before >= 40 || r.glued === true;
    return spaceAbove && Boolean(next && next.page === r.page && !plainlyAction(next) && next.p.props.before < 100);
  };
  const names = new Set<string>();
  const cueXs: number[] = [];
  rows.forEach((r, i) => {
    if (!isCueRow(i)) return;
    names.add(nameKey(r.words));
    cueXs.push(r.x0);
  });
  const cueX = cueXs.length ? [...cueXs].sort((a, b) => a - b)[Math.floor(cueXs.length / 2)] : home + 144;

  // A CUE GLUED TO THE END OF THE ACTION ABOVE IT ("...his voice trembles.MARK"): Google's conversion ran it into the
  // paragraph as its last run. Taken back out as its own line, only when it is a name that stands as a cue elsewhere.
  const split: Row[] = [];
  rows.forEach((r, i) => {
    const last = r.p.runs.filter((x) => x.text.trim()).pop();
    const name = last?.text.trim() ?? '';
    const before = r.words.slice(0, Math.max(0, r.words.length - name.length)).replace(/\s+$/, '');
    const next = rows[i + 1];
    if (name && name !== r.words && names.has(nameKey(name)) && /[.!?"\u201D)]$/.test(before) && r.words.endsWith(name) && next && next.page === r.page && !next.gap) {
      split.push({ ...r, words: before, x1: r.x0 + (r.x1 - r.x0) * (before.length / r.words.length) });
      split.push({ ...r, words: name, x0: cueX, x1: cueX + name.length * 7.2, gap: true, glued: true });
      return;
    }
    split.push(r);
  });
  rows = split;

  // A SPEECH STANDS IN THE DIALOGUE COLUMN: the line directly under a cue is its speech (or a parenthetical) unless it
  // is plainly action, and so is each line after it with no blank line between. Google placed a short line by
  // guesswork ("What?" at the cue's own margin, "Interesting." centered), which ran it into its cue as one line; it is
  // put back where a screenplay sets it.
  let speech = false;
  rows.forEach((r, i) => {
    if (isCueRow(i)) {
      speech = true;
      return;
    }
    const first = speech && rows[i - 1] && isCueRow(i - 1);
    if (!speech || r.page !== rows[i - 1]?.page || plainlyAction(r) || (!first && r.gap)) {
      speech = false;
      return;
    }
    const width = r.x1 - r.x0;
    r.x0 = home + (r.words.startsWith('(') ? 108 : 72);
    r.x1 = r.x0 + width;
    r.gap = false;
  });

  let y = 0;
  let lastPage = -1;
  const lines: PhysLine[] = [];
  for (const r of rows) {
    if (r.page !== lastPage) {
      y = 72;
      lastPage = r.page;
    } else {
      y += r.gap ? 24 : 12;
    }
    lines.push(physLine({ text: r.words, x0: r.x0, x1: r.x1, y, page: r.page }));
  }
  const width = body.paragraphs[0]?.section.width ?? 12240;
  return { lines, pageWidth: width / 20, pages: Math.max(0, page - startPage + (startPage === 0 ? 0 : 1)) };
}

/** A LINE'S KIND BY ITS MARGIN AND ITS WORDS, for a screenplay laid out by hand: the same order of tests the PDF reader
 *  uses (pdf/classify.ts), one paragraph at a time. */
function byMargin(words: string, x0: number, jc: string, model: MarginModel, prev: ScriptBlockKind | null): Line['kind'] | 'center' {
  const upper = isUpper(words);
  if (SCENE_HEADING.test(words) && words.length < 120 && x0 < model.dialogue - 10) return 'scene';
  if (upper && TRANSITION.test(words) && words.length < 40 && (jc === 'right' || x0 > model.character - 10 || /:$/.test(words))) return 'transition';
  if (WHOLLY_IN_PARENTHESES.test(words) && x0 > model.dialogue - 20 && words.length < 90) return 'parenthetical';
  if (jc === 'center') return 'center';
  const bucket = nearest(model, x0);
  if (bucket === 'character' || (bucket === 'parenthetical' && !words.startsWith('('))) {
    if (upper && cueShaped(words)) return 'character';
    if (upper && /:$/.test(words)) return 'transition';
  }
  if ((bucket === 'dialogue' || bucket === 'parenthetical') && (prev === 'character' || prev === 'parenthetical' || prev === 'dialogue')) return 'dialogue';
  return 'action';
}

/** The grammar a screenplay keeps: a cue has a speech after it, and a speech has a cue (or a speech) before it. */
function repair(lines: Line[]): Line[] {
  return lines.map((l, i) => {
    const next = lines[i + 1];
    const prev = lines[i - 1];
    if (l.kind === 'character' && !(next && (next.kind === 'dialogue' || next.kind === 'parenthetical'))) return { ...l, kind: 'action' as const };
    if ((l.kind === 'dialogue' || l.kind === 'parenthetical') && !(prev && (prev.kind === 'character' || prev.kind === 'dialogue' || prev.kind === 'parenthetical'))) {
      return { ...l, kind: 'action' as const };
    }
    return l;
  });
}

/** The margins of a Word screenplay, fitted to the paragraphs' left edges the way the PDF reader fits a page's. */
function marginsOf(body: DocxBody, skip: ReadonlySet<number>): { model: MarginModel; at: Map<number, { x0: number; words: string }> } {
  const at = new Map<number, { x0: number; words: string }>();
  const lines: PhysLine[] = [];
  for (const p of body.paragraphs) {
    const words = wordsOf(p);
    if (!words || skip.has(p.index)) continue;
    const { x0, x1 } = drawnLeft(p, words, body.styles.tabInterval);
    at.set(p.index, { x0, words });
    lines.push(physLine({ text: words, x0, x1, y: lines.length * 12, page: 0 }));
  }
  return { model: fitMargins(lines), at };
}

/** STYLED OR INDENTED: one paragraph, one line. A style that names a kind decides it; a paragraph with no such style
 *  is read by its margin. */
function readParagraphs(body: DocxBody, skip: ReadonlySet<number>, styled: boolean): Line[] {
  const { model, at } = marginsOf(body, skip);
  const out: Line[] = [];
  let prev: ScriptBlockKind | null = null;
  for (const p of body.paragraphs) {
    const seen = at.get(p.index);
    if (!seen) continue;
    const byStyle = styled ? kindOfStyle(p.styleName) : null;
    let line: Line;
    if (byStyle) {
      line = { kind: byStyle.kind, paras: [p.index] };
    } else {
      const k = byMargin(seen.words, seen.x0, p.props.jc, model, prev);
      line = { kind: k === 'center' ? 'action' : k, paras: [p.index] };
    }
    out.push(line);
    prev = line.kind;
  }
  return styled ? out : repair(out);
}

/** PLAIN: the paragraphs as text, read as Fountain, then lines a PDF broke joined back. Each line is then laid back on
 *  the paragraphs it was read from, by its letters, for its emphasis.
 *
 *  A blank line goes between paragraphs, unless the file makes its own blank lines with empty paragraphs (a Fountain
 *  script typed or pasted into Word, one line a paragraph): then each paragraph is one line, and its empty paragraphs
 *  are the blank lines, so a cue stays directly above its speech. */
function readPlain(body: DocxBody): { blocks: ScriptBlock[]; from: number[][]; meta: Record<string, string> } {
  const empty = body.paragraphs.filter((p) => !p.text.trim()).length;
  const lineByLine = body.paragraphs.length >= 8 && empty >= body.paragraphs.length * 0.25;
  const text = body.paragraphs.map((p) => p.text + (lineByLine ? '\n' : '\n\n')).join('');
  const read = parseFountain(text);
  const blocks = rejoinWrappedLines(read.blocks);
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const keys = body.paragraphs.map((p) => key(p.text));
  const from: number[][] = [];
  let at = 0;
  for (const b of blocks) {
    const want = key(b.text);
    const got: number[] = [];
    if (want) {
      // find the paragraph its words start in, then take paragraphs until they are all covered
      let k = at;
      while (k < keys.length && !(keys[k] && want.startsWith(keys[k].slice(0, Math.min(keys[k].length, 12))))) k += 1;
      if (k < keys.length) {
        let have = '';
        while (k < keys.length && have.length < want.length) {
          if (keys[k]) {
            have += keys[k];
            got.push(k);
          }
          k += 1;
        }
        if (have === want || have.includes(want) || want.includes(have)) at = k;
        else got.length = 0;
      }
    }
    from.push(got);
  }
  return { blocks, from, meta: read.meta };
}

// ---- the whole reading ----------------------------------------------------------------------------------------------

/** ONE WORD FILE, read into a screenplay's lines. */
export function readDocxPackage(pkg: Pick<DocxPackage, 'document' | 'styles' | 'settings'>): DocxReading {
  const body = readBody(pkg);
  const notes: string[] = [];
  const nonEmpty = body.paragraphs.filter((p) => wordsOf(p));

  // STYLED: enough of the pages wear screenplay styles that the styles are the reading
  const styledKinds = new Set<string>();
  let styledCount = 0;
  for (const p of nonEmpty) {
    const k = kindOfStyle(p.styleName);
    if (k) {
      styledKinds.add(k.as ?? k.kind);
      styledCount += 1;
    }
  }
  const styled = styledKinds.size >= 3 || (styledKinds.size >= 2 && styledCount >= nonEmpty.length * 0.4);

  const finish = (shape: DocxShape, lines: Line[], cover: { paras: number[]; page: DocxTitlePage }): DocxReading => {
    const raw = lines.map((l) => blockOf(l, body));
    const folded = foldContinueds(raw);
    return { shape, blocks: folded.blocks, titlePage: cover.page, continueds: folded.count, pageNumbers: 0, report: null, notes };
  };

  if (styled) {
    const cover = titleSplit(body);
    notes.push(`read by its styles: ${[...styledKinds].join(', ')}`);
    return finish('styled', readParagraphs(body, new Set(cover.paras), true), cover);
  }

  // PRINTED: page numbers in the words, counting up, on pages laid out like a screenplay
  const numbers = pageNumberRun(body);
  if (numbers.length >= 3 && numbers.length >= body.paragraphs.length / 150 && laidOut(body, new Set(numbers.map((x) => x.at)))) {
    const { lines, pageWidth, pages } = printedLines(body, numbers);
    const conv = convertLines({ lines, pageWidth, pageCount: pages, notes: [`a printed page in a Word file: ${numbers.length} page numbers in its words`] });
    if (conv.report.verdict !== 'poor') {
      const parsed = parseFountain(conv.body);
      const folded = foldContinueds(parsed.blocks);
      const cover = conv.titlePage;
      return {
        shape: 'printed',
        blocks: folded.blocks,
        titlePage: { title: cover.title, author: cover.author, credit: cover.author ? 'Written by' : null, extras: cover.extras },
        continueds: folded.count,
        pageNumbers: numbers.length,
        report: conv.report,
        notes: [...notes, ...conv.report.notes],
      };
    }
    notes.push(`read as a printed page and judged poor (${conv.report.warnings[0] ?? 'layout'}); read as paragraphs instead`);
  }

  // INDENTED: laid out like a screenplay by hand
  const cover = titleSplit(body);
  const skip = new Set(cover.paras);
  if (laidOut(body, skip)) {
    const { model } = marginsOf(body, skip);
    if (model.confidence >= 0.5) {
      notes.push('read by its margins');
      return finish('indented', readParagraphs(body, skip, false), cover);
    }
  }

  // PLAIN: read as Fountain text
  const plainRead = readPlain(body);
  const blocks = plainRead.blocks.map((b, i) => {
    const paras = plainRead.from[i].map((k) => body.paragraphs[k]);
    if (!paras.length) return b;
    if (b.kind === 'action' && !b.centered && paras.every((p) => p.props.jc === 'center')) b = { ...b, centered: true };
    // the paragraphs' own emphasis, where the line is their words exactly (Word's italics, which raw text drops)
    const runs = runsOf(paras);
    if (!b.runs && !plain(runs) && runs.map((r) => r.text).join('') === b.text) return { ...b, runs };
    return b;
  });
  const front = plainRead.meta;
  return {
    shape: 'plain',
    blocks,
    titlePage: {
      title: front.title ?? null,
      author: front.author ?? null,
      credit: front.credit ?? null,
      extras: [front.source, front.contact, front.copyright, front['draft date'], front.date].filter((v): v is string => Boolean(v && v.trim())),
    },
    continueds: 0,
    pageNumbers: 0,
    report: null,
    notes,
  };
}

/** ONE WORD FILE, from its bytes. */
export async function readDocx(bytes: Uint8Array): Promise<DocxReading> {
  return readDocxPackage(await openDocx(bytes));
}
