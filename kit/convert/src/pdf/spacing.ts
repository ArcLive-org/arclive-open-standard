// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// SPACES THE PDF NEVER HAD: "wonde red", "tonigh t", and a cue printed as "MAR A", which would put a second Mara in the
// list of characters.
//
// WHERE THEY COME FROM. Final Draft's PDF export nudges a glyph now and then with a small kerning offset inside a
// word. pdf.js reads any offset of about 0.13 em or more as a word break and writes a space into the text it hands
// back, but the space takes up no room on the page, because there was never a space there. Measured against pdf.js
// with a hand-built PDF: an offset of -130 gives "wonde red" in a run 0.78 of a character short; an offset of -600, a
// full character, gives a real space and a run that is exactly as long as its letters.
//
// SO THE PAGE SAYS HOW MANY, AND THE SCREENPLAY SAYS WHICH. A screenplay is set in a monospaced face (a feature
// exported by Final Draft measured 6.999 to 7.005 points a character across 4,000 runs), so a run's width divided by
// the pitch is how many characters it really holds. Where the text has one more than that, one of its spaces is not on
// the page. Which one is read from the screenplay's own words: a space whose two halves join into a word the same
// screenplay uses somewhere else, unbroken. A cue spoken 200 times vouches for its own split. No dictionary ships with
// this: a writer's names and invented words are in the screenplay and in no dictionary.
//
// NEVER A GUESS. A run short by a character, with no space whose halves the screenplay recognizes, is left exactly as
// it came off the page and counted, and the count goes in the conversion's report. A wrong join ("to get her" into
// "together") is worse than a visible split, because a writer will see the split and fix it and will not see the join.
//
// ONLY ON A MONOSPACED DOCUMENT. On a proportional face the width of a run says nothing exact about how many
// characters it holds, so nothing here runs unless the document's pitch is steady.

import { median } from './model.ts';

/** One run of text as pdf.js placed it, with the size it was set at. */
export interface SpacedRun {
  text: string;
  width: number;
  /** font size in points, from the run's matrix */
  size: number;
}

/** The document's character pitch at its commonest size, or null when the face is not monospaced. Read off long runs
 *  only: a run of three characters rounds too coarsely to vote. */
export function monospacePitch(runs: readonly SpacedRun[]): { pitch: number; size: number } | null {
  const long = runs.filter((r) => r.text.length > 20 && r.width > 0 && r.size > 0);
  if (long.length < 20) return null;
  const size = median(long.map((r) => r.size), 12);
  const perPoint = long.map((r) => r.width / r.text.length / r.size).sort((a, b) => a - b);
  const mid = perPoint[perPoint.length >> 1];
  const p5 = perPoint[Math.floor(perPoint.length * 0.05)];
  const p95 = perPoint[Math.floor(perPoint.length * 0.95)];
  // Courier holds within a tenth of a percent. A proportional face spreads by tens of percent.
  if (!(mid > 0) || (p95 - p5) / mid > 0.02) return null;
  return { pitch: mid * size, size };
}

/** How many spaces in this run take up no room on the page. */
export function missingWidth(run: SpacedRun, pitchPerPoint: number): number {
  if (!run.text.includes(' ') || !(run.width > 0)) return 0;
  const holds = run.width / (pitchPerPoint * run.size);
  const extra = run.text.length - holds;
  // Half a character is the line: the offsets pdf.js splits on leave a run 0.5 to 0.8 short, and a run the writer
  // typed measures within a fifth of a character of its letters.
  return extra >= 0.5 ? Math.max(1, Math.round(extra)) : 0;
}

/** A word as it is looked up: lower case, curly apostrophes straightened, punctuation off the ends, and a possessive
 *  reduced to its name so "Carter's" finds CARTER. */
export function wordKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .replace(/'s$/, '');
}

/** Every word the screenplay uses where the page is whole, with how often. Built from runs that are NOT short, so a
 *  broken word cannot vouch for its own halves. */
export function vocabulary(texts: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of texts) {
    for (const w of t.split(/\s+/)) {
      const k = wordKey(w);
      if (k.length > 1) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return counts;
}

/** Punctuation that never follows a space in a screenplay's prose. "Ian ." is "Ian." */
const CLINGS = /^[.,;:!?\u2019\u201D)\]]+$/;

export interface RunRepair {
  text: string;
  /** spaces taken out */
  joined: number;
  /** spaces the page says are not there, that nothing in the screenplay could place */
  unresolved: number;
}

/** Take out the spaces the page says are not there, where the screenplay says which they are. */
export function repairRun(text: string, missing: number, vocab: ReadonlyMap<string, number>): RunRepair {
  if (missing <= 0) return { text, joined: 0, unresolved: 0 };
  const parts = text.split(' ');
  // One candidate per space: the index of the space, and what joining there would make.
  const candidates: Array<{ at: number; score: number }> = [];
  for (let i = 0; i < parts.length - 1; i++) {
    const left = parts[i];
    const right = parts[i + 1];
    if (!left || !right) continue; // a double space is typed, not invented
    if (CLINGS.test(right)) {
      candidates.push({ at: i, score: Number.MAX_SAFE_INTEGER });
      continue;
    }
    // A HALF WITH NO LETTER IN IT IS NOT HALF A WORD. The dash in "(MOVING) - LATER" looks up as nothing, so
    // "-LATER" would find LATER and a scene heading would lose its separator.
    if (!/[\p{L}\p{N}]/u.test(left) || !/[\p{L}\p{N}]/u.test(right)) continue;
    const joinedKey = wordKey(left + right);
    const seen = vocab.get(joinedKey) ?? 0;
    if (!seen) continue;
    // Where both halves are words in their own right and the join is rarer than either, the split may be the
    // writer's ("to get her"). Only a join the screenplay uses more than it uses the halves is taken.
    const l = vocab.get(wordKey(left)) ?? 0;
    const r = vocab.get(wordKey(right)) ?? 0;
    if (l && r && seen < Math.min(l, r)) continue;
    candidates.push({ at: i, score: seen });
  }
  candidates.sort((a, b) => b.score - a.score);
  const chosen = new Set(candidates.slice(0, missing).map((c) => c.at));
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    out += parts[i];
    if (i < parts.length - 1 && !chosen.has(i)) out += ' ';
  }
  return { text: out, joined: chosen.size, unresolved: missing - chosen.size };
}
