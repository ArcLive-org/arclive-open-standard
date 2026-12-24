// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// WHAT OTHERS ADDED, CARRIED (0.2.0 draft, 3.6 rule 7, and 14). This kit writes no namespace of its own, so it knows
// none: every block under `extensions` is carried, unchanged, to the same record in the next version. A block whose
// record left the Atlas goes, unchanged, to the top-level list `detached`. Structure records and detached blocks the
// parent held are carried as they were. None of it is read and none of it changes the document fingerprint (3.4).

import type { Atlas } from './atlas.ts';

type Blocks = Record<string, unknown>;
interface Detached {
  record: string;
  namespace: string;
  block: unknown;
}
type Labeled = Atlas & { extensions?: Blocks; structures?: unknown[]; detached?: Detached[] };
type WithId = { id: string; extensions?: Blocks };

/** Every record with an identifier that may carry extensions: elements, their variants and facts, scenes, changes. */
function records(a: Atlas): Map<string, WithId> {
  const out = new Map<string, WithId>();
  const add = (r: unknown) => {
    if (r && typeof r === 'object' && typeof (r as WithId).id === 'string') out.set((r as WithId).id, r as WithId);
  };
  for (const e of a.world.elements) {
    add(e);
    (e.variants ?? []).forEach(add);
    e.facts.forEach(add);
  }
  a.world.scenes.forEach(add);
  a.world.changes.forEach(add);
  return out;
}

export function carryLabeled(parent: Atlas | null, atlas: Atlas): { carried: number; detached: number } {
  if (!parent) return { carried: 0, detached: 0 };
  const from = parent as Labeled;
  const to = atlas as Labeled;
  let carried = 0;
  const detached: Detached[] = [...(from.detached ?? []).map((d) => structuredClone(d))];
  const known = new Set(detached.map((d) => `${d.record}|${d.namespace}`));
  if (from.extensions && Object.keys(from.extensions).length) {
    to.extensions = { ...structuredClone(from.extensions), ...(to.extensions ?? {}) };
    carried += Object.keys(from.extensions).length;
  }
  if (from.structures?.length) to.structures = [...structuredClone(from.structures), ...(to.structures ?? [])];
  const now = records(atlas);
  const leftCount = detached.length;
  for (const [id, r] of records(parent)) {
    if (!r.extensions) continue;
    const here = now.get(id);
    for (const [ns, block] of Object.entries(r.extensions)) {
      if (here) {
        here.extensions ??= {};
        if (!(ns in here.extensions)) {
          here.extensions[ns] = structuredClone(block);
          carried++;
        }
      } else if (!known.has(`${id}|${ns}`)) {
        detached.push({ record: id, namespace: ns, block: structuredClone(block) });
        known.add(`${id}|${ns}`);
      }
    }
  }
  if (detached.length) to.detached = detached;
  return { carried, detached: detached.length - leftCount };
}
