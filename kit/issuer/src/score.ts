// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// SCORING AN ATLAS AGAINST A KEY. The key is the list of elements a person (or a checker) has settled for the same
// script: another Atlas, such as one made by hand and checked, or a plain key file:
//
//   { "arclive-key": 1, "elements": [ { "kind": "thing", "names": ["the locket", "a silver locket"], "scenes": [2, 4] } ] }
//
// where scenes are told order, from 1. An element of the Atlas lists a key element when one of its names is one of the
// key element's names, compared as the issuer compares words (case, accents and punctuation ignored); failing that,
// when the last word of a name is the last word of one of the key's names (a plural s set aside) and the two share a
// scene. Found: key elements listed at least once. Wrong: Atlas elements that list none (they may be true elements the
// key lacks: the list of them is given, for a person to look at). Twice: listings beyond the first of one key element.
// Placements: for each found key element, the scenes both put it in, and the scenes only the Atlas puts it in.

import { kindNow } from './pass.ts';

export interface KeyElement {
  kind: string;
  names: string[];
  /** told order, from 1 */
  scenes: number[];
}
export interface Key {
  elements: KeyElement[];
}
interface AtlasLike {
  world: {
    elements: ReadonlyArray<{ id: string; kind: string; names?: readonly string[]; status?: string }>;
    scenes?: ReadonlyArray<{ told_order: number; heading?: { place?: string }; elements?: ReadonlyArray<{ element: string }> }>;
  };
}
export interface KindScore {
  key: number;
  found: number;
  wrong: number;
  twice: number;
}
export interface Score {
  elements: KindScore & { listed: number };
  byKind: Record<string, KindScore>;
  placements: { key: number; found: number; onlyInAtlas: number };
  /** Atlas elements that list no key element */
  unmatched: Array<{ kind: string; names: string[] }>;
  /** key elements no Atlas element lists */
  missed: Array<{ kind: string; names: string[] }>;
}

const words = (t: string): string => t.normalize('NFKC').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const DET = /^(the|a|an|his|her|their|its|my|your|our) /;
const key = (t: string): string => words(t).replace(DET, '');
const last = (t: string): string => {
  const w = key(t).split(' ').pop() ?? '';
  return w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
};

/** an Atlas read as a key: its elements, with the scenes each stands in */
export function keyOfAtlas(atlas: AtlasLike): Key {
  const scenes = new Map<string, Set<number>>();
  for (const s of atlas.world.scenes ?? []) {
    const ids = [...(s.elements ?? []).map((e) => e.element), ...(s.heading?.place ? [s.heading.place] : [])];
    for (const id of ids) scenes.set(id, (scenes.get(id) ?? new Set()).add(s.told_order));
  }
  return {
    elements: atlas.world.elements
      .filter((e) => e.status !== 'retired')
      .map((e) => ({ kind: kindNow(e.kind), names: [...(e.names ?? [])], scenes: [...(scenes.get(e.id) ?? [])].sort((a, b) => a - b) })),
  };
}

export function score(atlas: AtlasLike, truth: Key): Score {
  const mine = keyOfAtlas(atlas).elements;
  const K = truth.elements.map((k) => ({ ...k, kind: kindNow(k.kind) }));
  const byName = new Map<string, number[]>();
  K.forEach((k, i) => {
    for (const n of k.names) byName.set(key(n), [...(byName.get(key(n)) ?? []), i]);
  });
  const listing = (e: KeyElement): number | null => {
    for (const n of e.names) {
      const hit = byName.get(key(n));
      if (hit?.length) return hit[0];
    }
    const sc = new Set(e.scenes);
    const heads = new Set(e.names.map(last).filter(Boolean));
    const near = K.findIndex((k) => k.names.some((n) => heads.has(last(n))) && (!k.scenes.length || !sc.size || k.scenes.some((s) => sc.has(s))));
    return near >= 0 ? near : null;
  };
  const per = new Map<number, number>();
  const byKind: Record<string, KindScore> = {};
  const row = (k: string): KindScore => (byKind[k] ??= { key: 0, found: 0, wrong: 0, twice: 0 });
  for (const k of K) row(k.kind).key++;
  const unmatched: Score['unmatched'] = [];
  const placements = { key: K.reduce((n, k) => n + k.scenes.length, 0), found: 0, onlyInAtlas: 0 };
  const placed = new Map<number, Set<number>>();
  for (const e of mine) {
    const i = listing(e);
    if (i === null) {
      row(e.kind).wrong++;
      unmatched.push({ kind: e.kind, names: e.names });
      continue;
    }
    per.set(i, (per.get(i) ?? 0) + 1);
    if (per.get(i)! > 1) row(K[i].kind).twice++;
    const p = placed.get(i) ?? new Set<number>();
    for (const s of e.scenes) p.add(s);
    placed.set(i, p);
  }
  for (const [i, sc] of placed) {
    const ks = new Set(K[i].scenes);
    for (const s of sc) {
      if (ks.has(s)) placements.found++;
      else placements.onlyInAtlas++;
    }
  }
  for (const i of per.keys()) row(K[i].kind).found++;
  const sum = (f: keyof KindScore): number => Object.values(byKind).reduce((n, r) => n + r[f], 0);
  return {
    elements: { key: K.length, listed: mine.length, found: sum('found'), wrong: sum('wrong'), twice: sum('twice') },
    byKind,
    placements,
    unmatched,
    missed: K.filter((_, i) => !per.has(i)).map((k) => ({ kind: k.kind, names: k.names })),
  };
}
