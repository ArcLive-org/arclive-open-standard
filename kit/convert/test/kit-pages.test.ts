// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE CONVERTER UNDER THE KIT'S OWN PAGE RULES. A PDF goes through the converter into Fountain, and the Fountain
// through the kit's reader (kit/issuer/src/fountain.ts), as the issuer reads it. The two fixtures are the kit's own
// invented scripts: Night Shift, printed from its Fountain file, and a locked page written by make-production.py.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { convert } from '../src/convert.ts';
import { convertPdf } from '../src/pdf.ts';
import { parseFountain } from '../../issuer/src/fountain.ts';
import { blockKindOf, blockPrint, wordsOf } from '../../issuer/src/hash.ts';

const here = new URL('.', import.meta.url).pathname;
const fixture = (name: string) => new Uint8Array(readFileSync(here + 'fixtures/' + name));
const salt = '00'.repeat(32);
const prints = (blocks: Array<{ kind: string; text: string }>) =>
  blocks.filter((b) => wordsOf(b.text)).map((b) => blockPrint(blockKindOf(b as never), b.text, salt));

test('the format test: Night Shift as a PDF gives the same paragraphs, kinds and fingerprints as its Fountain file', async () => {
  const fountain = parseFountain(readFileSync(here + '../../issuer/test/fixtures/night-shift.fountain', 'utf8'));
  const out = await convert(fixture('night-shift.pdf'), 'night-shift.pdf');
  assert.equal(out.refused, undefined);
  assert.match(out.notes?.[0] ?? '', /^read as a screenplay: good/);
  const read = parseFountain(out.fountain);
  assert.deepEqual(read.blocks.map((b) => b.kind), fountain.blocks.filter((b) => wordsOf(b.text)).map((b) => b.kind));
  assert.deepEqual(prints(read.blocks), prints(fountain.blocks));
});

test('a locked page: printed scene numbers, an omitted scene, and a speech across the page', async () => {
  // Two pages make too short a document for the converter to call its reading good (fewer than 12 paragraphs), so
  // `convert` brings these in as plain paragraphs; the screenplay reading is checked here directly.
  const pdf = await convertPdf(fixture('production.pdf'));
  const { blocks } = parseFountain(pdf.body);
  assert.deepEqual(
    blocks.filter((b) => b.kind === 'scene'),
    [
      { kind: 'scene', text: 'INT. KITCHEN - NIGHT', number: '12' },
      { kind: 'scene', text: 'OMITTED', omitted: true, number: '13' },
      { kind: 'scene', text: 'EXT. BACK PORCH - CONTINUOUS', number: '13A' },
    ],
    'scene numbers as Fountain writes them (#12#), and the omitted scene as the page prints it',
  );
  // the page labels 12. and 12A. are layout, and Fountain has no place for them
  assert.ok(!blocks.some((b) => /^12A?\.$/.test(b.text)), 'no page label is kept as a line');
  // (MORE), (CONTINUED), CONTINUED: and the repeated name with (CONT'D) are layout, and the speech is one paragraph
  const speech = blocks.filter((b) => b.kind === 'dialogue');
  assert.equal(speech.length, 1);
  assert.match(speech[0].text, /right about that\. You were wrong about everything else\.$/);
  assert.equal(blocks.filter((b) => b.kind === 'character').length, 1);
  assert.ok(!blocks.some((b) => /continued|more/i.test(b.text)), 'no layout words are kept');
  // a parenthetical, a transition, and action wrapped over two lines joined into one paragraph
  assert.deepEqual(blocks.find((b) => b.kind === 'parenthetical'), { kind: 'parenthetical', text: '(quietly)' });
  assert.deepEqual(blocks.at(-1), { kind: 'transition', text: 'CUT TO:' });
  assert.ok(blocks.some((b) => b.kind === 'action' && b.text === 'Mara pours two cups of coffee and sets one in front of the empty chair.'));
});
