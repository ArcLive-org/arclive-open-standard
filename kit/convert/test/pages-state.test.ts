// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE STATE OF A PDF'S PAGES COMES FROM THE PDF. Locked scripts go round a production as PDFs, so a PDF is where page
// labels, A-pages, OMITTED scenes and revision marks matter most. The converter returns them beside the Fountain (its
// layout), and the issuer puts them on the paragraphs (kit/issuer/src/layout.ts), as it takes a Final Draft file's from
// the Final Draft file.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { convert } from '../src/convert.ts';
import { convertPdf } from '../src/pdf.ts';
import { parseFountain } from '../../issuer/src/fountain.ts';
import { applyLayout } from '../../issuer/src/layout.ts';
import { finish } from '../../issuer/src/issue.ts';
import { buildPdf, ACTION, CUE, DIALOGUE, type Placed } from './pdf-builder.ts';

const here = new URL('.', import.meta.url).pathname;
const issuer = { id: 'https://issuer.example', envoy: 'envoy:issuer.example/reading' };

test('a locked page: 12 on page 12, OMITTED 13 on page 12A, 13A on page 12A (the old PDF reader\'s test)', async () => {
  // Two pages make too short a document for `convert` to call its reading good, so the screenplay reading is taken
  // directly, as kit-pages.test.ts does, and its layout put on the Fountain's paragraphs as the issuer does.
  const pdf = await convertPdf(new Uint8Array(readFileSync(here + 'fixtures/production.pdf')));
  const { blocks } = applyLayout(parseFountain(pdf.body).blocks, pdf.layout);
  assert.deepEqual(
    blocks.filter((b) => b.kind === 'scene').map(({ kind, text, number, page, omitted }) => ({ kind, text, number, page, ...(omitted ? { omitted } : {}) })),
    [
      { kind: 'scene', text: 'INT. KITCHEN - NIGHT', number: '12', page: '12' },
      { kind: 'scene', text: 'OMITTED', omitted: true, number: '13', page: '12A' },
      { kind: 'scene', text: 'EXT. BACK PORCH - CONTINUOUS', number: '13A', page: '12A' },
    ],
  );
  // the kitchen runs over the page: it starts on 12 and ends on 12A
  assert.equal(blocks.find((b) => b.number === '12')?.pageTo, '12A');
});

/** Six pages of a locked, revised script: labels 11. to 14. with A-pages, Blue and Pink revision lines, revision marks
 *  in the right margin, scene numbers in both margins, and an omitted scene. The text area runs from 96 to 720 points
 *  down the page (624 points, so one eighth is 78 points, six and a half lines), and the headings stand at eighths. */
function lockedScript(): Placed[][] {
  const page = (label: string, revision: string | null, body: Array<[number, string, (string | null)?]>): Placed[] => {
    const out: Placed[] = [{ x: 500, y: 45, text: `${label}.` }];
    if (revision) out.push({ x: 230, y: 45, text: revision });
    for (const [y, text, number] of body) {
      if (number) {
        out.push({ x: 72, y, text: number }, { x: ACTION, y, text }, { x: 540, y, text: number });
        continue;
      }
      // a line ending with " *" carries a revision mark, printed in the right margin
      const marked = text.endsWith(' *');
      const words = marked ? text.slice(0, -2) : text;
      const x = words.startsWith('@') ? CUE : words.startsWith('>') ? DIALOGUE : ACTION;
      out.push({ x, y, text: words.replace(/^[@>]/, '') });
      if (marked) out.push({ x: 560, y, text: '*' });
    }
    return out;
  };
  /** the rest of a page from `from` down: a paragraph of action and a line of speech, again and again, as a page sets
   *  them, with the page's last line at 708 points so that every page is full */
  const fill = (from: number, tag: string): Array<[number, string]> => {
    const out: Array<[number, string]> = [];
    for (let y = from, n = 1; y + 48 <= 708; y += 72, n++) {
      out.push([y, `The ${tag} stays as it was, beat ${n}, and nobody comes`], [y + 12, 'in or goes out for a while.'], [y + 36, n % 2 ? '@MARA' : '@JONAH'], [y + 48, `>We wait here, ${tag} ${n}.`]);
    }
    const last = out[out.length - 1][0];
    if (last < 708) out.push([708, last === 696 ? '>And then we go.' : `The ${tag} is still.`]);
    return out;
  };
  return [
    page('11', null, [[96, 'INT. HOUSE - DAY', '20'], [120, '@MARA'], [132, '>Is anyone home?'], ...fill(156, 'house')]),
    page('12', null, [[96, 'The house is quiet now.'], [408, 'EXT. GARDEN - DAY', '21'], [432, 'Leaves on the path.'], ...fill(456, 'garden')]),
    page('12A', 'Blue Rev. (10/02/26)', [[96, 'INT. SHED - NIGHT', '22'], [120, 'Mara finds the old radio. *'], [144, '@MARA'], [156, '>It still works. *'], ...fill(180, 'shed')]),
    page('12B', 'Blue Rev. (10/02/26)', [[96, 'OMITTED', '23'], [252, 'EXT. ROAD - NIGHT', '23A'], [276, 'A car waits with its lights off.'], ...fill(300, 'road')]),
    page('13', 'Pink Rev. (10/09/26)', [[96, 'INT. CAR - NIGHT', '24'], [120, 'Mara gets in. *'], [252, 'EXT. FIELD - DAWN', '25'], ...fill(276, 'field')]),
    page('14', null, [[96, 'The sun comes up over the field.'], ...fill(120, 'dawn')]),
  ];
}

test('a locked, revised PDF: scene numbers, page labels from and to, measured lengths, revision sets and marks', async () => {
  const out = await convert(buildPdf(lockedScript()), 'locked.pdf');
  assert.equal(out.refused, undefined);
  assert.ok(out.layout, 'a PDF read as a screenplay comes with its layout');
  // printed scene numbers come through in the Fountain itself, as #20#, and the omitted scene as the page prints it
  assert.match(out.fountain, /^INT\. HOUSE - DAY #20#$/m);
  assert.match(out.fountain, /^\.23 OMITTED 23$/m);
  // no page label or revision line is left as a line of the screenplay
  assert.doesNotMatch(out.fountain, /Rev\.|^12A\.?$/m);

  const laid = applyLayout(parseFountain(out.fountain).blocks, out.layout);
  assert.deepEqual(laid.pagesState, { revisions: [{ id: '1', label: 'Blue Rev.', date: '10/02/26' }, { id: '2', label: 'Pink Rev.', date: '10/09/26' }], current: '2' });
  const atlas = finish({ script: { title: 'Locked', kind: 'short', language: 'en', blocks: laid.blocks, pagesState: laid.pagesState }, issuer }, ['']).atlas;
  assert.deepEqual(atlas.work.script.pages_state, laid.pagesState);
  const scenes = atlas.world.scenes.map((s) => ({ n: s.scene_number, pages: s.pages, length: s.length, revision: s.revision, ...(s.omitted ? { omitted: true } : {}) }));
  assert.deepEqual(scenes, [
    // a full page (8 eighths) and 312 points of page 12 (4 eighths)
    { n: '20', pages: { from: '11', to: '12' }, length: { eighths: 12, by: 'layout' }, revision: undefined },
    // from 408 points down page 12 to its foot (4 eighths)
    { n: '21', pages: { from: '12', to: '12' }, length: { eighths: 4, by: 'layout' }, revision: undefined },
    { n: '22', pages: { from: '12A', to: '12A' }, length: { eighths: 8, by: 'layout' }, revision: '1' },
    { n: '23', pages: { from: '12B', to: '12B' }, length: undefined, revision: undefined, omitted: true },
    { n: '23A', pages: { from: '12B', to: '12B' }, length: { eighths: 6, by: 'layout' }, revision: undefined },
    { n: '24', pages: { from: '13', to: '13' }, length: { eighths: 2, by: 'layout' }, revision: '2' },
    // the rest of page 13 (6 eighths) and the whole of page 14, which ends one line below its last line (8 eighths)
    { n: '25', pages: { from: '13', to: '14' }, length: { eighths: 14, by: 'layout' }, revision: undefined },
  ]);
  // the marks are on the paragraphs the page marked, and on nothing else
  const shed = atlas.world.scenes[2];
  assert.deepEqual(shed.block_revisions, [null, '1', null, '1', ...new Array(shed.blocks.length - 4).fill(null)]);
});

test('a short PDF is brought in as its paragraphs, and the note says it was too short to judge and to check it', async () => {
  const out = await convert(new Uint8Array(readFileSync(here + 'fixtures/production.pdf')), 'production.pdf');
  assert.equal(out.refused, undefined);
  assert.equal(out.notes?.[0], 'the file is too short to judge its layout, so each paragraph comes in as it is. Check the result');
  // brought in as paragraphs, it has no layout to take the state of the pages from
  assert.equal(out.layout, undefined);
});
