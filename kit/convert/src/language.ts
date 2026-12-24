// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// WHICH ALPHABET A SCRIPT IS WRITTEN IN, AND ITS WORDS WHERE THE WRITING HAS NO SPACES.
//
// Pure: text in, a count or a list out. No model, no network, and no word list of any language but the short English
// one below. Everything here leaves text with no Thai in it exactly as the caller had it, so an English screenplay
// reads the same whether or not this file is consulted.

/** The alphabets told apart. `other` is a letter of none of these. */
export type Alphabet =
  | 'latin'
  | 'thai'
  | 'cyrillic'
  | 'greek'
  | 'arabic'
  | 'hebrew'
  | 'devanagari'
  | 'han'
  | 'kana'
  | 'hangul'
  | 'other';

const ALPHABETS: ReadonlyArray<[Alphabet, RegExp]> = [
  ['latin', /\p{Script=Latin}/u],
  ['thai', /\p{Script=Thai}/u],
  ['cyrillic', /\p{Script=Cyrillic}/u],
  ['greek', /\p{Script=Greek}/u],
  ['arabic', /\p{Script=Arabic}/u],
  ['hebrew', /\p{Script=Hebrew}/u],
  ['devanagari', /\p{Script=Devanagari}/u],
  ['han', /\p{Script=Han}/u],
  ['kana', /[\p{Script=Hiragana}\p{Script=Katakana}]/u],
  ['hangul', /\p{Script=Hangul}/u],
];

const LETTER = /\p{L}/u;

/** The alphabet one letter belongs to, or null for anything that is not a letter. */
export function alphabetOf(ch: string): Alphabet | null {
  if (!LETTER.test(ch)) return null;
  // the common case first, without the table
  const code = ch.codePointAt(0) ?? 0;
  if (code < 0x250) return 'latin';
  if (code >= 0x0e00 && code <= 0x0e7f) return 'thai';
  for (const [name, re] of ALPHABETS) if (re.test(ch)) return name;
  return 'other';
}

/** How many letters of each alphabet a text holds. Marks, digits, spaces and punctuation are not letters. */
export function alphabetCounts(text: string): Map<Alphabet, number> {
  const out = new Map<Alphabet, number>();
  for (const ch of text) {
    const a = alphabetOf(ch);
    if (a) out.set(a, (out.get(a) ?? 0) + 1);
  }
  return out;
}

/** The alphabet most of a text's letters are in, and its share of them. Null for a text with no letters. */
export function dominantAlphabet(text: string): { alphabet: Alphabet; share: number } | null {
  const counts = alphabetCounts(text);
  let total = 0;
  let best: [Alphabet, number] | null = null;
  for (const entry of counts) {
    total += entry[1];
    if (!best || entry[1] > best[1]) best = entry;
  }
  return best && total ? { alphabet: best[0], share: best[1] / total } : null;
}

/** THE ALPHABETS THE CONVERTER READS: the Latin alphabet, whatever the language, and Thai. A PDF mostly in another
 *  alphabet is refused with a sentence that says so (pdf.ts). */
export const READABLE_ALPHABETS: ReadonlySet<Alphabet> = new Set<Alphabet>(['latin', 'thai']);

/** A language as a standard language code (BCP 47). `und` is the standard's own code for "not determined": a script
 *  in the Latin alphabet that does not read as English. */
export type ScriptLanguage = 'en' | 'th' | 'und';

// The commonest English words. A screenplay in English is about a third these; one in Spanish or French has almost
// none of them. Used only to tell "English" from "Latin alphabet, some other language", never to judge a script.
const ENGLISH = new Set(
  ('the and of to a in is it you that he she was for on are with as his her they at be this have from or one had by ' +
    'but not what all were we when your can said there an each which do how their if will up other about out then ' +
    'them these so some would into has him her its who now my me i no')
    .split(' '),
);

/** WHAT LANGUAGE A SCRIPT IS IN, from which alphabet most of its letters are in. Thai letters in the majority is Thai,
 *  whatever English its scene headings and transitions are written in. Latin letters in the majority is English when
 *  the commonest English words are a fair share of its words, and undetermined when they are not. */
export function languageOf(text: string): ScriptLanguage {
  const top = dominantAlphabet(text);
  if (!top) return 'und';
  if (top.alphabet === 'thai') return 'th';
  if (top.alphabet !== 'latin') return 'und';
  const tokens = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (tokens.length < 20) return tokens.some((t) => ENGLISH.has(t)) ? 'en' : 'und';
  const english = tokens.filter((t) => ENGLISH.has(t)).length;
  return english / tokens.length >= 0.12 ? 'en' : 'und';
}

const THAI = /[\u0E00-\u0E7F]/;

/** Whether a text holds any Thai at all. The cheap test every caller makes before doing anything new. */
export const hasThai = (text: string): boolean => THAI.test(text);

let segmenter: Intl.Segmenter | null | undefined;
function thaiSegmenter(): Intl.Segmenter | null {
  if (segmenter === undefined) {
    try {
      segmenter = new Intl.Segmenter('th', { granularity: 'word' });
    } catch {
      segmenter = null;
    }
  }
  return segmenter;
}

/** THE THAI WORDS OF A TEXT, in order. Thai is written without spaces between words, so splitting on spaces gives
 *  phrases; the words come from the dictionary the runtime carries (Intl.Segmenter). Empty for a text with no Thai,
 *  which is what lets a caller add these to the words it already finds and change nothing for English. */
export function thaiWords(text: string): string[] {
  if (!hasThai(text)) return [];
  const seg = thaiSegmenter();
  const out: string[] = [];
  for (const stretch of text.match(/[\u0E00-\u0E7F]+/g) ?? []) {
    if (!seg) {
      out.push(stretch);
      continue;
    }
    for (const part of seg.segment(stretch)) if (part.isWordLike) out.push(part.segment);
  }
  return out;
}

/** HOW MANY WORDS A LINE HOLDS. With no Thai in it, the pieces between spaces. With Thai, the Thai words plus the
 *  pieces between spaces that are not Thai ("Scene", "EXT.", "CUT TO:"). */
export function countWords(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  if (!hasThai(t)) return t.split(/\s+/).length;
  const rest = t.replace(/[\u0E00-\u0E7F]+/g, ' ').trim();
  return thaiWords(t).length + (rest ? rest.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0);
}

/** Whether a text has a letter that comes in capitals and small letters. Thai has none, so "is it in capitals?" has no
 *  answer for a Thai name, and a name is told by where it stands on the page (pdf/classify.ts). */
export const hasCasedLetter = (text: string): boolean => /[\p{Lu}\p{Ll}\p{Lt}]/u.test(text);
