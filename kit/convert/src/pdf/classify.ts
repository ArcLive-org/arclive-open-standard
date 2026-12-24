// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// CALIBRATED LINES -> KINDED ELEMENTS.
//
// MARGIN FIRST, CONTENT SECOND, THEN REPAIRED BY SEQUENCE. That ordering is the argument. Content heuristics alone
// cannot tell "ON HIS DESK" (upper-case action) from "MARA" (a cue), but their left margins differ by two inches.
// Margins alone cannot tell a scene heading from anything else sitting at the action margin, so INT./EXT. matching
// wins where it applies. The final pass then enforces the grammar the format guarantees, which is what repairs most of
// what a noisy margin gets wrong: dialogue follows a cue, and a cue is followed by dialogue.

import { TITLE_CARD } from '../title-cards.ts';
import { hasCasedLetter, hasThai, thaiWords } from '../language.ts';
import { MORE_MARK } from './furniture.ts';
import { element, median, nearest } from './model.ts';
import type { Element, MarginModel, PdfKind, PhysLine } from './model.ts';

/** Includes the spelled-out forms some scripts slug scenes with: "INTERIOR DINER". FADE IN: and FADE OUT. are NOT
 *  here. They are transitions, and treating them as headings emitted them as forced scene headings in most scripts
 *  tried. */
export const SCENE_HEADING = /^(INT|EXT|EST|INTERIOR|EXTERIOR|INT\.?\/EXT|EXT\.?\/INT|I\/E|E\/I)[.\-\s]/i;
/** OCR routinely renders the period after INT/EXT as a bullet, middot or comma. */
const SLUG_PUNCT = /^(INT|EXT|EST)\s*[•·,;:]/i;
/** OCR confuses T with I and 1 in the slug prefix: a scan is full of "INI. APARTMENT" and "EXI. STREET". Repaired
 *  only where a location follows, so it cannot fire on ordinary prose. */
const OCR_SLUG = /^(I[NM]|EX)[TI1l]([.\-\s])(?=\s*\S)/i;
const TRANSITION =
  /^(CUT|SMASH CUT|MATCH CUT|HARD CUT|JUMP CUT|DISSOLVE|FADE|WIPE|IRIS|TIME CUT|INTERCUT|BACK TO|FLASH ?CUT)\b.*(TO|OUT|IN|BLACK)\s*[:.]?$/i;
/** Shared with the Fountain reader (../title-cards.ts), so THE END is furniture on both. */
const TRANSITION_EXACT = TITLE_CARD;
/** A PARENTHETICAL IS A LINE WHOLLY IN PARENTHESES, which is Fountain's own rule: it opens with "(" and the bracket it
 *  opens closes at its last character. "(laughing) That is so weird" goes on past its closing bracket, so it is a line
 *  of the speech, and "(beat" never closes, so it is the words the page has. Neither is made into a parenthetical,
 *  because that would mean adding a ")" the page does not have. */
export function whollyInParentheses(text: string): boolean {
  const t = text.trim();
  if (!t.startsWith('(') || !t.endsWith(')')) return false;
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '(') depth += 1;
    else if (t[i] === ')') {
      depth -= 1;
      if (depth === 0 && i < t.length - 1) return false;
    }
  }
  return depth === 0;
}

/** How many brackets are still open at the end of some words. */
function openBrackets(text: string): number {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
  }
  return depth;
}
const CONTD = /\(\s*(CONT'?D|CONTINUED)\s*\.?\s*\)/i;
const CHAR_EXTENSION =
  /\((V\.?O\.?|O\.?S\.?|O\.?C\.?|CONT'?D|SUBTITLED?|FILTERED|ON PHONE|INTO PHONE|PRE-?LAP|V\.O\.|OFF)\)/gi;

/** A slug with no INT./EXT. prefix, identified by its trailing time of day. Some scripts set nearly every scene this
 *  way ("THE OFFICE - DAY"), which would leave a 120-page script with a dozen scene headings. The time marker is what
 *  separates these from an upper-case shot call like "ANGLE ON THE DOOR"; without one there is no way to tell the two
 *  apart, so a heading that lacks it stays action. */
const TIME_OF_DAY =
  /[-\u2010-\u2015]\s*(DAY|NIGHT|MORNING|EVENING|AFTERNOON|NOON|MIDNIGHT|DUSK|DAWN|SUNSET|SUNRISE|LATER|CONTINUOUS|MOMENTS LATER|SAME|SAME TIME|EARLY MORNING|EARLY EVENING|LATE (?:DAY|NIGHT|AFTERNOON)|PRE-?DAWN|MAGIC HOUR)\s*$/i;

/** A camera direction and a production banner get scene numbers too, so the "numbered means heading" rule needs them
 *  excluded or a shooting script fills up with false scenes. */
const NOT_A_HEADING =
  /^(CONTINUED|OMITTED|SCENE\s+OMITTED|ANOTHER\s+ANGLE|REVERSE\s+ANGLE|NEW\s+ANGLE|ANGLE\s+ON|ANGLE|CLOSE\s*(ON|UP|SHOT)?|CLOSER|WIDER|WIDE\s+SHOT|TWO\s*-?\s*SHOT|POV|P\.O\.V\.|INSERT|REVEAL|BACK\s+TO(\s+SCENE)?|SERIES\s+OF\s+SHOTS|MONTAGE|INTERCUT|TRACKING\s+SHOT|AERIAL\s+SHOT|MOVING\s+SHOT|FULL\s+SHOT|MED\.?\s+SHOT|MEDIUM\s+SHOT|CREDITS|MAIN\s+TITLES?|THE\s+END)\b/i;
/** A heading needs real words, not extraction debris. */
const HEADING_WORDS = /[A-Za-z]{3,}/g;

/** A title card is announced by its lead-in, not by its geometry. */
const TITLE_LEADIN =
  /^(SUPER|SUPERIMPOSE|TITLE|TITLES|CARD|TITLE CARD|SUBTITLE|LEGEND|CAPTION|CHYRON)\s*\d*\s*:\s*$/i;

/** Vertical distance between consecutive lines WITHIN a paragraph.
 *
 *  Not the median. Gaps form two populations, one line's worth inside a paragraph and two between them, and in a
 *  sparse script (nearly all short action beats) the blank-line gaps outnumber the within-paragraph ones, so the
 *  median picks the wrong population and no block ever splits. The smallest WELL-REPRESENTED gap picks the right one. */
export function linePitch(lines: readonly PhysLine[]): number {
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].page !== lines[i - 1].page) continue;
    const d = lines[i].y - lines[i - 1].y;
    if (d > 2.0 && d < 60.0) gaps.push(d);
  }
  if (!gaps.length) return 12.0;

  const hist = new Map<number, number>();
  for (const g of gaps) {
    const k = Math.round(g);
    hist.set(k, (hist.get(k) ?? 0) + 1);
  }
  const floor = Math.max(2, gaps.length * 0.1);
  const common = [...hist.entries()]
    .filter(([, n]) => n >= floor)
    .map(([g]) => g)
    .sort((a, b) => a - b);
  return common.length ? common[0] : median(gaps, 12.0);
}

/** Split lines into blocks wherever there is a blank line's worth of gap. */
export function groupBlocks(lines: readonly PhysLine[]): PhysLine[][] {
  if (!lines.length) return [];
  const threshold = linePitch(lines) * 1.6;
  const edges = lines.some((l) => hasThai(l.text)) ? rightEdges(lines) : new Map<number, number>();

  const blocks: PhysLine[][] = [[lines[0]]];
  for (let i = 1; i < lines.length; i++) {
    const cur = lines[i];
    const prev = lines[i - 1];
    if (cur.page !== prev.page) {
      blocks.push([cur]);
      continue;
    }

    const curText = cur.text.trim();
    const blockHead = blocks[blocks.length - 1][0].text.trim();

    // A parenthetical always stands alone. The character and parenthetical margins can sit as little as 12pt apart,
    // which is under any sane horizontal jump threshold, so split on the bracket itself.
    const startsParen = curText.startsWith('(');
    const sofar = blocks[blocks.length - 1].map((l) => l.text.trim()).join(' ');
    const closesParen = blockHead.startsWith('(') && whollyInParentheses(sofar);

    const gap = cur.y - prev.y;
    // A large horizontal jump also implies a new element even with no vertical gap, for instance a cue immediately
    // under an action line.
    const marginJump = Math.abs(cur.x0 - prev.x0) > 30.0;

    // a note in parentheses that the page wrapped is one note until its bracket closes
    const openParen = blockHead.startsWith('(') && openBrackets(sofar) > 0;
    if (gap > threshold || marginJump || startsParen || closesParen || (!openParen && writerEndedLine(prev, cur, edges))) blocks.push([cur]);
    else blocks[blocks.length - 1].push(cur);
  }
  return blocks;
}

const THAI_END = /[\u0E00-\u0E7F]$/;
const THAI_START = /^[\u0E00-\u0E7F]/;

/** The lines of a block as one paragraph. A line the page wrapped is joined to the next with a space, except between
 *  two Thai letters: Thai is written without spaces between words, so the page broke the line between two words that
 *  touch, and a space there would be one the writer never typed. */
const blockText = (block: readonly PhysLine[]): string =>
  block
    .map((l) => l.text.trim())
    .filter(Boolean)
    .reduce((all, line) => (!all ? line : THAI_END.test(all) && THAI_START.test(line) ? all + line : `${all} ${line}`), '')
    .trim();

/** How far right the lines of each column reach: the right edge a wrapped line runs up against. Keyed by the left
 *  edge, to the nearest 4 points. */
function rightEdges(lines: readonly PhysLine[]): Map<number, number> {
  const by = new Map<number, number[]>();
  for (const l of lines) {
    const k = Math.round(l.x0 / 4) * 4;
    by.set(k, [...(by.get(k) ?? []), l.x1]);
  }
  const out = new Map<number, number>();
  for (const [k, xs] of by) {
    xs.sort((a, b) => a - b);
    out.set(k, xs[Math.min(xs.length - 1, Math.floor(xs.length * 0.98))]);
  }
  return out;
}

/** A LINE THE WRITER ENDED, NOT ONE THE PAGE WRAPPED (Thai only). A Thai script may set its action a beat to a line
 *  with no blank line between them, at the same pitch as a wrapped line, so the gap cannot tell the two apart. What
 *  can: a wrapped line is one whose next word did not fit. Where the first word of the next line WOULD have fitted on
 *  the end of this one, the writer ended the line there, and the two are kept as separate paragraphs, as written. */
function writerEndedLine(prev: PhysLine, cur: PhysLine, edges: Map<number, number>): boolean {
  if (!hasThai(prev.text) && !hasThai(cur.text)) return false;
  if (Math.abs(prev.x0 - cur.x0) > 6) return false;
  const edge = edges.get(Math.round(prev.x0 / 4) * 4);
  if (edge === undefined) return false;
  const text = cur.text.trim();
  const widthLetters = (t: string) => [...t.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '')].length;
  const each = (cur.x1 - cur.x0) / Math.max(1, widthLetters(text));
  const first = THAI_START.test(text) ? (thaiWords(text.match(/^[\u0E00-\u0E7F]+/)?.[0] ?? '')[0] ?? text) : text.split(/\s+/)[0];
  const space = THAI_END.test(prev.text.trim()) && THAI_START.test(text) ? 0 : each * 0.6;
  return prev.x1 + space + widthLetters(first) * each <= edge - 2;
}

function isUpper(text: string): boolean {
  const letters = text.replace(/[^A-Za-z]/g, '');
  return letters.length > 0 && letters === letters.toUpperCase();
}

/** Whether a line reads as a transition rather than merely sitting right. */
const looksLikeTransition = (text: string): boolean =>
  TRANSITION.test(text) || TRANSITION_EXACT.test(text) || text.replace(/\s+$/, '').endsWith(':');

/** Whether a string could be a character name.
 *
 *  Terminal punctuation usually means a sentence rather than a name, but a trailing PERIOD does not: "BEN SR." and
 *  "JOHN JR." are names, and rejecting them cost one script nearly two hundred misread cues. So a final token short
 *  enough to be an abbreviation may end in a period, while "HE WALKS INTO THE ROOM." still may not. */
function isCueShaped(stem: string): boolean {
  if (!stem || stem.length > 45 || stem.split(/\s+/).length > 6) return false;
  if (/[?!,;:]$/.test(stem)) return false;
  if (stem.endsWith('.')) {
    const last = stem.split(/\s+/).pop() ?? '';
    return last.length <= 4;
  }
  return true;
}

function classifyBlock(block: PhysLine[], model: MarginModel, pageWidth: number): Element {
  let text = blockText(block);
  const x0 = Math.min(...block.map((l) => l.x0));
  const upper = isUpper(text);
  const page = block[0].page;

  if (text === MORE_MARK) return element('unknown', MORE_MARK, page);

  // 1. Scene headings are unambiguous by content wherever they match.
  if (SLUG_PUNCT.test(text)) {
    // Repair the bullet-for-period before matching.
    text = text.replace(SLUG_PUNCT, (m) => `${m.slice(0, 3).toUpperCase()}.`);
  }
  if (upper && OCR_SLUG.test(text)) {
    text = text.replace(OCR_SLUG, (_m, head: string, sep: string) =>
      (head.toUpperCase().startsWith('I') ? 'INT' : 'EXT') + sep,
    );
  }
  if (SCENE_HEADING.test(text) && text.length < 120) return element('scene', text, page);
  //    The writer's own label, "Scene 12 ..." or "ฉากที่ 12 ...", kept as written (pdf/furniture.ts stripSceneNumbers).
  if (block[0].sceneLabel && text.length < 240) return element('scene', text, page);

  //    A line the production numbered is a scene heading, provided it reads like one. An older shooting script can
  //    number well over a hundred scenes and write only a few with INT./EXT.; the rest are bare locations. Upper case
  //    is still required, because some drafts number action paragraphs too.
  if (
    upper &&
    block.length === 1 &&
    block[0].sceneNumbered &&
    text.length > 3 &&
    text.length < 90 &&
    !NOT_A_HEADING.test(text) &&
    (text.match(HEADING_WORDS)?.length ?? 0) >= 2
  ) {
    return element('scene', text, page);
  }

  //    A bare location slug: upper case, on the action margin, ending in a time of day. Restricted to a single-line
  //    block, since a heading never wraps.
  if (
    upper &&
    block.length === 1 &&
    Math.abs(x0 - model.action) < 14 &&
    text.length > 6 &&
    text.length < 90 &&
    TIME_OF_DAY.test(text)
  ) {
    return element('scene', text, page, true);
  }

  // 2. Transitions. The exact forms are unambiguous strings and are accepted wherever they sit: "FADE IN:" and
  //    "FADE OUT." are conventionally set at the LEFT margin, so requiring right alignment would miss them entirely.
  const rightAligned = x0 > model.character - 10 || x0 > pageWidth * 0.55;
  if (upper && TRANSITION_EXACT.test(text)) return element('transition', text, page);
  if (upper && TRANSITION.test(text) && text.length < 40) {
    if (rightAligned || text.replace(/\s+$/, '').endsWith(':')) {
      return element('transition', text, page);
    }
  }

  // 3. Parentheticals are self-identifying, but only inside a dialogue column.
  if (whollyInParentheses(text) && x0 > model.dialogue - 20 && text.length < 90) {
    return element('parenthetical', text, page);
  }

  const bucket: PdfKind = nearest(model, x0);

  // 4. A cue must be upper case and short. An upper-case ACTION line like "ON HIS DESK" sits at the action margin and
  //    is excluded by its bucket.
  if (bucket === 'character') {
    const stem = text.replace(CHAR_EXTENSION, '').trim();
    const cueShaped = isCueShaped(stem);
    if (upper && cueShaped) return element('character', text, page);
    // A NAME IN AN ALPHABET WITH NO CAPITALS. Thai has none, so a Thai name can never pass the upper-case test, and
    // every speech would be read as action. Where a line has no letter that comes in capitals, the name column and
    // the shape of a name are the whole test, and that is not a guess.
    if (cueShaped && !hasCasedLetter(stem)) return element('character', text, page);
    // Not every script capitalizes its cues; some drafts set them in title case. At the character margin the
    // position is the stronger signal, so accept the cue and let the emitter force it with '@'.
    if (cueShaped) return element('character', text, page, true);
    // Not cue-shaped. Only call it a transition if it READS like one: defaulting to transition would turn "ANDY." and
    // "NATE." into transitions where a scan added a stray period to a cue.
    if (upper && text.length < 40 && looksLikeTransition(text)) {
      return element('transition', text, page, true);
    }
    if (upper && text.length <= 45) return element('character', text, page, true);
    return element('dialogue', text, page, true);
  }

  if (bucket === 'parenthetical') {
    if (whollyInParentheses(text)) return element('parenthetical', text, page);
    if (upper && text.length <= 45) return element('character', text, page, true);
    return element('dialogue', text, page, true);
  }

  if (bucket === 'dialogue') return element('dialogue', text, page);

  return element('action', text, page);
}

/** Stop a title card being read as a cue and its speech.
 *
 *  A script can open with "Title 1:" and then two upper-case lines, the first 4pt from the character margin and the
 *  second on the dialogue margin, which by position is a textbook cue-and-speech pair, and which would attribute
 *  narration to a character who does not exist.
 *
 *  GEOMETRY CANNOT SETTLE THIS. Screenplay cues are conventionally centered over the dialogue column, so a real cue
 *  and its real speech share a center, and using that agreement demotes real dialogue by the hundred. The reliable
 *  signal is the textual lead-in immediately above. */
function demoteTitleCards(elements: Element[]): void {
  for (let i = 1; i < elements.length - 1; i++) {
    if (elements[i - 1].kind !== 'action') continue;
    if (!TITLE_LEADIN.test(elements[i - 1].text.trim())) continue;
    let j = i;
    while (j < elements.length && (elements[j].kind === 'character' || elements[j].kind === 'dialogue')) {
      elements[j] = { ...elements[j], kind: 'action', uncertain: true };
      j += 1;
    }
  }
}

/** Enforce the grammar the format guarantees.
 *
 *  Two rules fix most margin noise: dialogue and a parenthetical must be preceded by a cue, and an orphan becomes
 *  action; a cue must be followed by dialogue or a parenthetical, and an orphan cue is really upper-case action, a
 *  shot call like "ANGLE ON". */
function repairSequence(elements: readonly Element[]): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < elements.length; i++) {
    let el = elements[i];
    const prev = out.length ? out[out.length - 1] : null;
    const next = i + 1 < elements.length ? elements[i + 1] : null;

    if (el.kind === 'character') {
      const followsOk = next !== null && (next.kind === 'dialogue' || next.kind === 'parenthetical');
      if (!followsOk) el = { ...el, kind: 'action', uncertain: true };
    } else if (el.kind === 'dialogue' || el.kind === 'parenthetical') {
      const inDialogue =
        prev !== null &&
        (prev.kind === 'character' || prev.kind === 'dialogue' || prev.kind === 'parenthetical');
      if (!inDialogue) el = { ...el, kind: 'action', uncertain: true };
    }

    out.push(el);
  }
  return out;
}

/** Two elements made one: the words given, the first one's start, the second one's end, and both one's revision marks. */
function joinElements(first: Element, second: Element, text: string): Element {
  const marked = [...new Set([...(first.marked ?? []), ...(second.marked ?? [])])];
  return { ...first, text, ...(second.to ? { to: second.to } : {}), ...(marked.length ? { marked } : {}) };
}

/** Rejoin a speech split across a page by a (MORE) / (CONT'D) pair. */
function stitchPageBreaks(elements: readonly Element[]): Element[] {
  const out: Element[] = [];
  let pendingMore = false;
  for (const el of elements) {
    if (el.text === MORE_MARK) {
      pendingMore = true;
      continue;
    }
    if (pendingMore && el.kind === 'character' && CONTD.test(el.text)) {
      // Drop the repeated cue entirely; the speech continues, so the (MORE) still stands for the line after it.
      continue;
    }
    if (pendingMore && el.kind === 'dialogue' && out.length && out[out.length - 1].kind === 'dialogue') {
      const last = out[out.length - 1];
      out[out.length - 1] = joinElements(last, el, `${last.text.replace(/\s+$/, '')} ${el.text.replace(/^\s+/, '')}`);
      pendingMore = false;
      continue;
    }
    pendingMore = false;
    out.push(el);
  }
  return out;
}

/** Merge consecutive dialogue blocks that belong to one speech. */
function mergeRuns(elements: readonly Element[]): Element[] {
  const out: Element[] = [];
  for (const el of elements) {
    const last = out.length ? out[out.length - 1] : null;
    if (last && el.kind === 'dialogue' && last.kind === 'dialogue' && el.page === last.page) {
      out[out.length - 1] = joinElements(last, el, `${last.text.replace(/\s+$/, '')} ${el.text.replace(/^\s+/, '')}`);
      continue;
    }
    out.push(el);
  }
  return out;
}

/** ONE CHARACTER, ONE SPELLING, where the only difference is a stray full stop.
 *
 *  A script with OTTO 359 times and "OTTO." once would otherwise have a second Otto with a single line in its
 *  list of characters. A cue ending in a full stop is folded into the name without it, but only where that name is a cue the
 *  screenplay uses at least twice and more often than the dotted form. "BEN SR." and "JOHN JR." stay exactly as
 *  written, because nobody in those screenplays is called BEN SR.
 *
 *  Returns what was folded, as "OTTO. as OTTO", so the conversion can say so. Changes the elements in place. */
export function foldCueSpellings(elements: Element[]): string[] {
  const stemOf = (t: string) => t.replace(/(\s*\([^)]*\))+\s*$/, '').trim();
  const counts = new Map<string, number>();
  for (const el of elements) {
    if (el.kind !== 'character') continue;
    const stem = stemOf(el.text);
    counts.set(stem, (counts.get(stem) ?? 0) + 1);
  }
  const folded: string[] = [];
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    if (el.kind !== 'character') continue;
    const stem = stemOf(el.text);
    if (!stem.endsWith('.')) continue;
    const bare = stem.replace(/\.+$/, '').trim();
    if (!bare || bare.includes('.')) continue;
    const named = counts.get(bare) ?? 0;
    if (named < 2 || named <= (counts.get(stem) ?? 0)) continue;
    elements[i] = { ...el, text: el.text.replace(stem, bare) };
    folded.push(`${stem} as ${bare}`);
  }
  return folded;
}

/** Full classification for one document. */
export function classify(
  lines: readonly PhysLine[],
  model: MarginModel,
  pageWidth = 612.0,
): Element[] {
  // A LABELED SCENE LINE AND WHAT STANDS UNDER IT. The heading is the line the label stands on. Where that line leaves
  // a bracket open, the page wrapped it ("... [ความฝัน : ดา" / "ว]"), and the heading runs on until the bracket closes.
  // Anything further down the block is what happens in the scene.
  const blocks = groupBlocks(lines).flatMap((b) => {
    if (b.length < 2 || !b[0].sceneLabel) return [b];
    let depth = 0;
    let end = 0;
    for (; end < b.length; end++) {
      for (const ch of b[end].text) depth += ch === '[' || ch === '(' ? 1 : ch === ']' || ch === ')' ? -1 : 0;
      if (depth <= 0) break;
    }
    const cut = Math.min(b.length, end + 1);
    return cut < b.length ? [b.slice(0, cut), b.slice(cut)] : [b];
  });
  let elements = blocks.map((b) => {
    const marked = [...new Set(b.filter((l) => l.revised).map((l) => l.page))];
    const last = b[b.length - 1];
    // where the block stands on its pages, and its revision marks, for the layout the converter returns beside the
    // Fountain (pdf.ts): page labels, revisions and lengths measured from the page
    const el: Element = { ...classifyBlock(b, model, pageWidth), from: { page: b[0].page, y: b[0].y }, to: { page: last.page, y: last.y }, ...(marked.length ? { marked } : {}) };
    // the production's scene number rides with its heading, to be written back as Fountain's #12#; a numbered OMITTED
    // is the heading of a scene the production took out
    if (b[0].sceneNumber && /^OMITTED$/i.test(el.text.trim())) return { ...el, kind: 'scene' as const, text: 'OMITTED', number: b[0].sceneNumber, uncertain: false };
    return el.kind === 'scene' && b[0].sceneNumber ? { ...el, number: b[0].sceneNumber } : el;
  });
  elements = stitchPageBreaks(elements);
  demoteTitleCards(elements);
  elements = repairSequence(elements);
  elements = mergeRuns(elements);
  return elements.filter((el) => el.text.trim() && el.text !== MORE_MARK);
}
