// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFountain } from '../../issuer/src/fountain.ts';
import { finish, prepare, type IssueInput } from '../../issuer/src/issue.ts';
import { answerOf, itemsOf, peopleOf } from '../src/reading.ts';
import { laterDraft } from '../src/later.ts';

const ONE = `INT. BOATHOUSE - NIGHT

Ada lifts a brass lantern. She drops a small torch.

ADA
Light.

INT. KITCHEN - DAY

Ada holds a blue cup. She puts on a wool coat.

ADA
Cold.

EXT. JETTY - DAY

Ada grips an old rope.

ADA
Ready.
`;
const TWO = ONE.replace('Ada grips an old rope.', 'Ada grips an old rope. Bram carries a steel anchor.');
const issuer = { id: 'urn:uuid:00000000-0000-4000-8000-000000000001', envoy: 'envoy:00000000-0000-4000-8000-000000000001/count-and-rules' };
const input = (text: string): IssueInput => ({ script: { title: 'The Jetty', kind: 'short', language: 'en', blocks: parseFountain(text).blocks }, issuer });

test('a later draft keeps the identifiers and a person’s corrections, and adds only what the changed scene names', () => {
  const one = input(ONE);
  const { items } = itemsOf(one.script.blocks);
  const named = (s: string) => items.find((x) => [x.name, ...x.also].includes(s))!;
  // a person joins the torch to the lantern, calls the coat a thing, and leaves the cup out
  const lantern = named('a brass lantern'), torch = named('a small torch');
  lantern.also.push('a small torch');
  lantern.mentions.push(...torch.mentions);
  items.splice(items.indexOf(torch), 1);
  named('a wool coat').kind = 'thing';
  named('a blue cup').keep = false;
  const first = finish({ ...one, people: peopleOf(items) }, [answerOf(items)]);

  const two = { ...input(TWO), parent: first.atlas, key: first.key };
  const plan = prepare(two);
  assert.deepEqual(plan.toRead, [2]);
  const later = laterDraft(itemsOf(two.script.blocks), first.atlas, plan.toRead);
  assert.equal(later.found.items.find((x) => x.name === 'a blue cup')?.keep, false);
  const second = finish({ ...two, people: peopleOf(later.found.items) }, [answerOf(later.found.items)]);
  assert.deepEqual(second.report.guard, []);
  const was = new Map(first.atlas.world.elements.map((e) => [e.id, e]));
  const added = second.atlas.world.elements.filter((e) => !was.has(e.id)).map((e) => e.names[0]).sort();
  assert.deepEqual(added, ['Bram', 'a steel anchor']);
  for (const [id, e] of was) {
    const now = second.atlas.world.elements.find((x) => x.id === id)!;
    assert.deepEqual([now.kind, now.names, now.status], [e.kind, e.names, e.status]);
  }
  // the scenes that did not change hold the same entries
  for (const k of [0, 1]) assert.deepEqual(second.atlas.world.scenes[k].elements, first.atlas.world.scenes[k].elements);
});

test('the same draft again changes nothing and asks nothing', () => {
  const one = input(ONE);
  const found = itemsOf(one.script.blocks);
  const first = finish(one, [answerOf(found.items)]);
  const again = { ...one, parent: first.atlas, key: first.key };
  const later = laterDraft(itemsOf(one.script.blocks), first.atlas, prepare(again).toRead);
  assert.deepEqual([later.fresh, later.gone, later.found.questions], [[], [], []]);
});

test('a thing left out stays out when a speaker has the same name', () => {
  const text = `INT. HALL - DAY\n\nAda picks up the phone.\n\nPHONE\nHello?\n\nINT. DOCK - DAY\n\nAda drops the phone.\n\nADA\nGone.\n`;
  const one = input(text);
  const { items } = itemsOf(one.script.blocks);
  const phone = items.find((x) => x.name === 'the phone' && !x.speaker);
  if (phone) phone.keep = false;
  const first = finish(one, [answerOf(items)]);
  const later = laterDraft(itemsOf(one.script.blocks), first.atlas, []);
  assert.deepEqual(later.found.items.filter((x) => x.keep && x.name === 'the phone'), []);
});

test('two things under one name, told apart in the earlier draft, stay two with their identifiers', () => {
  const text = `INT. HALL - DAY\n\nAda drops a rope bag.\n\nINT. YARD - DAY\n\nBram lifts a rope bag.\n\nEXT. PIER - DAY\n\nAda waits.\n`;
  const one = input(text);
  const found = itemsOf(one.script.blocks, { 'a-one-match': false });
  const [a, b] = found.items.filter((x) => /rope bag/.test(x.name));
  const mentions = new Map(found.mentions.map((m) => [m.id, m] as const));
  const first = finish(one, [answerOf(found.items, { apart: [[a.id, b.id]], mentions })]);
  const bags = (w: typeof first) => w.atlas.world.elements.filter((e) => e.status !== 'retired' && /rope bag/.test(e.names[0])).map((e) => e.id);
  assert.equal(bags(first).length, 2);
  const two = { ...input(text.replace('Ada waits.', 'Ada grips an oar.')), parent: first.atlas, key: first.key };
  const later = laterDraft(itemsOf(two.script.blocks, { 'a-one-match': false }), first.atlas, prepare(two).toRead);
  const second = finish(two, [answerOf(later.found.items, { mentions: new Map(later.found.mentions.map((m) => [m.id, m] as const)) })]);
  assert.deepEqual(second.report.guard, []);
  assert.deepEqual(bags(second).sort(), bags(first).sort());
  for (const k of [0, 1]) assert.deepEqual(second.atlas.world.scenes[k].elements, first.atlas.world.scenes[k].elements);
});

test('a named action is a kind, each time it is done is one of that kind, and a later draft keeps them apart', () => {
  const scene = (place: string, line: string): string => `INT. ${place} - DAY\n\n${line}\n\nADA\nAgain.\n`;
  const studio = scene('STUDIO', 'Ada lands a high kick.'), hall = scene('HALL', 'Bram lands a high kick.'), yard = scene('YARD', 'Ada tries a high kick and falls.');
  const one = input([studio, hall].join('\n'));
  const found = itemsOf(one.script.blocks);
  const keep = found.items.find((x) => /high kick/.test(x.name))!;
  Object.assign(keep, { keep: true, essential: 'person' });
  const by = (f: typeof found) => ({ mentions: new Map(f.mentions.map((m) => [m.id, m] as const)) });
  const first = finish({ ...one, made: { depth: 'inventory', elements: 'mix', essential: 'mix' } }, [answerOf(found.items, by(found))]);
  assert.deepEqual([first.report.guard, first.report.unsure.leftOut], [[], []]);
  const kicks = (w: typeof first) => w.atlas.world.elements.filter((e) => e.kind === 'action' && e.status !== 'retired');
  const at = (w: typeof first, id: string) => w.atlas.world.scenes.flatMap((s, i) => (s.elements.some((x) => x.element === id) ? [i + 1] : []));
  const kind = kicks(first).find((e) => e.is_kind)!;
  const each = kicks(first).filter((e) => !e.is_kind);
  assert.deepEqual([at(first, kind.id), each.map((e) => at(first, e.id)), each.map((e) => e.member_of)], [[], [[1], [2]], [[kind.id], [kind.id]]]);
  assert.ok(kicks(first).every((e) => e.essential && e.essential_by === 'person'));

  const two = { ...input([studio, yard, hall].join('\n')), parent: first.atlas, key: first.key };
  const plan = prepare(two);
  assert.deepEqual([plan.toRead, plan.from.map((s) => s && first.atlas.world.scenes.findIndex((x) => x.id === s) + 1)], [[1], [1, null, 2]]);
  const later = laterDraft(itemsOf(two.script.blocks), first.atlas, plan.toRead, plan.from);
  assert.deepEqual(later.gone, []);
  const second = finish({ ...two, made: { depth: 'inventory', elements: 'mix', essential: 'mix' } }, [answerOf(later.found.items, by(later.found))]);
  assert.deepEqual(second.report.guard, []);
  assert.deepEqual(kicks(second).filter((e) => e.is_kind).map((e) => e.id), [kind.id]);
  assert.deepEqual(each.map((e) => at(second, e.id)), [[1], [3]]);
  const fresh = kicks(second).filter((e) => !each.some((x) => x.id === e.id) && e.id !== kind.id);
  assert.deepEqual(fresh.map((e) => [at(second, e.id), e.member_of]), [[[2], [kind.id]]]);
});

test('what a person says of an action done in several scenes holds for each time it is done', () => {
  const scene = (place: string, line: string): string => `INT. ${place} - DAY\n\n${line}\n\nADA\nAgain.\n`;
  const one = input([scene('STUDIO', 'Ada lands a high kick.'), scene('HALL', 'Bram lands a high kick.'), scene('YARD', 'Ada tries a low kick.')].join('\n'));
  const found = itemsOf(one.script.blocks);
  const [high, low] = ['high kick', 'low kick'].map((n) => found.items.find((x) => x.name.endsWith(n))!);
  for (const x of [high, low]) Object.assign(x, { keep: true, kind: 'action', essential: 'person' });
  const made = finish(one, [answerOf(found.items, { apart: [[high.id, low.id]], kinds: [{ name: 'kick', members: [high.id, low.id] }], mentions: new Map(found.mentions.map((m) => [m.id, m] as const)) })]);
  assert.deepEqual(made.report.guard, []);
  const actions = made.atlas.world.elements.filter((e) => e.kind === 'action');
  const kind = (name: string) => actions.find((e) => e.is_kind && e.names[0].endsWith(name))!.id;
  const each = actions.filter((e) => !e.is_kind);
  assert.equal(each.length, 3);
  assert.ok(each.every((e) => e.member_of?.includes(actions.find((x) => x.is_kind && x.names[0] === 'kick')!.id)));
  assert.equal(each.filter((e) => e.member_of?.includes(kind('high kick'))).length, 2);
  assert.deepEqual(actions.filter((e) => e.is_kind).map((e) => e.names[0]).sort(), ['high kick', 'kick']);
  // each one is in its own scene, though the pages use the same words for it
  for (const e of each) assert.equal(made.atlas.world.scenes.filter((s) => s.elements.some((x) => x.element === e.id)).length, 1);
});

test('something that happens is an event: one element in every scene that names it, and kept by a later draft', () => {
  const scene = (place: string, line: string): string => `INT. ${place} - DAY\n\n${line}\n\nADA\nAgain.\n`;
  const studio = scene('STUDIO', 'The power cut hits. Ada holds a brass lantern.'), hall = scene('HALL', 'The power cut goes on.'), yard = scene('YARD', 'Bram waits.');
  const one = input([studio, hall].join('\n'));
  const found = itemsOf(one.script.blocks);
  const cut = found.items.find((x) => /power cut/i.test(x.name))!;
  Object.assign(cut, { keep: true, kind: 'event', essential: 'person' });
  const by = (f: typeof found) => ({ mentions: new Map(f.mentions.map((m) => [m.id, m] as const)) });
  const made = { depth: 'inventory', elements: 'mix', essential: 'mix' } as const;
  const first = finish({ ...one, made }, [answerOf(found.items, by(found))]);
  assert.deepEqual([first.report.guard, first.report.unsure.leftOut], [[], []]);
  const events = (w: typeof first) => w.atlas.world.elements.filter((e) => e.kind === 'event' && e.status !== 'retired');
  const at = (w: typeof first, id: string) => w.atlas.world.scenes.flatMap((s, i) => (s.elements.some((x) => x.element === id) ? [i + 1] : []));
  assert.deepEqual(events(first).map((e) => [e.essential, e.essential_by, at(first, e.id)]), [[true, 'person', [1, 2]]]);

  const two = { ...input([studio, yard, hall].join('\n')), parent: first.atlas, key: first.key };
  const plan = prepare(two);
  const later = laterDraft(itemsOf(two.script.blocks), first.atlas, plan.toRead, plan.from);
  const second = finish({ ...two, made }, [answerOf(later.found.items, by(later.found))]);
  assert.deepEqual(second.report.guard, []);
  assert.deepEqual(events(second).map((e) => [e.id, at(second, e.id)]), [[events(first)[0].id, [1, 3]]]);
});
