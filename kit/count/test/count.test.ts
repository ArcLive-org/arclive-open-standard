// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The count and the rules, on the kit's invented short script (../../issuer/test/fixtures/night-shift.fountain) and on
// a few lines written here.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseFountain } from '../../issuer/src/fountain.ts';
import { finish, type IssueInput } from '../../issuer/src/issue.ts';
import { answerOf, countReading, itemsOf, nearness } from '../src/reading.ts';
import { applied, LIST, TYPICAL } from '../src/assumptions.ts';
import { possiblyMissed } from '../src/missed.ts';
import { askable, groupSets, kindMembers, laterPatterns, otherNames } from '../src/signals.ts';

const here = new URL('.', import.meta.url).pathname;
const blocks = parseFountain(readFileSync(`${here}../../issuer/test/fixtures/night-shift.fountain`, 'utf8')).blocks;
const input = (b = blocks): IssueInput => ({
  script: { title: 'Night Shift', kind: 'short', language: 'en', blocks: b },
  issuer: { id: 'urn:uuid:00000000-0000-4000-8000-000000000001', envoy: 'envoy:00000000-0000-4000-8000-000000000001/count-and-rules' },
});

test('the same pages give the same reading, line for line', () => {
  assert.equal(countReading(blocks).answer, countReading(blocks).answer);
});

test('the reading lists the people who speak, the places of the headings, and the things the rules keep', () => {
  const { answer } = countReading(blocks);
  const lines = answer.trim().split('\n');
  assert.ok(lines.every((l) => l.startsWith('E ')), 'E lines only: no descriptions, conditions or uses');
  assert.ok(lines.some((l) => /^E character c\d+ also="MARA OKAFOR"/.test(l)), answer);
  assert.ok(lines.some((l) => /^E place p\d+ "AMBULANCE 12" heads=h\d+$/.test(l)), answer);
  assert.ok(lines.some((l) => /^E clothing w\d+ ".*scrubs"/i.test(l)), answer);
  assert.ok(lines.some((l) => /^E thing t\d+ "a silver locket" essential=rules also="The locket"/.test(l)), answer);
  // a phrase that only begins with a place's name, and a part of a body, are not elements
  assert.ok(!answer.includes('swings'), answer);
  assert.ok(!/hands|fist|wound/.test(answer), answer);
});

test("the issuer's own finish() makes a conforming Atlas from it", () => {
  const made = finish(input(), [countReading(blocks).answer]);
  assert.deepEqual(made.report.guard, []);
  assert.deepEqual(made.report.unsure.leftOut, []);
  const names = made.atlas.world.elements.flatMap((e) => e.names ?? []);
  assert.ok(names.includes('a silver locket'), names.join(', '));
});

const lantern = parseFountain(`INT. BARN - NIGHT

Ada hangs the old lantern on a nail.

ADA
Light.

EXT. FIELD - NIGHT

Ada walks the rows. The lantern swings.

INT. KITCHEN - DAY

Ada sets the lantern on the table.

ADA
Morning.
`).blocks;

test('possibly missed: a thing the count reached in three scenes that the Atlas lists under no name', () => {
  const none = { world: { elements: [{ names: ['ADA'] }] } };
  const missed = possiblyMissed(lantern, none);
  assert.deepEqual(missed.map((m) => [m.name, m.kind, m.scenes]), [['the old lantern', 'thing', [1, 2, 3]]]);
  // listed under any name with the same last word, it is not missed
  assert.deepEqual(possiblyMissed(lantern, { world: { elements: [{ names: ['ADA'] }, { names: ['the old lantern'] }] } }), []);
  // and three scenes is the least
  assert.deepEqual(possiblyMissed(lantern, none, 4), []);
});

// people landing in things, actions offered as things, and groups
const choir = parseFountain(`INT. CHAPEL - DAY

Tomas nods to the choir. Bastier turns. The arms of Maestro Ilves drop.

MAESTRO ILVES
Again.

TOMAS
Yes, Maestro.

INT. HALL - NIGHT

3) Mavo Quill performs. The crew watches. Ilves and Tomas nod. A wave of dread runs through him.

MAESTRO ILVES
Up.

EXT. STREET - NIGHT

The stage crew waits. Tomas picks up a crate of lemons. A LOUD POP.

TOMAS
Go.
`).blocks;

test('a name that matches a speaker is that speaker, and a trailing verb, list numbering and "and" are not part of a name', () => {
  const { items } = itemsOf(choir);
  const things = items.filter((x) => ['thing', 'clothing', 'vehicle', 'unsorted'].includes(x.kind)).map((x) => [x.name, ...x.also].join(' | '));
  assert.ok(!things.some((t) => /tomas|ilves|maestro|bastier|nods|turns/i.test(t)), things.join('\n'));
  const quill = items.find((x) => /Mavo Quill/.test(x.name));
  assert.ok(quill && quill.kind === 'character' && quill.keep, JSON.stringify(quill));
  assert.ok(!/^3\)/.test(quill!.name), quill!.name);
  assert.ok(!/nobody holds or wears/.test(quill!.why), quill!.why);
  // the library reads Bastier as an adjective; before a verb it is a name all the same
  assert.ok(items.some((x) => x.kind === 'character' && x.name === 'Bastier'), items.map((x) => x.name).join(', '));
});

test('a group of people is a group, and a grouping word alone does not join two groups', () => {
  const { items } = itemsOf(choir);
  const groups = items.filter((x) => x.kind === 'group');
  assert.ok(groups.some((g) => /the choir/i.test(g.name)), groups.map((g) => g.name).join(', '));
  assert.ok(groups.some((g) => /^the crew$/i.test(g.name)) && groups.some((g) => /stage crew/i.test(g.name)), groups.map((g) => `${g.name} | ${g.also}`).join(', '));
  assert.ok(!items.some((x) => x.kind === 'character' && !x.speaker && /pop|lemons/i.test(x.name)), items.map((x) => x.name).join(', '));
});

test('an act, a feeling or a quantity is not offered as a thing', () => {
  const { items } = itemsOf(choir);
  const kept = items.filter((x) => x.keep && !x.speaker).map((x) => x.name);
  assert.ok(!kept.some((n) => /dread|wave/i.test(n)), kept.join(', '));
});

// one thing or two, places, speakers under two cues, and what the pages signal
const inn = parseFountain(`INT. INN, PORCH - NIGHT

Tomas sets a brass kettle on a stool. The kettle WHISTLES. Tomas's satchel lies open. Tomas wears a coat.

TOMAS
Evening, Rosalind.

BASTIER
Not so loud.

INT. CELLAR - NIGHT

A brass kettle stands on a crate. Bastier's satchel hangs from a hook. Bastier wears a coat. Ilke puts on a red coat.

TOMAS'S VOICE
Rosalind, come up!

BASTIER
In a minute.

EXT. ROAD - DAY

Bastier waits on the porch. Three fiddlers walk by. He takes a bow. He falls to the ground.

TOMAS
Sit down, Rosalind.

BASTIER
I am sitting.

INT. INN - DAY

The old fiddlers tune up. Lots of people talk. Two fiddlers leave. He gives Tomas a nod. A high kick (grand battement).

YOUNG TOMAS
Hello.

THE FERRY PILOT
Ready.

A RIVER PILOT reads. The HARBOR PILOT sleeps.
`).blocks;
const find = (re: RegExp) => itemsOf(inn).items.filter((x) => re.test([x.name, ...x.also].join(' | ')));

test('a thing named again with "a" is the earlier one when only one earlier thing could be meant', () => {
  assert.equal(find(/kettle/i).length, 1, 'the brass kettle is one');
  assert.deepEqual(find(/kettle/i)[0].scenes, [1, 2]);
  assert.ok(!find(/kettle/i)[0].also.some((s) => /whistles/i.test(s)));
});

test('two owners, two things', () => {
  assert.equal(find(/satchel/i).length, 2, JSON.stringify(find(/satchel/i).map((x) => x.name)));
});

test('an act, a direction or the ground is not a thing, and what stands in brackets is not part of a name', () => {
  const kept = itemsOf(inn).items.filter((x) => x.keep && x.kind !== 'unsorted').map((x) => x.name);
  assert.ok(!kept.some((n) => /bow|nod|ground|battement|kick/i.test(n)), kept.join(', '));
});

test('a place the action names is the heading it ends, and a speaker with two cues is one person', () => {
  const porch = find(/porch/i);
  assert.equal(porch.length, 1, JSON.stringify(porch));
  assert.deepEqual(porch[0].scenes, [1, 3]);
  const { people, answer } = countReading(inn);
  assert.deepEqual(people, [{ name: 'TOMAS', cues: ['TOMAS', "TOMAS'S VOICE", 'YOUNG TOMAS'] }]);
  const names = finish({ ...input(inn), people }, [answer]).atlas.world.elements.filter((e) => e.kind === 'character').map((e) => e.names?.[0]);
  assert.equal(names.filter((n) => /tomas/i.test(n ?? '')).length, 1, names.join(', '));
});

test('what the pages signal: another name, one group, a kind of person, and a question by kind', () => {
  const { items, questions, mentions } = itemsOf(inn);
  const id = (re: RegExp) => items.find((x) => re.test(x.name))!.id;
  assert.deepEqual(otherNames(inn, items).map((o) => [o.name, o.speaker, o.scenes, o.to]), [['Rosalind', id(/^BASTIER$/i), [1, 2, 3], 3]]);
  assert.deepEqual(groupSets(items), [], 'not asked unless it is switched on');
  const [set] = groupSets(items, { 'groups-alike': true });
  assert.equal(set.members.length, 3, JSON.stringify(set));
  assert.equal(kindMembers(items, id(/FERRY PILOT/i)).length, 2);
  const later = laterPatterns(items, questions, mentions);
  const coat = later.find((p) => p.part === 'owned')!;
  assert.equal(coat.shows?.word, 'coat');
  assert.equal(coat.shows?.how, 'worn');
  assert.equal(coat.pairs.length + (later.find((p) => p.part === 'other')?.pairs.length ?? 0), questions.filter((q) => q.why === 'a later "a"').length);
});

test('what the rules left out is ordered by how near it came: a known thing before an act', () => {
  const { items, mentions } = itemsOf(inn, { 'container-once': false });
  const byId = new Map(mentions.map((m) => [m.id, m] as const));
  const near = (re: RegExp) => nearness(items.find((x) => !x.keep && re.test(x.name))!, byId);
  assert.ok(near(/crate/) > near(/nod/), `${near(/crate/)} ${near(/nod/)}`);
});

test('a heading spelled with S\' or S\'S, or by the last words of the one longer heading, is one place', () => {
  const places = (t: string) => itemsOf(parseFountain(t).blocks).items.filter((x) => x.kind === 'place').map((x) => [x.name, x.scenes.length]);
  const scene = (h: string) => `INT. ${h} - DAY\n\nRain on the glass.\n`;
  assert.deepEqual(places(['ORRIS\' TRAILER', 'ORRIS\'S TRAILER', 'HARBOR HOTEL LOBBY', 'HOTEL LOBBY'].map(scene).join('\n')), [["ORRIS' TRAILER", 2], ['HARBOR HOTEL LOBBY', 2]]);
  // two longer ones, and the short one could be either; and a spot named by a place is not that place
  assert.equal(places(['HARBOR HOTEL LOBBY', 'ELM HOTEL LOBBY', 'HOTEL LOBBY'].map(scene).join('\n')).length, 3);
  assert.equal(places(['HOTEL LOBBY', 'ALLEY BEHIND HOTEL LOBBY'].map(scene).join('\n')).length, 2);
  // one word alone is asked
  const r = itemsOf(parseFountain(['HARBOR HOTEL LOBBY', 'LOBBY'].map(scene).join('\n')).blocks);
  assert.deepEqual(r.questions.map((q) => q.why), ['short heading']);
  // a place inside a place is not that place
  assert.equal(places(['BARN', 'BARN LOFT'].map(scene).join('\n')).length, 2);
});

const bags = parseFountain(`INT. HALL - DAY

Tomas drops a rope bag. He takes a stop and goes to work.

INT. YARD - DAY

Ines lifts a rope bag. Tomas takes a stop on his way to work.

INT. PORCH - DAY

Tomas kicks a rope bag. A sigh. Work is work. He makes a stop.

EXT. PIER - NIGHT

A sigh. Ines makes a stop after work.
`).blocks;

test('two things a person told apart stay two under one name, each in its own scenes', () => {
  const found = itemsOf(bags, { 'a-one-match': false });
  const [a, b, c] = found.items.filter((x) => /rope bag/.test(x.name));
  assert.ok(a && b && c, 'three entries, asked about');
  const mentions = new Map(found.mentions.map((m) => [m.id, m] as const));
  for (const x of [a, b, c]) x.keep = true;
  // told: the second is another bag, and the third is not the second
  const answer = answerOf(found.items, { apart: [[a.id, b.id], [b.id, c.id]], mentions });
  const made = finish(input(bags), [answer]);
  assert.deepEqual(made.report.guard, []);
  assert.deepEqual(made.report.unsure.leftOut, []);
  const two = made.atlas.world.elements.filter((e) => e.names.some((n) => /rope bag/.test(n)));
  assert.equal(two.length, 2, answer);
  const where = (id: string): number[] => made.atlas.world.scenes.flatMap((s, i) => ((s.elements ?? []).some((e) => e.element === id) ? [i + 1] : []));
  assert.deepEqual(two.map((e) => where(e.id)), [[1, 3], [2]]);
  // told nothing, one name is one element
  assert.equal(answerOf(found.items).split('\n').filter((l) => /rope bag/.test(l)).length, 1);
});

test('a pair is asked only when the answer can change the Atlas', () => {
  const found = itemsOf(bags, { 'a-one-match': false });
  const name = (id: number): string => found.items.find((x) => x.id === id)?.name ?? '';
  const asked = askable(found.items, found.questions, found.mentions);
  assert.ok(asked.some((q) => /rope bag/.test(name(q.a))));
  assert.ok(!asked.some((q) => /sigh|stop/.test(name(q.a))), asked.map((q) => name(q.a)).join(', '));
});

test('possibly missed leaves out what somebody does', () => {
  const names = possiblyMissed(bags, { world: { elements: [] } }).map((m) => m.name);
  assert.ok(!names.some((n) => /work|stop|sigh/i.test(n)), names.join(', '));
});

test('the published list of assumptions is the list in the code, and an Atlas records only what is switched away from it', () => {
  const page = readFileSync(`${here}../ASSUMPTIONS.md`, 'utf8');
  assert.match(page, new RegExp(`^# Typical assumptions, list ${LIST}$`, 'm'));
  const rows = page.split('\n').filter((l) => l.startsWith('| `'));
  assert.deepEqual(rows, TYPICAL.map((a) => `| \`${a.name}\` | ${a.subtype} | ${a.statement} | ${a.on ? 'on' : 'off'} |`));
  assert.deepEqual(applied().assumptions, { list: LIST, off: [], on: [] });
  assert.deepEqual(applied({ 'a-is-new': false, 'role-per-scene': true, recurs: true }).assumptions, { list: LIST, off: ['a-is-new'], on: ['role-per-scene'] });
});

const says = (who: string, n: number): string => Array.from({ length: n }, (_, i) => `${who}\nLine ${i + 1}.\n`).join('\n');
const ferry = parseFountain(`INT. FERRY CABIN - DAY

Ines grips the brass key. A gull watches. Bram leans on the rail.

${says('INES', 4)}
${says('BRAM', 2)}
EXT. DOCK - DAY

Ines grips the brass key. A deckhand coils a line. A crate sits by the ramp.

${says('INES', 3)}
INT. FERRY CABIN - NIGHT

Ines drops the brass key. The deckhand sleeps.

${says('INES', 2)}
INT. FERRY CABIN - DAWN

The deckhand wakes.
`).blocks;

test('the rules offer the tag essential from signs, and each sign can be switched off', () => {
  const tagged = (sw?: Record<string, boolean>): string[] => itemsOf(ferry, sw).items.filter((x) => x.essential).map((x) => x.name).sort();
  assert.deepEqual(tagged(), ['A deckhand', 'FERRY CABIN', 'INES', 'the brass key']);
  assert.deepEqual(tagged({ 'essential-speaks': false }), ['A deckhand', 'FERRY CABIN', 'the brass key']);
  assert.deepEqual(tagged({ 'essential-returns': false }), ['INES', 'the brass key']);
  assert.deepEqual(tagged({ 'essential-marked': false }), ['A deckhand', 'FERRY CABIN', 'INES']);
  const made = finish({ ...input(ferry), made: { depth: 'inventory', elements: 'rules', essential: 'rules' } }, [countReading(ferry).answer]);
  assert.deepEqual(made.report.guard, []);
  assert.equal(made.atlas.work.made?.essential, 'rules');
  const live = made.atlas.world.elements;
  assert.deepEqual(live.filter((e) => e.essential).map((e) => [e.names[0], e.essential_by]).sort(), [['A deckhand', 'rules'], ['FERRY CABIN', 'rules'], ['INES', 'rules'], ['the brass key', 'rules']]);
  // a person takes one tag off and adds another
  const { items } = itemsOf(ferry);
  for (const x of items) if (x.name === 'FERRY CABIN') x.essential = 'no';
  for (const x of items) if (x.name === 'BRAM') x.essential = 'person';
  const second = finish({ ...input(ferry), made: { depth: 'inventory', elements: 'rules', essential: 'mix' } }, [answerOf(items)]);
  const now = new Map(second.atlas.world.elements.map((e) => [e.names[0], e.essential_by]));
  assert.deepEqual([now.get('FERRY CABIN'), now.get('BRAM'), now.get('INES')], [undefined, 'person', 'rules']);
});

test('a thing named once is listed only when that is switched on', () => {
  const kept = (sw?: Record<string, boolean>): boolean => itemsOf(ferry, sw).items.some((x) => /crate/.test(x.name) && x.keep);
  // a crate holds things, and that sort is listed; without it, only when everything named once is
  assert.deepEqual([kept(), kept({ 'container-once': false }), kept({ 'container-once': false, 'named-once': true })], [true, false, true]);
});

test('the sorts of thing that are listed when named once, each with its own switch', () => {
  const pier = parseFountain(`INT. NET LOFT - DAY

A stool stands by the wall. A tall jar, a shawl, a ledger, a banjo and a pebble.
`).blocks;
  const kept = (sw?: Record<string, boolean>): string[] => itemsOf(pier, sw).items.filter((x) => x.keep && x.kind !== 'place').map((x) => x.name.replace(/^a /i, ''));
  assert.deepEqual(kept().sort(), ['banjo', 'ledger', 'shawl', 'stool', 'tall jar']);
  for (const [name, gone] of [['container-once', 'tall jar'], ['furniture-once', 'stool'], ['clothing-once', 'shawl'], ['document-once', 'ledger'], ['instrument-once', 'banjo']] as const) assert.ok(!kept({ [name]: false }).includes(gone), name);
});

test('a place with a name of its own inside a longer heading is a place too, and the issuer places it', () => {
  const t = parseFountain(`INT. FERRY OFFICE - LISBON - DAY

Ines waits.

INT. NET LOFT - LISBON - NIGHT

The loft crew sleeps. A loft van idles.
`).blocks;
  const places = (sw?: Record<string, boolean>) => itemsOf(t, sw).items.filter((x) => x.kind === 'place').map((x) => [x.name, x.scenes]);
  assert.deepEqual(places({ 'heading-place': false }), [['FERRY OFFICE - LISBON', [1]], ['NET LOFT - LISBON', [2]]]);
  assert.deepEqual(places(), [['FERRY OFFICE - LISBON', [1]], ['NET LOFT - LISBON', [2]], ['LISBON', [1, 2]]]);
  const { answer } = countReading(t);
  const made = finish(input(t), [answer]);
  assert.deepEqual(made.report.guard, []);
  const town = made.atlas.world.elements.find((e) => e.names[0] === 'LISBON');
  assert.ok(town);
  assert.deepEqual(made.atlas.world.scenes.map((s) => s.elements.some((x) => x.element === town.id)), [true, true]);
});

test('people and vehicles named by a place are not that place', () => {
  const t = parseFountain(`EXT. HARBOR - DAY

Ines watches the harbor kids. A harbor truck idles.
`).blocks;
  const of = (sw?: Record<string, boolean>) => itemsOf(t, sw).items.filter((x) => x.kind !== 'place' && x.keep).map((x) => x.kind).sort();
  assert.deepEqual(of(), ['character', 'group', 'vehicle']);
});

test('a person the action only describes is asked about when one speaker fits, and only when that is switched on', () => {
  const t = parseFountain(`INT. NET LOFT - DAY

An old man mends a net.

HALE
Mind the step.
`).blocks;
  const asked = (sw?: Record<string, boolean>) => itemsOf(t, sw).questions.filter((q) => q.why === 'described').length;
  assert.deepEqual([asked(), asked({ 'described-asked': true })], [0, 1]);
});

test('two of the same sort are two entries of one kind, and the kind is in no scene', () => {
  const found = itemsOf(bags, { 'a-one-match': false });
  const [a, b] = found.items.filter((x) => /rope bag/.test(x.name));
  for (const x of [a, b]) x.keep = true;
  const mentions = new Map(found.mentions.map((m) => [m.id, m] as const));
  const made = finish(input(bags), [answerOf(found.items, { apart: [[a.id, b.id]], mentions, kinds: [{ name: 'a rope bag', members: [a.id, b.id] }] })]);
  assert.deepEqual(made.report.guard, []);
  const all = made.atlas.world.elements.filter((e) => /rope bag/.test(e.names[0]));
  const kind = all.find((e) => e.is_kind);
  assert.ok(kind);
  assert.deepEqual(all.filter((e) => !e.is_kind).map((e) => e.member_of), [[kind.id], [kind.id]]);
  assert.ok(!made.atlas.world.scenes.some((s) => s.elements.some((x) => x.element === kind.id)));
});

test('an action and a sound are listed only when a person says so', () => {
  const act = parseFountain(`INT. STUDIO - DAY\n\nAda lands a high kick. A groan.\n\nADA\nAgain.\n\nINT. HALL - NIGHT\n\nBram lands a high kick.\n\nBRAM\nDone.\n`).blocks;
  const found = itemsOf(act);
  const kicks = found.items.filter((x) => /kick/.test(x.name));
  const groan = found.items.find((x) => /groan/.test(x.name));
  assert.deepEqual([kicks[0]?.kind, kicks.some((x) => x.keep), groan?.kind, groan?.keep], ['action', false, 'sound', false]);
});
