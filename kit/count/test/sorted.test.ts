// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The sorted count, on invented pages, with answers written here in place of a model's.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { parseFountain } from '../../issuer/src/fountain.ts';
import { finish } from '../../issuer/src/issue.ts';
import { answerOf, peopleOf } from '../src/reading.ts';
import { LAST_INSTRUCTIONS, SORT_INSTRUCTIONS, readSorting, sortQuestion, sortWork, sortedCount } from '../src/sorted.ts';

const PAGES = `INT. NET LOFT - DAY

Wrenna hangs a tin lantern over the mantle. Nets sag from a beam. A boy watches her hands.

WRENNA
Mind the step.

EXT. SLIPWAY - NIGHT

Wrenna lifts the lantern. Past a hedge she sees the boy. A second lantern burns on a skiff.

WRENNA (CONT'D)
Come down.
`;
const blocks = parseFountain(PAGES).blocks;

/** answers by the name in the question: the numbers are read off the question itself, as a model would */
type Answers = Record<string, string>;
const named = (q: string): Array<[number, string]> => [...q.slice(q.indexOf('THE PAGES:')).matchAll(/\[(\d+) ([^\]]+)\]/g)].map((m) => [Number(m[1]), m[2].toLowerCase()]);
const answering = (how: Answers, last = '', log: string[] = []) => async (q: string): Promise<string> => {
  log.push(q);
  if (!q.startsWith(SORT_INSTRUCTIONS)) return last.replace(/\{([^}]+)\}/g, (_, name) => String(numbers.get(name)));
  const only = /Answer only these numbers, one line each: ([\d ]+)/.exec(q)?.[1].split(' ').map(Number);
  return named(q).filter(([n]) => !only || only.includes(n)).map(([n, name]) => {
    numbers.set(numbers.has(name) ? `${name} again` : name, n);
    const code = how[name] ?? 'x';
    return `${n} ${code.replace(/\{([^}]+)\}/g, (_, other) => String(numbers.get(other)))}`;
  }).join('\n');
};
const numbers = new Map<string, number>();
const CODES: Answers = { 'a tin lantern': 't', 'the mantle': 'f', nets: 't', 'a beam': 'f', 'a boy': 'p', 'the boy': '={a boy}', 'the lantern': '={a tin lantern}', 'a hedge': 'n', 'a second lantern': 't', 'a skiff': 'v' };
const sorted = (how = CODES, last = '', log: string[] = []) => (numbers.clear(), sortedCount(blocks, answering(how, last, log)));
const listed = (r: Awaited<ReturnType<typeof sorted>>) => r.items.filter((x) => x.same === undefined);

test('every name on the pages gets a number, and the speakers and the headings are on the list before the first question', () => {
  const w = sortWork(blocks);
  const q = sortQuestion(w, w.parts[0], w.first);
  assert.deepEqual(w.first.map((x) => [x.code, x.name]).sort(), [['l', 'NET LOFT'], ['l', 'SLIPWAY'], ['p', 'WRENNA']]);
  assert.match(q, /\[\d+ the mantle\]/);
  assert.match(q, /\[\d+ a hedge\]/);
  assert.ok(!q.includes('Mind the step'), 'no speech is in a question');
  assert.ok(q.endsWith(`Answer every number from ${w.parts[0].entries[0].n} to ${w.parts[0].entries.at(-1)?.n}, one line each, ${w.parts[0].entries.length} lines.`));
});

test('the list has each sorted name once, with every scene it is in, and what nobody touches is on it', async () => {
  const r = await sorted();
  const by = new Map(listed(r).map((x) => [x.name.toLowerCase(), x] as const));
  assert.deepEqual(by.get('a tin lantern')?.scenes, [1, 2]);
  assert.deepEqual(by.get('a boy')?.scenes, [1, 2]);
  assert.equal(by.get('the mantle')?.kind, 'furnishing');
  assert.equal(by.get('a hedge')?.kind, 'greenery');
  assert.ok(![...by.keys()].some((n) => /hands/.test(n)), 'a part of a body is not on it');
});

test('a furnishing and greenery are things with a subtype in the Atlas, and the Atlas passes its own check', async () => {
  const r = await sorted();
  const made = finish({ script: { title: 'Net Loft', kind: 'short', language: 'en', blocks }, issuer: { id: 'urn:uuid:00000000-0000-4000-8000-000000000001', envoy: 'envoy:00000000-0000-4000-8000-000000000001/sorted-count' }, people: peopleOf(r.items), made: { depth: 'inventory', elements: 'mix', essential: 'rules' } }, [
    answerOf(r.items, { apart: r.apart, mentions: new Map(r.mentions.map((m) => [m.id, m] as const)) }),
  ]);
  assert.deepEqual(made.report.guard, []);
  const of = (name: string) => made.atlas.world.elements.find((e) => e.names.includes(name));
  assert.deepEqual([of('the mantle')?.kind, of('the mantle')?.subtype, of('a hedge')?.subtype, of('a skiff')?.subtype, of('a tin lantern')?.subtype], ['thing', 'furnishing', 'greenery', 'vehicle', undefined]);
  assert.equal(made.atlas.work.depth, 'inventory');
  assert.equal(made.atlas.work.made?.elements, 'mix');
});

test('a number that does not come back is asked for again, by itself', async () => {
  const log: string[] = [];
  let first = true;
  numbers.clear();
  const whole = answering(CODES, '', log);
  const r = await sortedCount(blocks, async (q) => {
    const a = await whole(q);
    if (!first) return a;
    first = false;
    return a.split('\n').slice(0, -2).join('\n');
  });
  assert.equal(r.counts.askedAgain, 2);
  assert.match(log[1], /Answer only these numbers, one line each: \d+ \d+$/);
  assert.ok(listed(r).some((x) => x.name === 'a skiff'));
});

test('when a number never comes back there is no list, and the message says how many are missing', async () => {
  numbers.clear();
  const whole = answering(CODES);
  await assert.rejects(sortedCount(blocks, async (q) => (await whole(q)).split('\n').filter((l) => !l.startsWith(`${numbers.get('a skiff')} `)).join('\n')), /did not sort 1 of the \d+ names in part 1 of 1/);
});

test('an answer that cannot be used is no answer: an unknown code, a number of another part, the same as nothing', () => {
  const w = sortWork(blocks);
  const p = w.parts[0];
  const [a, b, c, d] = p.entries.map((e) => e.n);
  const got = readSorting(`${a} t\n${b} =9999\n${c} q\n9999 t\n${d} =${d}\n`, p, w.first);
  assert.deepEqual([...got.keys()], [a]);
});

test('"the same as" two names in a row ends at the entry, and in a circle is no answer', () => {
  const w = sortWork(blocks);
  const p = w.parts[0];
  const [a, b, c, d, e] = p.entries.map((x) => x.n);
  const got = readSorting(`${a} t\n${b} =${a}\n${c} =${b}\n${d} =${e}\n${e} =${d}`, p, w.first);
  assert.deepEqual([...got.keys()], [a, b, c]);
});

test('the last question joins two entries, leaves a doubtful pair open, and takes off what is none', async () => {
  const r = await sorted({ ...CODES, 'the boy': 'p' }, '{the boy}={a boy}\n{a second lantern}?{a tin lantern}\n{nets} x');
  const names = listed(r).map((x) => x.name.toLowerCase());
  assert.deepEqual([names.includes('the boy'), names.includes('a boy'), names.includes('a second lantern'), names.includes('nets')], [false, true, true, false]);
  assert.deepEqual([r.counts.joined, r.counts.takenOff, r.questions.length], [1, 1, 1]);
});

test('a person who speaks is never taken off, and never becomes a place', async () => {
  const w = sortWork(blocks);
  const n = (name: string) => w.first.find((x) => x.name === name)?.n;
  const r = await sorted(CODES, `${n('WRENNA')} x\n${n('SLIPWAY')}=${n('WRENNA')}`);
  assert.ok(listed(r).some((x) => x.speaker && x.name === 'WRENNA'));
  assert.ok(listed(r).some((x) => x.kind === 'place' && x.name === 'SLIPWAY'));
});

test('two entries with one name stay two in the Atlas when the model said they are two', async () => {
  const two = parseFountain('INT. NET LOFT - DAY\n\nWrenna drops a rope.\n\nEXT. SLIPWAY - NIGHT\n\nA stranger coils a rope.\n').blocks;
  numbers.clear();
  const r = await sortedCount(two, async (q) => (q.startsWith(SORT_INSTRUCTIONS) ? named(q).map(([n, name]) => `${n} ${name === 'a rope' ? 't' : 'p'}`).join('\n') : ''));
  assert.equal(r.apart.length, 1);
  const made = finish({ script: { title: 'Rope', kind: 'short', language: 'en', blocks: two }, issuer: { id: 'urn:uuid:00000000-0000-4000-8000-000000000001', envoy: 'envoy:00000000-0000-4000-8000-000000000001/sorted-count' } }, [answerOf(r.items, { apart: r.apart, mentions: new Map(r.mentions.map((m) => [m.id, m] as const)) })]);
  assert.deepEqual(made.report.guard, []);
  assert.equal(made.atlas.world.elements.filter((e) => e.names.includes('a rope')).length, 2);
});

test('a long script is cut into parts at its scenes, and each part sees the list so far', async () => {
  const long = parseFountain(Array.from({ length: 12 }, (_, i) => `INT. ROOM ${i + 1} - DAY\n\nA tin cup ${i + 1} stands by a crate. Someone moves a chair.\n`).join('\n')).blocks;
  const log: string[] = [];
  const r = await sortedCount(long, async (q) => (log.push(q), q.startsWith(SORT_INSTRUCTIONS) ? named(q).map(([n]) => `${n} t`).join('\n') : ''), 10);
  assert.ok(r.counts.parts > 2);
  assert.equal(log.length, r.counts.parts + 1);
  assert.ok(log[1].slice(log[1].indexOf('THE LIST SO FAR'), log[1].indexOf('THE PAGES')).includes('a crate'));
});

test('the instructions follow section 5.1: scenery and furnishings are elements, and no model or company is named', () => {
  assert.match(SORT_INSTRUCTIONS, /whether or not anybody touches it and whether or not it matters/);
  assert.match(LAST_INSTRUCTIONS, /only scenery or background is no reason to take it off/);
});

test('from the command line: arclive-issue sort writes the Atlas with the record of how it was made', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sorted-'));
  writeFileSync(path.join(dir, 'loft.fountain'), PAGES);
  writeFileSync(path.join(dir, 'model.mjs'), `let q='';for await(const c of process.stdin)q+=c;const i=q.indexOf('THE PAGES:');if(i>0)console.log([...q.slice(i).matchAll(/\\[(\\d+) /g)].map(m=>m[1]+' t').join('\\n'))`);
  const bin = new URL('../../issuer/bin/arclive-issue.ts', import.meta.url).pathname;
  execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', bin, 'sort', path.join(dir, 'loft.fountain'), '--title', 'Loft', '--issuer-id', 'https://issuer.example', '--read-with', `"${process.execPath}" "${path.join(dir, 'model.mjs')}"`, '--out', dir]);
  const atlas = JSON.parse(readFileSync(path.join(dir, 'Loft.atlas.json'), 'utf8'));
  assert.equal(atlas.work.depth, 'inventory');
  assert.equal(atlas.work.made.elements, 'mix');
  assert.equal(atlas.extensions['x-arclive-kit'].reading, 'sorted-count');
});
