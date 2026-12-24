// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// POSSIBLY MISSED: a person or a thing the count reached in three scenes
// or more, that the Atlas lists under no name. It is a list for a person to look at, not a correction: a word can stand
// in three scenes and not be an element ("the door" of three different rooms), and the list says so by being short and
// by giving the scenes.
//
// An element covers a name when one of its names is the same words (less the, a, his...), or has the same last word
// ("the brass key" covers "the key"). The people who speak and the places the headings name are always listed, so only
// the other people and the things are looked at.

import type { ScriptBlock } from '../../issuer/src/blocks.ts';
import { countReading, type CountReading } from './reading.ts';
import { norm } from './watch.ts';
import { ABSTRACT, inDictionary, nounType } from './wordnet.ts';

export interface Missed {
  /** the name the pages use most for it */
  name: string;
  /** the other names */
  also: string[];
  kind: 'character' | 'group' | 'place' | 'thing' | 'clothing' | 'vehicle' | 'unsorted';
  /** the scenes it stands in, from 1 */
  scenes: number[];
}

const KIND = { person: 'character', animal: 'character', group: 'group', worn: 'clothing', vehicle: 'vehicle', held: 'thing', object: 'thing', spot: 'place', thing: 'unsorted' } as const;
const last = (s: string): string => norm(s).split(' ').pop() ?? '';

/** `counted` is the count of these same pages when the caller already has it, so the pages are not counted twice. */
export function possiblyMissed(
  blocks: readonly ScriptBlock[],
  atlas: { world: { elements: ReadonlyArray<{ names?: readonly string[]; status?: string }> } },
  minScenes = 3,
  counted: Pick<CountReading, 'mentions' | 'watched'> = countReading(blocks),
): Missed[] {
  const { mentions, watched } = counted;
  const listed = new Set<string>();
  const heads = new Set<string>();
  for (const e of atlas.world.elements) {
    if (e.status === 'retired') continue;
    for (const n of e.names ?? []) {
      listed.add(norm(n));
      heads.add(last(n));
    }
  }
  const byId = new Map(mentions.map((m) => [m.id, m] as const));
  const speakers = [...new Set(mentions.filter((m) => m.src === 'cue').map((m) => norm(m.text)))].filter(Boolean);
  const out: Missed[] = [];
  for (const g of watched.groups) {
    if (!g.keep || g.abstract || g.kind === 'character' || g.kind === 'place' || g.scenes.length < minScenes) continue;
    const said = new Map<string, number>();
    for (const id of g.members) {
      const m = byId.get(id);
      if (m?.src === 'phrase') said.set(m.text, (said.get(m.text) ?? 0) + 1);
    }
    const names = [...said].sort((a, b) => b[1] - a[1]).map(([s]) => s);
    if (!names.length || names.some((s) => listed.has(norm(s)) || heads.has(last(s)))) continue;
    // a speaker's name and a word after it is that person doing something ("Alpha lunges"), not a thing
    if (names.every((s) => speakers.some((c) => norm(s).startsWith(c + ' ')))) continue;
    // a word for an act or an event by its first meaning (work, a stop), or one no dictionary has, that the
    // pages mostly write without "the", an owner's name or another noun: it is what somebody does, not a thing
    if (g.kind === 'thing') {
      const ms = g.members.map((id) => byId.get(id)).filter((m) => m?.src === 'phrase');
      const loose = ms.filter((m) => !m!.name && (!m!.compound || nounType(m!.head) === 'act') && !m!.owner && (m!.det === null || /^(a|an|another)$/.test(m!.det) || (nounType(m!.head) === 'act' && /^(his|her|their|my|your|our)$/.test(m!.det))) && (ABSTRACT.has(nounType(m!.head) ?? '') || !inDictionary(m!.head)));
      if (loose.length * 2 >= ms.length) continue;
    }
    // a joined word no dictionary has, of no known kind (a step in a dance, a hold in a sport), is seldom a thing
    if (g.kind === 'thing' && names.every((s) => last(s) !== '' && /-[\p{L}]+$/u.test(s.trim()) && !g.held && !g.worn)) continue;
    const seen = new Set<string>();
    const distinct = names.filter((s) => !seen.has(norm(s)) && seen.add(norm(s)));
    out.push({ name: distinct[0], also: distinct.slice(1), kind: KIND[g.kind], scenes: g.scenes });
  }
  return out.sort((a, b) => b.scenes.length - a.scenes.length || a.scenes[0] - b.scenes[0]);
}
