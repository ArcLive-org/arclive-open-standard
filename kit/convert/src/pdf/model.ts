// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE SHAPE EVERY STAGE OF THE PDF READER PASSES ALONG.
//
// The pipeline is linear, and each stage only ever hands the next one of these:
//
//   pdf bytes -> [extract] -> PhysLine[]        one physical line, with its left edge
//             -> [furniture] -> PhysLine[]      page apparatus dropped
//             -> [margins] -> MarginModel       where action / dialogue / paren / cue sit
//             -> [classify] -> Element[]        blank-line-delimited blocks, kinded
//             -> [emit] -> Fountain text
//
// WHY A LEFT EDGE AND NOT A LINE OF TEXT. Screenplay structure lives in the margins, not in the words. Action sits at
// 1.5in, dialogue at 2.5in, parenthetical at 3.0in, a cue at about 3.7in. Flatten a page to plain text and that is
// gone, which is why a generic extractor turns a screenplay into undifferentiated prose. So x and y travel all the way
// to classification.

/** The element kinds classification works in: Fountain's six main elements, and `unknown`, the marker the page-break
 *  stitcher uses, which never reaches the emitter. */
export type PdfKind =
  | 'scene'
  | 'action'
  | 'character'
  | 'dialogue'
  | 'parenthetical'
  | 'transition'
  | 'unknown';

// Fountain's structural tests all use \s or a literal space, and none of these match. A no-break space inside
// "INT. OFFICE - DAY" is enough to stop the line being recognized as a scene heading, so they are folded out at the
// single point every extracted line passes through. Written as escapes on purpose: every one of these is invisible in
// an editor, and a table of invisible characters is a table nobody can proofread.
const SPACE_LIKE = /[\u00a0\u2007\u2008\u2009\u200a\u202f\u3000]/g; // fold to a plain space
const INVISIBLE = /[\u200b\u200c\u200d\ufeff\u00ad]/g; // drop: zero-width joiners, BOM, soft hyphen

/** Some PDFs encode the apostrophe glyph such that extraction yields "*": "he*s plugged in", "the 1950*s". Only an
 *  asterisk wedged between two word characters is rewritten, because the revision asterisks a shooting script carries
 *  at the end of a line are preceded by a space. */
const ASTERISK_APOSTROPHE = /(?<=\w)\*(?=\w)/g;

export function normalizeSpaces(text: string): string {
  return text.replace(SPACE_LIKE, ' ').replace(INVISIBLE, '').replace(ASTERISK_APOSTROPHE, "'");
}

/** One physical line of text as it appeared on the page. */
export interface PhysLine {
  text: string;
  /** left edge in points, after any page rotation has been applied */
  x0: number;
  /** right edge, which is what gives a centered title card away when its left edge coincides with the character
   *  margin */
  x1: number;
  /** vertical position in DISPLAY space, growing downward, so a later line has a larger y */
  y: number;
  page: number;
  /** set when a scene number was stripped off the front. Only a production numbers a scene, so this is direct
   *  evidence of a heading rather than an inference from capitalization. */
  sceneNumbered: boolean;
  /** the scene number the production printed, when one was stripped off a heading ("12", "13A") */
  sceneNumber?: string;
  /** true when the line carries no lower-case letter */
  upper: boolean;
  /** set when the line opens with the writer's own scene label, "Scene 12" or the Thai "ฉากที่ 12" (pdf/furniture.ts):
   *  a heading by what it says, kept as written */
  sceneLabel?: boolean;
  /** set when the page printed a revision mark (an asterisk in the right margin) beside this line */
  revised?: true;
}

export function physLine(
  init: Omit<PhysLine, 'upper' | 'sceneNumbered' | 'text' | 'sceneLabel'> & { text: string; sceneNumbered?: boolean },
): PhysLine {
  const text = normalizeSpaces(init.text).replace(/\s+$/, '');
  const letters = text.replace(/[^A-Za-zÀ-ɏ]/g, '');
  return {
    text,
    x0: init.x0,
    x1: init.x1,
    y: init.y,
    page: init.page,
    sceneNumbered: init.sceneNumbered ?? false,
    upper: letters.length > 0 && letters === letters.toUpperCase(),
  };
}

/** A classified, blank-line-delimited block, ready for emission. */
export interface Element {
  kind: PdfKind;
  text: string;
  page: number;
  /** set when the classifier had to guess. The share of these is one of the quality checks. */
  uncertain: boolean;
  /** on a scene heading: the scene number the production printed, written back as Fountain's #12# */
  number?: string;
  /** where the element's first line and its last line stand: the page, and the height on it (display space) */
  from?: { page: number; y: number };
  to?: { page: number; y: number };
  /** the pages on which a line of this element carries a revision mark */
  marked?: number[];
}

export const element = (kind: PdfKind, text: string, page: number, uncertain = false): Element => ({
  kind,
  text,
  page,
  uncertain,
});

/** Per-document margin geometry, FITTED rather than hardcoded.
 *
 *  A screenplay is laid out on a fixed grid, and measured across a few dozen feature PDFs, the offsets from the
 *  action margin land on +72 / +108 / +158 points with real consistency. But the absolute origin and the scale both
 *  vary, so what is fitted is the origin and the scale, and the rest is derived from the template. */
export interface MarginModel {
  action: number;
  scale: number;
  dialogue: number;
  parenthetical: number;
  character: number;
  confidence: number;
  fittedFrom: string;
}

/** Canonical offsets from the action margin, in points, at scale 1.0. */
export const OFF_DIALOGUE = 72.0;
export const OFF_PAREN = 108.0;
export const OFF_CHARACTER = 158.0;

export function marginModel(init: {
  action: number;
  scale?: number;
  dialogue?: number;
  parenthetical?: number;
  character?: number;
  confidence?: number;
  fittedFrom?: string;
}): MarginModel {
  const scale = init.scale ?? 1.0;
  return {
    action: init.action,
    scale,
    dialogue: init.dialogue || init.action + OFF_DIALOGUE * scale,
    parenthetical: init.parenthetical || init.action + OFF_PAREN * scale,
    character: init.character || init.action + OFF_CHARACTER * scale,
    confidence: init.confidence ?? 0,
    fittedFrom: init.fittedFrom ?? 'template',
  };
}

/** Snap an x position to the closest margin bucket. */
export function nearest(model: MarginModel, x: number): PdfKind {
  const cands: Array<[number, PdfKind]> = [
    [Math.abs(x - model.action), 'action'],
    [Math.abs(x - model.dialogue), 'dialogue'],
    [Math.abs(x - model.parenthetical), 'parenthetical'],
    [Math.abs(x - model.character), 'character'],
  ];
  return cands.reduce((best, c) => (c[0] < best[0] ? c : best))[1];
}

export function describeMargins(m: MarginModel): string {
  return (
    `action=${m.action.toFixed(0)} dialogue=${m.dialogue.toFixed(0)} ` +
    `paren=${m.parenthetical.toFixed(0)} character=${m.character.toFixed(0)} ` +
    `scale=${m.scale.toFixed(2)} (${m.fittedFrom}, conf=${m.confidence.toFixed(2)})`
  );
}

/** The smallest gap the classification relies on. Parentheticals are identified by their brackets before any margin
 *  is consulted, so a parenthetical margin sitting close to the character margin is harmless and is not counted
 *  here. */
export const bucketSeparation = (m: MarginModel): number =>
  Math.min(m.dialogue - m.action, m.character - m.dialogue);

export function median(values: readonly number[], fallback = 0): number {
  if (!values.length) return fallback;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
