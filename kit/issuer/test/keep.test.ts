// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Keep what is still on the page: when a later version reads a scene again, a record of the version before whose
// quoted words still stand in that scene is kept, marked carried, unless the new reading contradicts it: a new record of
// the same element's same attribute at the same line. An invented script.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseFountain } from '../src/fountain.ts';
import { guardAtlas } from '../src/atlas.ts';
import { documentPrint } from '../src/hash.ts';
import { finish } from '../src/issue.ts';
import { knownElements } from '../src/pass.ts';

const draft1 = `Title: The Ferry

INT. FERRY DECK - DAY

ROSA hands the red umbrella to TOMAS.

ROSA
Keep it dry.

The umbrella snaps in the wind. Tomas laughs.

TOMAS
So much for that.

EXT. DOCK - DAY

Rosa waits by the rail.
`;
// draft 2 changes scene 1 (a line is added), so scene 1 is read again; the quoted words still stand
const draft2 = draft1.replace('Tomas laughs.', 'Tomas laughs. Gulls wheel overhead.');
// draft 3 also cuts the line where the umbrella snaps
const draft3 = draft2.replace('The umbrella snaps in the wind. ', '');

const issuer = { id: 'https://issuer.example', envoy: 'envoy:issuer.example/reading' };
const scriptOf = (text: string) => ({ title: 'The Ferry', kind: 'short' as const, language: 'en', blocks: parseFountain(text).blocks });
const para = (text: string, words: string) => parseFountain(text).blocks.findIndex((b) => b.text.includes(words)) + 1;

const first = finish({ script: scriptOf(draft1), issuer }, [[
  'E place deck "FERRY DECK" heads=h1',
  'E place dock "DOCK" heads=h2',
  'E thing umb "the red umbrella" also="umbrella" also="the umbrella"',
  `C umb held_by to=c2 at=${para(draft1, 'hands the red umbrella')} q="ROSA hands the red umbrella to TOMAS."`,
  `C umb condition to=broken at=${para(draft1, 'snaps')} q="The umbrella snaps in the wind."`,
].join('\n')]);
const umbrella = (a: typeof first.atlas) => a.world.elements.find((e) => e.names.includes('the red umbrella'))!;
const changesOf = (a: typeof first.atlas) => a.world.changes.filter((c) => c.element === umbrella(a).id);
const K = knownElements(first.atlas).find((k) => k.id === umbrella(first.atlas).id)!.handle; // the umbrella's k handle

test('the version before has two changes on the umbrella', () => {
  assert.deepEqual(changesOf(first.atlas).map((c) => c.attribute).sort(), ['condition', 'held_by']);
});

test('a scene read again keeps a record the new reading did not find, when its words still stand, marked carried', () => {
  // the new reading of scene 1 lists the hand-over again and leaves out the umbrella snapping
  const next = finish({ script: scriptOf(draft2), issuer, parent: first.atlas, key: first.key }, [
    `C ${K} held_by to=c2 at=${para(draft2, 'hands the red umbrella')} q="ROSA hands the red umbrella to TOMAS."`,
  ]);
  assert.equal(next.report.read.scenesRead, 1, 'scene 1 was read again');
  const changes = changesOf(next.atlas);
  assert.deepEqual(changes.map((c) => c.attribute).sort(), ['condition', 'held_by'], 'the snapping is kept');
  const broken = changes.find((c) => c.attribute === 'condition')!;
  assert.equal(broken.carried, true, 'and marked carried, not found again');
  assert.equal(broken.id, changesOf(first.atlas).find((c) => c.attribute === 'condition')!.id, 'with its identifier');
  assert.equal(changes.find((c) => c.attribute === 'held_by')!.carried, undefined, 'the hand-over was found again');
  assert.deepEqual(next.report.unsure.carried.map((r) => r.id), [broken.id], 'the writer\'s list to confirm shows it');
});

test('a record the new reading contradicts is not kept', () => {
  const next = finish({ script: scriptOf(draft2), issuer, parent: first.atlas, key: first.key }, [[
    `C ${K} held_by to=c2 at=${para(draft2, 'hands the red umbrella')} q="ROSA hands the red umbrella to TOMAS."`,
    `C ${K} condition to=destroyed at=${para(draft2, 'snaps')} q="The umbrella snaps in the wind."`,
  ].join('\n')]);
  const cond = changesOf(next.atlas).filter((c) => c.attribute === 'condition');
  assert.equal(cond.length, 1);
  assert.deepEqual(cond[0].result, ['destroyed']);
  assert.equal(cond[0].carried, undefined);
});

test('a new record of the same attribute at another line does not stop the parent\'s record from being kept', () => {
  // the new reading says only that the umbrella is held by Tomas at the hand-over; the snapping, later, is kept
  const next = finish({ script: scriptOf(draft2), issuer, parent: first.atlas, key: first.key }, [
    `F ${K} condition is=dirty at=${para(draft2, 'hands the red umbrella')} q="ROSA hands the red umbrella to TOMAS."`,
  ]);
  const cond = changesOf(next.atlas).filter((c) => c.attribute === 'condition');
  assert.equal(cond.length, 1);
  assert.equal(cond[0].carried, true);
  assert.deepEqual(cond[0].result, ['dirty', 'broken']);
});

test('a record whose words are gone from the scene is not kept', () => {
  const next = finish({ script: scriptOf(draft3), issuer, parent: first.atlas, key: first.key }, [
    `C ${K} held_by to=c2 at=${para(draft3, 'hands the red umbrella')} q="ROSA hands the red umbrella to TOMAS."`,
  ]);
  assert.deepEqual(changesOf(next.atlas).map((c) => c.attribute), ['held_by']);
});

test('a change keeps the action or event it names as its cause from draft to draft', () => {
  // a person lists the wind as an event and names it as the cause of the snapping
  const listed = finish({ script: scriptOf(draft1), issuer }, [[
    'E place deck "FERRY DECK" heads=h1',
    'E place dock "DOCK" heads=h2',
    'E thing umb "the red umbrella" also="umbrella" also="the umbrella"',
    'E event wind "the wind" essential=person',
    `C umb condition to=broken at=${para(draft1, 'snaps')} q="The umbrella snaps in the wind."`,
  ].join('\n')]);
  const wind = listed.atlas.world.elements.find((e) => e.kind === 'event')!;
  const snap = listed.atlas.world.changes.find((c) => c.attribute === 'condition')!;
  snap.cause = wind.id;
  assert.deepEqual(guardAtlas(listed.atlas, scriptOf(draft1).blocks, 'The Ferry', issuer), []);
  // the file changed, so the writer's key is written for it again
  const key = JSON.stringify({ ...JSON.parse(listed.key), atlas_fingerprint: documentPrint(listed.atlas) });
  const later = (text: string) => finish({ script: scriptOf(text), issuer, parent: listed.atlas, key }, ['']);
  // draft 1 again, and draft 2, where the scene is read again
  for (const text of [draft1, draft2]) {
    const next = later(text);
    assert.deepEqual(next.report.guard, []);
    assert.equal(next.atlas.world.changes.find((c) => c.id === snap.id)?.cause, wind.id);
  }
  // a cause is in the change's own scene, and is an action or an event
  const wrong = structuredClone(listed.atlas);
  wrong.world.changes.find((c) => c.id === snap.id)!.cause = umbrella(listed.atlas).id;
  assert.deepEqual(guardAtlas(wrong, scriptOf(draft1).blocks, 'The Ferry', issuer).map((f) => f.path), ['world.changes[].cause']);
});
