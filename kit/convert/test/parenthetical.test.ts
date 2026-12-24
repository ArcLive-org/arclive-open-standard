// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// NO CHARACTER IS ADDED THAT IS NOT ON THE PAGE. A line of dialogue that opens with a note in parentheses and goes on
// past it, "(laughing) That is so weird...", once came back as a parenthetical with a closing parenthesis the page
// never had. Fountain's rule is that a parenthetical is a line wholly in parentheses; anything else under a cue is a
// line of the speech. This converter follows that rule, so the line stays dialogue, word for word.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { convertPdf } from '../src/pdf.ts';
import { parseFountain } from '../src/fountain-read.ts';
import { buildPdf, CUE, DIALOGUE, PAREN, screenplay } from './pdf-builder.ts';

const LAUGHING = "(laughing) That is so weird, I was just thinking";
const LAUGHING_2 = 'the same thing about you.';

function withSpeech(lines: Array<[number, string]>): Uint8Array {
  return buildPdf(
    screenplay((_, put) => {
      put(CUE, 'TOMAS', 12);
      lines.forEach(([x, text], i) => put(x, text, i === lines.length - 1 ? 24 : 12));
    }),
  );
}

test('a speech that opens with a note in parentheses stays a line of the speech, with nothing added', async () => {
  const result = await convertPdf(withSpeech([[DIALOGUE, LAUGHING], [DIALOGUE, LAUGHING_2]]));
  const words = `${LAUGHING} ${LAUGHING_2}`;
  assert.ok(result.body.includes(words), `the words as the page has them:\n${result.body.slice(0, 600)}`);
  assert.ok(!result.body.includes(`${LAUGHING_2})`), 'no closing parenthesis the page did not have');
  const blocks = parseFountain(result.body).blocks;
  const at = blocks.find((b) => b.text === words);
  assert.equal(at?.kind, 'dialogue');
  assert.equal(blocks[blocks.indexOf(at!) - 1].text, 'TOMAS');
});

test('the same line on one line, at the parenthetical margin, is still dialogue and gains nothing', async () => {
  const line = "(laughing) That is so weird.";
  const result = await convertPdf(withSpeech([[PAREN, line]]));
  assert.ok(result.body.split('\n').includes(line), result.body.slice(0, 600));
  assert.ok(!result.body.includes(`${line})`));
  const blocks = parseFountain(result.body).blocks;
  assert.equal(blocks.find((b) => b.text === line)?.kind, 'dialogue');
});

test('a parenthetical the page wrapped over two lines is still one parenthetical', async () => {
  const result = await convertPdf(withSpeech([[PAREN, '(looking at the door, then'], [PAREN, 'back at her)'], [DIALOGUE, 'Fine.']]));
  const blocks = parseFountain(result.body).blocks;
  const paren = blocks.find((b) => b.text.startsWith('(looking'));
  assert.deepEqual(paren, { kind: 'parenthetical', text: '(looking at the door, then back at her)' });
  assert.equal(blocks[blocks.indexOf(paren!) + 1].text, 'Fine.');
});

test('a parenthetical that never closes is left as the page has it', async () => {
  const result = await convertPdf(withSpeech([[PAREN, '(beat'], [DIALOGUE, 'Fine.']]));
  assert.ok(!/\(beat\)/.test(result.body), 'no closing parenthesis added');
  assert.ok(result.body.includes('(beat'));
});
