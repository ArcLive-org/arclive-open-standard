// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE SORTED COUNT: the middle step between the rules and a full reading. The count finds every name on the pages, and the
// rules settle the people who speak and the places of the headings. A model is then asked one short code for each other
// name: what sort of thing it is, and whether it is new or one that is already on the list. It never writes a name of its
// own, so nothing can be in the list that is not on the pages. A last question looks over the finished list for entries
// that are one and the same.
//
// Everything here is code: cutting the pages into parts, writing each question, checking that every number came back,
// asking again for the ones that did not, and building the list. Which model answers is the caller's choice: `ask` takes a
// question and gives back the answer. What comes out is a list of items like the rules' own (reading.ts), so the same code
// writes the reading and the baseline issuer's finish() makes the Atlas. It goes as far as depth `inventory`.

import type { ScriptBlock } from '../../issuer/src/blocks.ts';
import type { Mention } from './count.ts';
import { essentials, itemsOf, type Item, type ItemKind, type Items } from './reading.ts';
import { norm } from './watch.ts';
import { nounType } from './wordnet.ts';

/** a question goes in, the model's answer comes out */
export type Ask = (question: string) => Promise<string>;

type Code = 'p' | 'g' | 'l' | 't' | 'f' | 'n' | 'c' | 'v';
const KIND: Record<Code, ItemKind> = { p: 'character', g: 'group', l: 'place', t: 'thing', f: 'furnishing', n: 'greenery', c: 'clothing', v: 'vehicle' };

/** WHAT EACH PART IS ASKED. What an element is follows section 5.1 of the specification. */
export const SORT_INSTRUCTIONS = `You sort the names a program found in a screenplay into a list of what is in its world: people, groups, places, things, clothing and vehicles. The program has put a number in front of each name, in the script's own lines: "She lifts [41 the brass lamp]." Only action lines are shown; the speech is left out.

For every number, write one line with the number and one code. Write nothing else: no words, no reasons.

  41 p     a person, or an animal or machine that acts as one, not on the list yet
  41 g     a group of people, not on the list yet
  41 l     a place, or a place inside another place, not on the list yet
  41 t     a thing, not on the list yet
  41 f     a furnishing, a thing that furnishes a place (a mantle, a bench, a curtain), not on the list yet
  41 n     greenery, plants and ground (a hedge, a heap of rocks), not on the list yet
  41 c     clothing: anything made to be worn, and what is worn with it; not on the list yet
  41 v     a vehicle, not on the list yet
  41 =8    the same person, place or thing as number 8, which is on the list or comes earlier on these pages
  41 t?8   new, and perhaps the same as 8: the pages do not settle it
  41 x     not an element

WHAT IS AN ELEMENT. If the pages make it part of the story's world, it is an element, whether or not anybody touches it and whether or not it matters: the people who walk past, a lamp in the corner, a row of trees. A thing is anything a person can hold, use or run into.
Not an element (x) is only what is no person, place or thing: a turn of phrase (a comparison, a quantity, a time, a word that does not say which thing is meant, such as "something"); a feeling or a look; a camera direction; a part of a body that is still on the body, or a mark on one. An act, a sound, the weather and anything else that happens is not a thing: x. A part of a thing that is already listed is no entry of its own: x.

WHAT MAKES TWO NAMES ONE. Look for a match on the list and earlier on these pages before you call anything new.
- A person named by a role, an age or a description is the person already listed when the pages show it is the same one.
- A thing named again with the, his, her or no article is the same thing when its describing words agree. Named with a or an in a later scene, it is the earlier one when only one could be meant.
- Different owners, colors or sizes, or the word "another", make two things.
- A place named again, at another time or in other words, is the same place. "the porch" is the one porch.
- A group is the same group when it is the same people.`;

/** WHAT IS ASKED OF THE FINISHED LIST. */
export const LAST_INSTRUCTIONS = `This is a finished list of the people, groups, places, things, clothing and vehicles in one screenplay. Each line has a number, a kind (p person, g group, l place, t thing, f furnishing, n greenery, c clothing, v vehicle), the names the pages use, and the scenes it is in. "speaks" marks a name from a speech, "heading" a name from a scene heading. Lines of one kind that end in the same word stand together.

It has two faults to mend. Some entries were listed twice, under two names or in two scenes. A few are not elements at all. For each of these write one line, and nothing else: no words, no reasons.
  41=8     41 and 8 are the same one
  41?8     they may be the same one, and the list does not settle it
  41 x     41 is not an element

THE SAME ONE
- The same words in two scenes are one thing, unless owners, colors or sizes differ.
- A place at a later time, from another side, or spelled another way is one place. Two names for one room are one place. A room is not the building it is in.
- A speaker's voice, a misspelled name, and a name with a title or an age before it are that speaker, unless both are clearly on the list as two people.
- A person described by a role or an age may be a person who has a name. Join them when the scenes and the words make it plain; otherwise write "?".
- Two things of one sort with different owners are two.

NOT AN ELEMENT
- A heading that is no place: a line of speech, a person's name or a stray word that was read as a heading.
- A turn of phrase, a feeling, a camera direction, a part of a body that is still on the body, and a part of a thing that is on the list.
That something is only scenery or background is no reason to take it off.
Go through the whole list, kind by kind.`;

/** how many names a part holds, more or less: whole scenes, and a longer scene is cut between its paragraphs */
export const PART = 240;
/** how many times a part is asked for the numbers that did not come back, after the first time */
const AGAIN = 3;

/** one name in one scene */
interface Entry {
  n: number;
  scene: number;
  para: number;
  name: string;
  mentions: string[];
}
/** one line of the list */
interface Listed {
  n: number;
  name: string;
  also: string[];
  code: Code;
  scenes: number[];
  mentions: string[];
  /** a person who speaks, or a heading's place: the rules' own item, and the ones joined to it */
  from: Item[];
  /** entries it may be the same as */
  maybe: number[];
}
export interface Part {
  scenes: number[];
  paras: number[];
  entries: Entry[];
}
export interface Work {
  found: Items;
  blocks: readonly ScriptBlock[];
  /** the people who speak and the places of the headings: on the list before the first question */
  first: Listed[];
  parts: Part[];
  sceneOf: number[];
}

const speaks = (x: Listed): boolean => x.from.some((i) => i.speaker);
const heading = (x: Listed): boolean => x.from.some((i) => i.heads.length);

/** The names to sort, in parts. */
export function sortWork(blocks: readonly ScriptBlock[], size = PART): Work {
  const found = itemsOf(blocks);
  const byId = new Map(found.mentions.map((m) => [m.id, m] as const));
  const kindOf = new Map(found.watched.groups.map((g) => [g.g, g.kind] as const));
  // a cue that is a sort of person and no name (MAN, SECOND CLERK): the rules join any man to it, so its phrases are asked about
  const sort = (name: string): boolean => nounType(norm(name).split(' ').pop() ?? '') === 'person';
  const named = new Set(found.items.filter((x) => x.speaker && !sort(x.name)).map((x) => x.id));
  const byItem = new Map(found.items.map((x) => [x.id, x] as const));
  const top = (x: Item): Item => (x.same !== undefined && byItem.has(x.same) ? top(byItem.get(x.same) as Item) : x);
  const first: Listed[] = [];
  let n = 1;
  for (const x of found.items) {
    if (x.same !== undefined || !(x.speaker || (x.kind === 'place' && x.heads.length))) continue;
    const all = found.items.filter((y) => top(y).id === x.id);
    first.push({
      n: n++,
      name: x.name,
      also: [],
      code: x.speaker ? 'p' : 'l',
      scenes: [...new Set(all.flatMap((y) => y.scenes))].sort((a, b) => a - b),
      // a phrase the rules joined to a heading's place is asked about; one they joined to a named speaker is not
      mentions: all.flatMap((y) => y.mentions).filter((id) => byId.get(id)?.src !== 'phrase' || named.has(found.watched.of[id])),
      from: all,
      maybe: [],
    });
  }
  const seen = new Map<string, Entry>();
  const entries: Entry[] = [];
  for (const m of found.mentions) {
    const g = found.watched.of[m.id];
    if (m.src !== 'phrase' || (kindOf.get(g) === 'character' && named.has(g))) continue;
    const k = `${m.scene}|${norm(m.text)}`;
    const e = seen.get(k);
    if (e) {
      e.mentions.push(m.id);
      continue;
    }
    const made: Entry = { n: n++, scene: m.scene, para: m.para, name: m.text.replace(/\s+/g, ' ').trim(), mentions: [m.id] };
    seen.set(k, made);
    entries.push(made);
  }
  const sceneOf: number[] = [];
  let s = 0;
  blocks.forEach((b, i) => {
    if (b.kind === 'scene') s++;
    sceneOf[i] = s;
  });
  const byPara = new Map<number, Entry[]>();
  const inScene = new Map<number, number>();
  for (const e of entries) {
    byPara.set(e.para, [...(byPara.get(e.para) ?? []), e]);
    inScene.set(e.scene, (inScene.get(e.scene) ?? 0) + 1);
  }
  const parts: Part[] = [];
  let cur: Part = { scenes: [], paras: [], entries: [] };
  const close = (): void => {
    if (cur.entries.length) parts.push(cur);
    cur = { scenes: [], paras: [], entries: [] };
  };
  blocks.forEach((b, i) => {
    if (b.kind === 'scene' && cur.entries.length && cur.entries.length + (inScene.get(sceneOf[i]) ?? 0) > size) close();
    const es = byPara.get(i) ?? [];
    if (cur.entries.length && cur.entries.length + es.length > size * 1.25) close();
    if (b.kind !== 'scene' && b.kind !== 'action') return;
    if (!cur.scenes.includes(sceneOf[i])) cur.scenes.push(sceneOf[i]);
    cur.paras.push(i);
    cur.entries.push(...es);
  });
  close();
  return { found, blocks, first, parts, sceneOf };
}

/** the pages of a part, with each name's number in place: "wears a [41 leather helmet]" */
function pages(w: Work, p: Part): string {
  const span = new Map(w.found.mentions.map((m) => [m.id, m.span] as const));
  const byPara = new Map<number, Entry[]>();
  for (const e of p.entries) byPara.set(e.para, [...(byPara.get(e.para) ?? []), e]);
  const marked = (i: number): string => {
    let t = w.blocks[i].text;
    const here = (byPara.get(i) ?? []).map((e) => ({ n: e.n, at: span.get(e.mentions[0]) as [number, number] })).sort((x, y) => y.at[0] - x.at[0]);
    for (const { n, at: [a, z] } of here) t = `${t.slice(0, a)}[${n} ${t.slice(a, z)}]${t.slice(z)}`;
    return t;
  };
  const out: string[] = [];
  let scene = -1;
  for (const i of p.paras) {
    const b = w.blocks[i];
    if (w.sceneOf[i] !== scene) {
      scene = w.sceneOf[i];
      const head = b.kind === 'scene' ? marked(i) : ([...w.blocks.slice(0, i)].reverse().find((x) => x.kind === 'scene')?.text ?? '');
      const place = w.first.find((x) => heading(x) && x.scenes.includes(scene));
      out.push(`\nSCENE ${scene}: ${head.replace(/\s+/g, ' ')}${place ? ` (place ${place.n})` : ''}`);
    }
    if (b.kind !== 'scene') out.push(marked(i).replace(/\s+/g, ' ').trim());
  }
  return out.join('\n').trim();
}

const scenesOf = (s: readonly number[]): string => {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`);
    i = j;
  }
  return out.length > 6 ? [...out.slice(0, 3), '...', ...out.slice(-2)].join(',') : out.join(',');
};
const line = (x: Listed): string => `${x.n} ${x.code} ${x.name}${x.also.length ? ` / ${x.also.slice(0, 3).join(' / ')}` : ''} | ${speaks(x) ? 'speaks | ' : ''}${heading(x) ? 'heading | ' : ''}${scenesOf(x.scenes)}`;

/** One part's question: the instructions, the list so far, and the pages. With `only`, the numbers that did not come back. */
export function sortQuestion(w: Work, p: Part, list: readonly Listed[], only?: readonly number[]): string {
  const [a, z] = [p.entries[0].n, p.entries[p.entries.length - 1].n];
  return `${SORT_INSTRUCTIONS}\n\nTHE LIST SO FAR (number, kind, names | scenes):\n${list.map(line).join('\n')}\n\nTHE PAGES:\n${pages(w, p)}\n\n${
    only ? `Answer only these numbers, one line each: ${only.join(' ')}` : `Answer every number from ${a} to ${z}, one line each, ${p.entries.length} lines.`
  }`;
}

export type Sorting = { what: 'no' } | { what: 'new'; code: Code; maybe?: number } | { what: 'same'; as: number };
/** THE ANSWERS THAT CAN BE USED, added to the ones a part already has: a number of this part, a known code, and a reference
 *  to a number that is an element. Anything else counts as not answered, and is asked again. */
export function readSorting(text: string, p: Part, list: readonly Listed[], got: ReadonlyMap<number, Sorting> = new Map()): Map<number, Sorting> {
  const want = new Set(p.entries.map((e) => e.n));
  const said = new Map<number, Sorting>();
  for (const m of text.matchAll(/(?:^|[\s,;])(\d+)\s*[:.]?\s*(?:=\s*(\d+)|([pgltfncvx])(?:\s*\?\s*(\d+))?)(?![\w])/g)) {
    const n = Number(m[1]);
    if (!want.has(n) || said.has(n) || got.has(n)) continue;
    if (m[2]) said.set(n, { what: 'same', as: Number(m[2]) });
    else if (m[3] === 'x') said.set(n, { what: 'no' });
    else said.set(n, { what: 'new', code: m[3] as Code, ...(m[4] ? { maybe: Number(m[4]) } : {}) });
  }
  const listed = new Set(list.map((x) => x.n));
  const isElement = (n: number, seen = new Set<number>()): boolean => {
    if (listed.has(n)) return true;
    if (seen.has(n)) return false;
    seen.add(n);
    const a = said.get(n) ?? got.get(n);
    return !!a && (a.what === 'new' || (a.what === 'same' && isElement(a.as, seen)));
  };
  for (const [n, a] of [...said]) {
    if (a.what === 'same' && (a.as === n || !isElement(a.as))) said.delete(n);
    if (a.what === 'new' && a.maybe !== undefined && (a.maybe === n || !isElement(a.maybe))) delete a.maybe;
  }
  return new Map([...got, ...said]);
}

function join(x: Listed, y: Pick<Listed, 'name' | 'also' | 'scenes' | 'mentions' | 'maybe' | 'from'>): void {
  for (const s of [y.name, ...y.also]) if (![x.name, ...x.also].some((o) => norm(o) === norm(s))) x.also.push(s);
  x.scenes = [...new Set([...x.scenes, ...y.scenes])].sort((a, b) => a - b);
  x.mentions.push(...y.mentions);
  x.maybe.push(...y.maybe);
  x.from.push(...y.from);
}

/** a part's answers put on the list */
function add(list: Listed[], p: Part, got: ReadonlyMap<number, Sorting>): void {
  const by = new Map(list.map((x) => [x.n, x] as const));
  for (const e of p.entries) {
    const a = got.get(e.n);
    if (a?.what !== 'new') continue;
    const x: Listed = { n: e.n, name: e.name, also: [], code: a.code, scenes: [e.scene], mentions: [...e.mentions], from: [], maybe: a.maybe !== undefined ? [a.maybe] : [] };
    list.push(x);
    by.set(e.n, x);
  }
  for (const e of p.entries) {
    let a = got.get(e.n);
    if (a?.what !== 'same') continue;
    // "=8" may point at a number that is itself "=3": readSorting() made sure each chain ends at an entry
    let to = e.n;
    while (a?.what === 'same' && !by.has(to)) {
      to = a.as;
      a = got.get(to);
    }
    join(by.get(to) as Listed, { name: e.name, also: [], scenes: [e.scene], mentions: e.mentions, from: [], maybe: [] });
  }
}

/** The question about the finished list, in an order that puts what may be one thing side by side: by kind, then by the
 *  last word of the name. A thing, a furnishing and greenery stand together, since one may be listed as another. */
export function lastQuestion(list: readonly Listed[]): string {
  const rank = (c: Code): number => 'pgltcv'.indexOf(c === 'f' || c === 'n' ? 't' : c);
  const end = (x: Listed): string => (norm(x.name).split(' ').pop() ?? '').replace(/s$/, '');
  const beside = [...list].sort((a, b) => rank(a.code) - rank(b.code) || end(a).localeCompare(end(b)) || a.n - b.n);
  return `${LAST_INSTRUCTIONS}\n\nTHE LIST (number, kind, names | scenes):\n${beside.map(line).join('\n')}\n`;
}

/** what the last answer changes: "41=8" joins two entries, "41?8" leaves them apart with a question, "41 x" takes one off.
 *  A person who speaks is never taken off, and a person never becomes a heading's place. */
function lastPass(given: readonly Listed[], text: string): { list: Listed[]; joined: number; takenOff: number } {
  const by = new Map(given.map((x) => [x.n, x] as const));
  const gone = new Map<number, number>();
  const end = (n: number): number => {
    while (gone.has(n)) n = gone.get(n) as number;
    return n;
  };
  let joined = 0;
  let takenOff = 0;
  for (const m of text.matchAll(/(?:^|[\s,;])(\d+)\s*([=?])\s*(\d+)(?!\d)/g)) {
    const [a, b] = [end(Number(m[1])), end(Number(m[3]))];
    const [k, l] = [by.get(Math.min(a, b)), by.get(Math.max(a, b))];
    if (a === b || !k || !l) continue;
    if (m[2] === '?') {
      l.maybe.push(k.n);
      continue;
    }
    if ((speaks(k) && heading(l)) || (heading(k) && speaks(l))) continue;
    join(k, l);
    gone.set(l.n, k.n);
    by.delete(l.n);
    joined++;
  }
  for (const m of text.matchAll(/^\s*(\d+)\s*x\s*$/gm)) {
    const x = by.get(end(Number(m[1])));
    if (!x || speaks(x)) continue;
    by.delete(x.n);
    takenOff++;
  }
  return { list: [...by.values()], joined, takenOff };
}

export interface SortedList {
  /** the list, in the form the rules' own list has: answerOf() and peopleOf() (reading.ts) make the reading from it */
  items: Item[];
  /** pairs of entries that share a name and are two: answerOf() keeps them two */
  apart: Array<[number, number]>;
  /** pairs the pages do not settle: is this the same one? */
  questions: Array<{ a: number; b: number }>;
  mentions: Mention[];
  counts: { names: number; parts: number; askedAgain: number; joined: number; takenOff: number };
}

/** THE SORTED COUNT OF A SCRIPT. It throws when a number never comes back, so a list is whole or there is none. */
export async function sortedCount(blocks: readonly ScriptBlock[], ask: Ask, size = PART): Promise<SortedList> {
  const w = sortWork(blocks, size);
  const list = w.first.map((x) => ({ ...x }));
  let askedAgain = 0;
  for (const [i, p] of w.parts.entries()) {
    let got = readSorting(await ask(sortQuestion(w, p, list)), p, list);
    const left = (): number[] => p.entries.map((e) => e.n).filter((n) => !got.has(n));
    for (let k = 0; k < AGAIN && left().length; k++) {
      askedAgain += left().length;
      got = readSorting(await ask(sortQuestion(w, p, list, left())), p, list, got);
    }
    if (left().length) throw new Error(`The model did not sort ${left().length} of the ${p.entries.length} names in part ${i + 1} of ${w.parts.length}, after being asked ${AGAIN + 1} times. No list was made.`);
    add(list, p, got);
  }
  const names = w.parts.reduce((n, p) => n + p.entries.length, 0);
  const last = names ? lastPass(list, await ask(lastQuestion(list))) : { list, joined: 0, takenOff: 0 };
  return { ...asItems(w, last.list), counts: { names, parts: w.parts.length, askedAgain, joined: last.joined, takenOff: last.takenOff } };
}

function asItems(w: Work, list: readonly Listed[]): Omit<SortedList, 'counts'> {
  let next = Math.max(0, ...w.first.map((x) => x.n), ...w.parts.flatMap((p) => p.entries.map((e) => e.n))) + 1;
  const items: Item[] = [];
  for (const x of list) {
    const speakers = x.from.filter((i) => i.speaker);
    const heads = [...new Set(x.from.flatMap((i) => i.heads))];
    const main = speakers.find((i) => i.same === undefined) ?? speakers[0];
    items.push({ id: x.n, kind: main ? 'character' : heads.length ? 'place' : KIND[x.code], ...(main ? { speaker: main.speaker } : {}), heads, name: x.name, also: x.also, scenes: x.scenes, keep: true, why: main ? 'speaks' : heads.length ? 'a scene heading names it' : 'a model sorted it', mentions: x.mentions });
    // a speaker's other cues stay speakers of their own, each the same person as this one
    for (const s of speakers) if (s !== main) items.push({ ...s, id: next++, same: x.n });
  }
  const names = (x: Item): string[] => [x.name, ...x.also].map(norm);
  const owners = new Map<string, Item[]>();
  for (const x of items) if (x.same === undefined && !x.speaker) for (const k of new Set(names(x))) owners.set(`${x.kind} ${k}`, [...(owners.get(`${x.kind} ${k}`) ?? []), x]);
  const apart = new Map<string, [number, number]>();
  for (const xs of owners.values()) xs.forEach((a, i) => xs.slice(i + 1).forEach((b) => apart.set(`${a.id} ${b.id}`, [a.id, b.id])));
  const there = new Set(list.map((x) => x.n));
  const questions = list.flatMap((x) => [...new Set(x.maybe)].filter((a) => a !== x.n && there.has(a)).map((a) => ({ a, b: x.n })));
  return { items: essentials(items, w.found.mentions, w.blocks), apart: [...apart.values()], questions, mentions: w.found.mentions };
}
