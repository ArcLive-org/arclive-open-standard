// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The demands list: a reading of its own, added in its own namespace, checked against the pages.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseFountain } from '../issuer/src/fountain.ts';
import { documentPrint } from '../issuer/src/hash.ts';
import { finish } from '../issuer/src/issue.ts';
import { DEMANDS_NAMESPACE, addDemands, buildDemandsPrompt } from './demands.ts';

const here = new URL('.', import.meta.url).pathname;
const read = (p: string) => readFileSync(here + p, 'utf8');
const blocks = parseFountain(read('../issuer/test/fixtures/night-shift.fountain')).blocks;
const issuer = { id: 'https://issuer.example', envoy: 'envoy:issuer.example/reading' };
const script = { title: 'Night Shift', kind: 'short' as const, language: 'en', blocks };
const reading = read('../issuer/test/fixtures/night-shift.reading.txt');

// a demands reading written by hand: two that hold, and four that the check drops
const answer = [
  'D effect at=2 q="Rain sheets off the bay doors"',
  'D vehicle-moving at=7 q="AMBULANCE 12 swings in, lights spinning"',
  'D vehicle-moving at=10 q="Mara runs to the back doors"',
  'D explosion at=7 q="lights spinning"',
  'D stunt at=12 q="She jumps from the roof"',
  'D animal at=1 q="INT. AMBULANCE BAY"',
  'Some words the reader added that are not a demand line.',
].join('\n');

test('the demands prompt holds the closed list and the numbered pages', () => {
  const prompt = buildDemandsPrompt(blocks);
  for (const kind of ['stunt', 'effect', 'animal', 'child', 'water', 'weapon-fired', 'vehicle-moving', 'unfilmable']) assert.match(prompt, new RegExp(`\\n  ${kind} `));
  assert.match(prompt, /\[2\] ACTION\s+Rain sheets off the bay doors/);
});

test('demands are added on their scenes, citing their line and marked to confirm, and the fingerprint does not change', () => {
  const made = finish({ script, issuer }, [reading]).atlas;
  const before = documentPrint(made);
  const { atlas, added, dropped } = addDemands(made, blocks, answer);
  assert.equal(added, 2);
  assert.deepEqual(dropped.map((d) => d.why), ['the scene already has that kind', 'not on the list', 'the words are not in that paragraph', 'a heading is not a demand on its own']);
  const one = atlas.world.scenes[0].extensions?.[DEMANDS_NAMESPACE] as { written_against: unknown; demands: unknown[] };
  assert.deepEqual(one.written_against, { id: made.id, version: made.version });
  assert.deepEqual(one.demands, [{ kind: 'effect', cite: { scene: made.world.scenes[0].id, line: 2, quote: 'Rain sheets off the bay doors' }, to_confirm: true }]);
  assert.equal(atlas.world.scenes[2].extensions, undefined, 'a scene with no demand gets no block');
  assert.equal(documentPrint(atlas), before, 'an extension is outside the fingerprint (14)');
  assert.equal((made.world.scenes[0] as { extensions?: unknown }).extensions, undefined, 'the Atlas given is not changed');
});

test('an Atlas without quotes gets a span of words, never the words', () => {
  const bare = finish({ script, issuer, quotes: false }, [reading]).atlas;
  const { atlas } = addDemands(bare, blocks, answer);
  const block = atlas.world.scenes[1].extensions?.[DEMANDS_NAMESPACE] as { demands: Array<{ cite: unknown }> };
  assert.deepEqual(block.demands[0].cite, { scene: bare.world.scenes[1].id, line: 2, words: [1, 6] });
  assert.equal(JSON.stringify(atlas).includes('swings in'), false);
});
