// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Reading a script in sections: the answers of the sections, joined, make the same Atlas as one whole reading.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseFountain } from '../src/fountain.ts';
import { finish } from '../src/issue.ts';
import { SectionReading, sectionsOf } from '../src/sections.ts';

const here = new URL('.', import.meta.url).pathname;
const read = (p: string) => readFileSync(here + p, 'utf8');
const blocks = parseFountain(read('fixtures/night-shift.fountain')).blocks;
const issuer = { id: 'https://issuer.example', envoy: 'envoy:issuer.example/reading' };
const script = { title: 'Night Shift', kind: 'short' as const, language: 'en', blocks };

// the whole reading of Night Shift, written as two sections by hand: scenes 1 and 2, then scenes 3 and 4, where the
// second uses the k handles its prompt gives for what the first listed, and handles of its own for anything new
const part1 = [
  'E place bay "AMBULANCE BAY" heads=h1',
  'E character c2 also="MARA OKAFOR" also="Mara"',
  'E character c1 also="THEO VANCE" also="Theo"',
  'E character patient "the patient"',
  'E vehicle amb "AMBULANCE 12"',
  'E clothing scrubs "blue scrubs" also="scrubs"',
  'E thing locket "silver locket" also="the locket"',
  'F c2 age val="thirties" at=2 q="MARA OKAFOR, thirties, in clean blue scrubs, checks the stretcher straps."',
  'F scrubs worn_by is=c2 at=2 q="MARA OKAFOR, thirties, in clean blue scrubs, checks the stretcher straps."',
  'P c1 at=3 how=heard',
  'F locket held_by is=c2 at=5 q="Mara pulls a silver locket from her pocket and kisses it."',
  'F c1 age val="fifties" at=7 q="THEO VANCE, fifties, jumps from the cab."',
  'F patient condition is=injured at=9 q="Male, forty, chest wound."',
].join('\n');

test('sections split the scenes in order, the paragraphs before the first scene going with the first', () => {
  assert.deepEqual(sectionsOf(blocks, 2), [[-1, 0, 1], [2, 3]]);
  assert.deepEqual(sectionsOf(blocks, 25), [[-1, 0, 1, 2, 3]]);
});

test('the second section is told what the first listed, and every speaker; the joined answer makes the same Atlas', () => {
  const s = new SectionReading(blocks, { title: 'Night Shift' }, 2);
  const first = s.prompt(0);
  assert.match(first, /READ IN 2 PARTS, AND THIS IS PART 1/);
  assert.match(first, /c2 "MARA"/, 'a speaker is listed in a section before the scenes where they speak');
  assert.doesNotMatch(first, /\[11\] /, 'the second section\'s pages are not in the first');
  s.add(part1);
  const second = s.prompt(1);
  const k = (name: string) => second.match(new RegExp(`(k\\d+) \\w+ "${name}"`))?.[1];
  for (const n of ['AMBULANCE BAY', 'the patient', 'AMBULANCE 12', 'blue scrubs', 'silver locket']) assert.ok(k(n), `${n} is on record in part 2`);
  assert.doesNotMatch(second, /h1 "AMBULANCE BAY"/, 'a heading place already on a place line is not offered again');
  assert.match(second, /\[11\] /);
  s.add([
    `E place inside "AMBULANCE 12" heads=h2 in=${k('AMBULANCE 12')}`,
    'E place locker "LOCKER ROOM" heads=h3',
    `E clothing ${k('blue scrubs')} "blue scrubs" also="the bloodied scrubs"`,
    `P ${k('the patient')} at=12`,
    `C ${k('blue scrubs')} condition to=bloodstained at=12 q="Her scrubs are red to the elbow."`,
    `C ${k('silver locket')} held_by to=none at=15 q="The locket slips from her pocket and skids under the stretcher."`,
    `C ${k('silver locket')} location to=${k('AMBULANCE 12')} at=15 q="The locket slips from her pocket and skids under the stretcher."`,
    `C ${k('blue scrubs')} worn_by to=none at=17 q="Mara peels off the bloodied scrubs and drops them in the bin."`,
    `C ${k('silver locket')} held_by to=c1 at=18 q="Theo holds out the silver locket."`,
    `C ${k('silver locket')} held_by to=c2 at=21 q="Mara takes it and closes her fist around it."`,
  ].join('\n'));
  const joined = s.answer();
  assert.doesNotMatch(joined, /\bk\d+\b/, 'no k handle is left');
  const whole = finish({ script, issuer }, [read('fixtures/night-shift.reading.txt')]).atlas;
  const parts = finish({ script, issuer }, [joined]).atlas;
  const counts = (a: typeof whole) => ({ elements: a.world.elements.length, changes: a.world.changes.length, facts: a.world.elements.reduce((n, e) => n + e.facts.length, 0), names: a.world.elements.map((e) => e.names[0]).sort() });
  assert.deepEqual(counts(parts), counts(whole));
  // every new Atlas has a salt of its own, so its ids differ: compare the worlds with each id put back as its element
  const plain = (a: typeof whole) => {
    const name = new Map(a.world.elements.map((e) => [e.id, `${e.kind}:${e.names[0]}`]));
    const scene = new Map(a.world.scenes.map((x: any) => [x.id, `scene ${x.told_order}`]));
    return JSON.parse(JSON.stringify(a.world).replace(/"[a-z]+:[0-9a-f]{8,}(\.\d+)?"/g, (m) => JSON.stringify(name.get(m.slice(1, -1)) ?? scene.get(m.slice(1, -1)) ?? 'salted id')).replace(/"hmac-sha256:[0-9a-f]+"/g, '"salted print"'));
  };
  // and each record's hash, and the order of lists sorted by id, follow from the salt too
  const even = (x: any): any =>
    Array.isArray(x) ? x.map(even).sort((p, q) => JSON.stringify(p).localeCompare(JSON.stringify(q)))
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'hash').map(([k, v]) => [k, even(v)]))
    : x;
  assert.deepEqual(even(plain(parts)), even(plain(whole)));
});
