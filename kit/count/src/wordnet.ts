// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE MAIN NOUN TYPE OF A WORD, from Princeton WordNet 3.0 (wordnet-data.ts, made by tools/make-wordnet.py; WordNet's
// own license is in that file). The count uses it twice: to give a thing a kind when no word list does (a made thing is
// a thing, a person is a person, a group is a group), and to leave out what is not a thing at all (an act, a feeling, a
// quantity, an event...). A word with two lives keeps its made-thing sense: "case" is first an event in WordNet, and
// also a container, so it is never left out for its type.

import { ALSO_MADE, FIRST, SORTS, THE_REST } from './wordnet-data.ts';

let type: Map<string, string> | null = null;
let made: Set<string> | null = null;
let rest: Set<string> | null = null;

/** the type of the word's first sense: act, artifact, person, group, quantity... or undefined */
export function nounType(word: string): string | undefined {
  if (!type) {
    type = new Map();
    for (const [t, words] of Object.entries(FIRST)) for (const w of words.split(' ')) type.set(w, t);
  }
  const w = word.toLowerCase();
  return type.get(w) ?? (w.endsWith('s') ? type.get(w.slice(0, -1)) : undefined);
}

/** the types that name no thing a person can see, hold, wear, enter or ride */
export const ABSTRACT = new Set(['act', 'attribute', 'cognition', 'event', 'feeling', 'motive', 'phenomenon', 'process', 'quantity', 'relation', 'shape', 'state', 'time']);

/** one of the word's other senses is a thing: a made thing, a food, a substance or a natural object ("pop", "bourbon") */
export function alsoThing(word: string): boolean {
  if (!made) made = new Set(ALSO_MADE.split(' '));
  const w = word.toLowerCase();
  return made.has(w) || (w.endsWith('s') && made.has(w.slice(0, -1)));
}

let sorts: Map<string, string> | null = null;
/** the sort of thing it is, of the sorts that are listed when named once: clothing, document, money, furniture, container, instrument, weapon, cloth, part of a building, plant */
export function sortOf(word: string): string | undefined {
  if (!sorts) {
    sorts = new Map();
    for (const [s, words] of Object.entries(SORTS)) for (const w of words.split(' ')) sorts.set(w, s);
  }
  const w = word.toLowerCase();
  return sorts.get(w) ?? (w.endsWith('s') ? sorts.get(w.slice(0, -1)) : undefined);
}

/** the dictionary has the word, of any type */
export function inDictionary(word: string): boolean {
  if (!rest) rest = new Set(THE_REST.split(' '));
  const w = word.toLowerCase();
  return !!nounType(w) || alsoThing(w) || rest.has(w) || (w.endsWith('s') && rest.has(w.slice(0, -1)));
}

/** the word's first sense is abstract, and none of its senses is a thing */
export function abstractWord(word: string): boolean {
  if (!made) made = new Set(ALSO_MADE.split(' '));
  const t = nounType(word);
  return !!t && ABSTRACT.has(t) && !made.has(word.toLowerCase());
}
