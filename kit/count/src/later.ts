// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A LATER DRAFT, FROM THE ATLAS OF THE EARLIER ONE. The count reads the new draft whole, as it reads a first one. Then
// what the earlier Atlas settled is put over what the rules say, so a person does not make the same corrections twice:
//
//   joined     two names of one element in the earlier Atlas are one entry here
//   kind       an entry the earlier Atlas lists has the kind it has there, and is kept
//   left out   an entry seen only in scenes that did not change, and not in the earlier Atlas, was left out of it, and
//              is left out again
//   settled    a pair is asked only when one of the two is new, and named in a scene that changed
//
// What is new comes from the scenes that changed, by the rules. An entry of the earlier Atlas is handed to the issuer
// under that element's own handle, so finish() gives it the identifier it had (3.6).

import type { Atlas } from '../../issuer/src/atlas.ts';
import { kindNow, knownElements, subtypeOf } from '../../issuer/src/pass.ts';
import type { Item, ItemKind, Items } from './reading.ts';
import { norm } from './watch.ts';

export interface Later {
  found: Items;
  /** entries that take their kind and their names from the earlier Atlas */
  known: number;
  /** entries left out again */
  leftOut: number;
  /** entries the earlier Atlas does not have, kept by the rules */
  fresh: number[];
  /** the earlier Atlas's live elements that no entry of the new draft names */
  gone: string[];
}

const PEOPLE = new Set<ItemKind>(['character', 'group']);
const sortOf = (k: ItemKind): string => (PEOPLE.has(k) ? 'people' : k === 'place' ? 'place' : k === 'action' || k === 'sound' || k === 'event' ? 'happening' : 'thing');

/** `changed`: the scenes to read again, from 0, and `from`: the earlier Atlas's scene that each scene of the new draft
 *  is, both as the issuer's prepare() gives them. */
export function laterDraft(found: Items, earlier: Atlas, changed: readonly number[], from: ReadonlyArray<string | null> = []): Later {
  const live = earlier.world.elements.filter((e) => e.status !== 'retired' && e.kind !== 'world-rule');
  const kindOf = (e: (typeof live)[number]): ItemKind => (subtypeOf(e.subtype) ?? (kindNow(e.kind) as ItemKind));
  // the times a named action is done, each one of its kind: the kind is what the new draft's name finds
  const byIdent = new Map(live.map((e) => [e.id, e] as const));
  const takeOf = (e: (typeof live)[number]): string | undefined => (e.kind === 'action' && !e.is_kind ? e.member_of?.find((id) => byIdent.get(id)?.names.some((n) => norm(n) === norm(e.names[0]))) : undefined);
  // whoever went through the earlier Atlas's list for what is essential has settled it for what is in it
  const wentThrough = earlier.work.made?.essential;
  const settledTags = wentThrough === 'person' || wentThrough === 'mix' || wentThrough === 'model';
  const byName = new Map<string, (typeof live)[number][]>();
  for (const e of live) if (!takeOf(e)) for (const n of e.names) byName.set(norm(n), [...new Set([...(byName.get(norm(n)) ?? []), e])]);
  const handle = new Map(knownElements(earlier).map((k) => [k.id, k.handle] as const));
  const isNew = new Set(changed.map((k) => k + 1));

  // a name with an entry of its own sort in this draft is that entry's: the phone that rings is not the person PHONE
  const has = new Set(found.items.flatMap((x) => [x.name, ...x.also].map((said) => `${sortOf(x.kind)} ${norm(said)}`)));

  const first = new Map<string, Item>();
  /** the one element of the earlier Atlas with an entry's name: of its own sort first, and none when two fit */
  const elementOf = (x: Item) => {
    for (const said of [x.name, ...x.also]) {
      const all = byName.get(norm(said)) ?? [];
      const own = all.filter((e) => sortOf(kindOf(e)) === sortOf(x.kind));
      const fits = own.length ? own : x.speaker || x.heads.length ? [] : all.filter((e) => !has.has(`${sortOf(kindOf(e))} ${norm(said)}`));
      if (fits.length === 1) return fits[0];
      // two things under one name there (two rope bags, told apart by a person): in page order, each to its own
      if (fits.length > 1 && fits.every((e) => e.kind === fits[0].kind && e.subtype === fits[0].subtype)) return fits.find((e) => !first.has(e.id)) ?? fits[0];
    }
    return undefined;
  };

  const now = new Map<number, number>();
  const settled = new Set<number>();
  const items: Item[] = [];
  let leftOut = 0;
  // the people who speak and the places of the headings first, so another name joins them and not the other way round
  const order = [...found.items.filter((x) => x.speaker || x.heads.length), ...found.items.filter((x) => !x.speaker && !x.heads.length)];
  for (const was of order) {
    const x: Item = { ...was, heads: [...was.heads], also: [...was.also], scenes: [...was.scenes], mentions: [...was.mentions] };
    const e = elementOf(x);
    if (!e) {
      if (x.keep && !x.speaker && !x.heads.length && x.scenes.every((s) => !isNew.has(s))) {
        Object.assign(x, { keep: false, why: 'left out of the earlier Atlas, and its scenes did not change' });
        leftOut++;
      }
      items.push(x);
      continue;
    }
    settled.add(x.id);
    // a name the earlier Atlas gives to something else stays with that; with it, the identifier could be either's
    const theirs = (said: string): boolean => { const all = byName.get(norm(said)); return !!all && !all.includes(e); };
    if (!x.speaker && !x.heads.length) {
      const names = [x.name, ...x.also].filter((said) => !theirs(said));
      [x.name, x.also] = [names[0], names.slice(1)];
    } else x.also = x.also.filter((said) => !theirs(said));
    const top = first.get(e.id);
    if (top && x.speaker && top.speaker) {
      // a speaker keeps an entry for each cue; `same` says whose it is
      if (x.same === undefined && top.id !== x.id) x.same = top.id;
      items.push(x);
    } else if (top && !(x.heads.length && top.speaker)) {
      now.set(x.id, top.id);
      top.also.push(...[x.name, ...x.also].filter((n) => ![top.name, ...top.also].includes(n)));
      top.heads.push(...x.heads.filter((h) => !top.heads.includes(h)));
      top.scenes = [...new Set([...top.scenes, ...x.scenes])].sort((a, b) => a - b);
      top.mentions.push(...x.mentions);
    } else {
      if (!x.speaker) x.known = handle.get(e.id);
      if (!x.speaker && !x.heads.length) x.kind = kindOf(e);
      Object.assign(x, { keep: true, why: `${x.why}; in the earlier Atlas` });
      if (e.is_kind) x.kindOf = true;
      if (e.one_per_scene) x.perScene = true;
      if (settledTags) x.essential = e.essential ? (e.essential_by === 'rules' ? 'rules' : 'person') : 'no';
      const takes = e.kind === 'action' && !e.is_kind ? [e] : live.filter((y) => takeOf(y) === e.id);
      if (takes.length) {
        x.takes = {};
        from.forEach((id, k) => {
          const there = id && earlier.world.scenes.find((s) => s.id === id)?.elements.map((y) => y.element);
          const take = there && takes.find((y) => there.includes(y.id));
          if (x.takes && (take || !isNew.has(k + 1))) x.takes[k + 1] = take ? (handle.get(take.id) as string) : null;
        });
      }
      first.set(e.id, x);
      items.push(x);
    }
  }
  const place = new Map(found.items.map((x, i) => [x.id, i] as const));
  items.sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0));
  const id = (n: number): number => now.get(n) ?? n;
  const questions = found.questions
    .filter((q) => isNew.has(q.scene) && !(settled.has(q.a) && settled.has(q.b)))
    .map((q) => ({ ...q, a: id(q.a), b: id(q.b) }))
    .filter((q) => q.a !== q.b);
  return {
    found: { ...found, items, questions },
    known: settled.size,
    leftOut,
    fresh: items.filter((x) => x.keep && !settled.has(x.id)).map((x) => x.id),
    gone: live.filter((e) => !first.has(e.id) && !first.has(takeOf(e) ?? '')).map((e) => e.names[0]),
  };
}
