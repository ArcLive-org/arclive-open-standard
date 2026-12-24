// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../src/score.ts';

const atlas = {
  world: {
    elements: [
      { id: 'el:1', kind: 'character', names: ['MARA', 'MARA OKAFOR'] },
      { id: 'el:2', kind: 'thing', names: ['the old lantern'] },
      { id: 'el:3', kind: 'thing', names: ['a lantern'] },
      { id: 'el:4', kind: 'thing', names: ['a nail'] },
    ],
    scenes: [
      { told_order: 1, elements: [{ element: 'el:1' }, { element: 'el:2' }, { element: 'el:4' }] },
      { told_order: 2, elements: [{ element: 'el:1' }, { element: 'el:3' }] },
    ],
  },
};
const key = {
  elements: [
    { kind: 'character', names: ['Mara Okafor'], scenes: [1, 2] },
    { kind: 'thing', names: ['the lantern', 'the old lantern'], scenes: [1, 2] },
    { kind: 'clothing', names: ['scrubs'], scenes: [1] },
  ],
};

test('found, wrong and twice, by kind, and placements', () => {
  const s = score(atlas, key);
  assert.deepEqual(s.elements, { key: 3, listed: 4, found: 2, wrong: 1, twice: 1 });
  assert.deepEqual(s.byKind.thing, { key: 1, found: 1, wrong: 1, twice: 1 });
  assert.deepEqual(s.byKind.clothing, { key: 1, found: 0, wrong: 0, twice: 0 });
  assert.deepEqual(s.unmatched, [{ kind: 'thing', names: ['a nail'] }]);
  assert.deepEqual(s.missed, [{ kind: 'clothing', names: ['scrubs'] }]);
  assert.deepEqual(s.placements, { key: 5, found: 4, onlyInAtlas: 0 });
});
