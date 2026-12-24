// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Units for spans and counts (5.2, 5.12): a word, or one character of a script written without spaces. All script text
// here is invented for the test.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseFountain } from '../src/fountain.ts';
import { blockKindOf, blockPrint } from '../src/hash.ts';
import { finish } from '../src/issue.ts';
import { countUnits, kindOf, reducedUnits, spanIn, textOfSpan } from '../src/units.ts';

const units = (t: string) => reducedUnits(t).units.map((u) => u.text);

test('a script with spaces between words: one word is one unit, as before', () => {
  assert.deepEqual(units('Mara checks the straps.'), ['mara', 'checks', 'the', 'straps']);
  assert.equal(kindOf(reducedUnits('Mara checks the straps.').units), 'words');
  // the production count: "it's" is one word, a dash standing alone is none
  assert.deepEqual(countUnits("It's a dash \u2014 here"), { n: 4, letters: 0 });
});

test('Thai: each character with its marks is one unit, one grapheme cluster each', () => {
  // "he walked to the market": four words, no spaces
  assert.deepEqual(units('เขาเดินไปที่ตลาด'), ['เ', 'ข', 'า', 'เ', 'ดิ', 'น', 'ไ', 'ป', 'ที่', 'ต', 'ล', 'า', 'ด']);
  assert.equal(kindOf(reducedUnits('เขาเดินไปที่ตลาด').units), 'letters');
  assert.deepEqual(countUnits('เขาเดินไปที่ตลาด'), { n: 13, letters: 13 });
  // a consonant with a vowel above and a tone mark is one unit, not three
  assert.deepEqual(units('ที่'), ['ที่']);
});

test('Japanese, Chinese and Khmer are counted the same way', () => {
  assert.deepEqual(units('彼は市場へ行った'), ['彼', 'は', '市', '場', 'へ', '行', 'っ', 'た']);
  assert.deepEqual(units('她走进市场'), ['她', '走', '进', '市', '场']);
  // a Khmer or Myanmar letter written under another is part of its unit, whichever version of Unicode the runtime carries
  assert.deepEqual(units('ឆ្កែ'), ['ឆ្កែ']);
  assert.deepEqual(units('ស្ត្រី'), ['ស្ត្រី']);
  assert.equal(units('မန္တလေး').length, 4);
  // the sign at the end of a run joins nothing across a space
  assert.equal(units('ក្ ក').length, 2);
});

test('mixed scripts: each unspaced character is a unit, each stretch of other letters and digits is one', () => {
  assert.deepEqual(units('iPhone的价格'), ['iphone', '的', '价', '格']);
  assert.equal(kindOf(reducedUnits('iPhone的价格').units), 'mixed');
  assert.deepEqual(units('ห้อง 12ก'), ['ห้', 'อ', 'ง', '12', 'ก']);
  assert.deepEqual(countUnits('Room 12 ห้อง'), { n: 5, letters: 3 });
  // a span of only the Latin part counts words; one that takes in a Han character is mixed
  const block = reducedUnits('She buys the iPhone的价格 today');
  const words = spanIn(block.units, 'buys the')!;
  assert.deepEqual(words, [2, 3]);
  assert.equal(kindOf(block.units.slice(words[0] - 1, words[1])), 'words');
  const mixed = spanIn(block.units, 'iPhone的价格')!;
  assert.deepEqual(mixed, [4, 7]);
  assert.equal(kindOf(block.units.slice(mixed[0] - 1, mixed[1])), 'mixed');
});

test('a span gives its words back without spaces between unspaced characters', () => {
  const block = reducedUnits('มาลี ถือกระเป๋าสีแดง');
  const span = spanIn(block.units, 'ถือกระเป๋าสีแดง')!;
  assert.equal(textOfSpan(block.reduced, block.units, span), 'ถือกระเป๋าสีแดง');
  // a span inside a run: possible in units, never in words
  const inside = spanIn(block.units, 'กระเป๋า')!;
  assert.equal(textOfSpan(block.reduced, block.units, inside), 'กระเป๋า');
  assert.equal(textOfSpan(block.reduced, block.units, [1, block.units.length + 1]), null);
});

test('an Atlas of a Thai script says which units its counts and spans used', () => {
  const blocks = parseFountain('INT. ตลาด - DAY\n\nมาลี เดินไปที่ตลาด ถือ กระเป๋าสีแดง\n').blocks;
  const script = { title: 'Market', kind: 'short' as const, language: 'th', blocks };
  const issuer = { id: 'https://issuer.example', envoy: 'envoy:issuer.example/reading' };
  const reading = ['E character c1 "มาลี"', 'E thing bag "กระเป๋าสีแดง"', 'F bag held_by is=c1 at=2 q="ถือ กระเป๋าสีแดง"'].join('\n');
  const made = finish({ script, issuer }, [reading]);
  // names and quotes still hold by whole words between spaces (3.4), so this line has spaces between its phrases
  const scene = made.atlas.world.scenes[0] as { word_count?: { action: number; dialogue: number; unit?: string } };
  assert.equal(scene.word_count?.unit, 'letters');
  assert.equal(scene.word_count?.action, countUnits('มาลี เดินไปที่ตลาด ถือ กระเป๋าสีแดง').n);
  // without quotes: the span counts letters and says so, and the quote comes back from the pages and the salt
  const bare = finish({ script, issuer, quotes: false }, [reading]);
  const fact = bare.atlas.world.elements.flatMap((e) => e.facts).find((f) => f.attribute === 'held_by');
  assert.ok(fact, 'the held_by fact is kept');
  assert.equal(fact!.cite.unit, 'letters');
  const salt = JSON.parse(bare.key).salt as string;
  const b = blocks.find((x) => blockPrint(blockKindOf(x), x.text, salt) === bare.atlas.world.scenes[0].blocks[fact!.cite.line - 1])!;
  const r = reducedUnits(b.text);
  assert.equal(textOfSpan(r.reduced, r.units, fact!.cite.words!), 'ถือ กระเป๋าสีแดง');
});
