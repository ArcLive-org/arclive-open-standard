// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The units a count or a span is made of (ARCLIVE 0.2.0 draft, 5.3 and 5.12). Fingerprints never use these: they hash
// the words of 3.4 as written, so recipe 1 is unchanged.
//
// A word is a run of letters and digits between spaces. Thai, Lao, Khmer, Myanmar, Chinese and Japanese are written
// without spaces between words, so there a "word" would be a whole phrase. In those scripts each user-perceived
// character, one extended grapheme cluster by Unicode's text segmentation rules (UAX #29), is one unit: a letter with
// its marks, such as Thai "ที่", is one unit, not three. A Khmer or Myanmar letter written under the letter before it
// (after U+17D2 or U+1039) is part of that letter's unit. Unicode has said so only since version 17, so the rule is
// applied here as well, and the count is the same whichever version the runtime carries.
//
// Text that mixes scripts follows one rule: inside a run between spaces, each character of an unspaced script is its own
// unit, and each unbroken stretch of other letters and digits is one unit. So "iPhone的价格" is four units: iphone, 的,
// 价, 格. A count or a span says which units it used: `words` when every unit was a word, `letters` when every unit was
// a character of an unspaced script, and `mixed` when it used both.

import { wordsOf } from './hash.ts';

/** The scripts written without spaces between words. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

export type UnitKind = 'words' | 'letters' | 'mixed';

export interface Unit {
  /** the unit's text, as found in the text it was cut from */
  text: string;
  /** where it starts and ends in that text, in UTF-16 code units, end not included */
  start: number;
  end: number;
  /** a character of an unspaced script, or a word */
  letter: boolean;
}

/** a letter that ends in the sign that puts the next letter under it */
const JOINS_NEXT = /[\u17d2\u1039][\p{M}\u200d]*$/u;

const graphemes = new Intl.Segmenter('und', { granularity: 'grapheme' });

/** The units of a text, in order. Anything that is not a letter, a mark or a digit separates units and is never part
 *  of one. Text reduced by 3.4 (`wordsOf`) has only spaces between its words. */
export function unitsIn(text: string): Unit[] {
  const out: Unit[] = [];
  let word: Unit | null = null;
  const close = () => {
    if (word) out.push(word);
    word = null;
  };
  for (const { segment, index } of graphemes.segment(text)) {
    const end = index + segment.length;
    if (!/[\p{L}\p{M}\p{N}]/u.test(segment)) {
      close();
      continue;
    }
    if (UNSPACED.test(segment)) {
      close();
      const before = out.at(-1);
      if (before?.letter && before.end === index && JOINS_NEXT.test(before.text) && /^\p{L}/u.test(segment)) {
        before.text += segment;
        before.end = end;
        continue;
      }
      out.push({ text: segment, start: index, end, letter: true });
      continue;
    }
    if (word) {
      word.text += segment;
      word.end = end;
    } else word = { text: segment, start: index, end, letter: false };
  }
  close();
  return out;
}

/** The units of a block's words as 3.4 reduces them: what a citation's `words` span counts. */
export function reducedUnits(text: string): { reduced: string; units: Unit[] } {
  const reduced = wordsOf(text);
  return { reduced, units: unitsIn(reduced) };
}

/** Which units a set of units is made of. Null for none. */
export function kindOf(units: readonly Unit[]): UnitKind | null {
  if (!units.length) return null;
  const letters = units.filter((u) => u.letter).length;
  return letters === 0 ? 'words' : letters === units.length ? 'letters' : 'mixed';
}

/** The span of a quote among a block's units, [from, to] counted from 1, the first place it stands; null when it is not
 *  there. Both are compared as 3.4 reduces them. */
export function spanIn(block: readonly Unit[], quote: string): [number, number] | null {
  const q = unitsIn(wordsOf(quote)).map((u) => u.text);
  if (!q.length) return null;
  outer: for (let i = 0; i + q.length <= block.length; i++) {
    for (let j = 0; j < q.length; j++) if (block[i + j].text !== q[j]) continue outer;
    return [i + 1, i + q.length];
  }
  return null;
}

/** The words of a span, cut from the reduced text so that letters of an unspaced script come back without spaces
 *  between them. Null when the span runs past the block. */
export function textOfSpan(reduced: string, units: readonly Unit[], [from, to]: [number, number]): string | null {
  if (from < 1 || to < from || to > units.length) return null;
  return reduced.slice(units[from - 1].start, units[to - 1].end);
}

/** A production count (5.12 `word_count`): a run between spaces that holds a letter or a digit is one word, as before,
 *  except that inside such a run each character of an unspaced script is one unit and each stretch of other letters
 *  and digits is one. "it's" stays one word; a dash standing alone is none. */
export function countUnits(text: string): { n: number; letters: number } {
  let n = 0;
  let letters = 0;
  for (const run of text.normalize('NFKC').match(/\S+/g) ?? []) {
    if (!/[\p{L}\p{N}]/u.test(run)) continue;
    if (!UNSPACED.test(run)) {
      n++;
      continue;
    }
    // the apostrophe and the like join a word in the ordinary count, so read the run with them taken out
    const units = unitsIn(run.replace(/['\u2019\u02bc-]/g, ''));
    n += units.length;
    letters += units.filter((u) => u.letter).length;
  }
  return { n, letters };
}
