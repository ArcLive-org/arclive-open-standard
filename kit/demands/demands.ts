// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE DEMANDS LIST. An example of another mapping (SPEC.md 3.3 and 14). It is no part of the standard, and its words are
// a production's own, which an Atlas never uses. A short, closed list of what the pages demand of a production: a stunt, a practical effect, an
// animal, a child, water, a weapon fired, a vehicle in motion, or something no camera can photograph. Each demand cites
// its line and is marked to confirm.
//
// It is a reading of its own, apart from the Atlas reading: its own prompt, its own answer, and its result in its own
// namespace on each scene. So it changes no other reading, no record of the Atlas and no fingerprint (section 14), and
// it can be measured, changed or dropped on its own. Nothing calls it unless asked.

import type { ScriptBlock } from '../issuer/src/blocks.ts';
import { numberedPages, readPages } from '../issuer/src/pass.ts';
import { wordsOf } from '../issuer/src/hash.ts';
import { kindOf, reducedUnits, spanIn, type UnitKind } from '../issuer/src/units.ts';

export const DEMANDS_NAMESPACE = 'x-arclive-demands';
export const DEMANDS_VERSION = '0.1';

/** The closed list. A reading may name only these. */
export const DEMANDS = [
  { id: 'stunt', says: 'a stunt or a fight: a fall, a jump, a crash, a struggle, blows traded' },
  { id: 'effect', says: 'a practical effect: fire, rain, snow, smoke, fog, an explosion, glass breaking' },
  { id: 'animal', says: 'an animal on screen' },
  { id: 'child', says: 'a child or a baby on screen' },
  { id: 'water', says: 'people in or on water: swimming, a boat, a flood, a bath' },
  { id: 'weapon-fired', says: 'a gun fired, or a weapon used against someone' },
  { id: 'vehicle-moving', says: 'a vehicle in motion, with someone in it or close to it' },
  { id: 'unfilmable', says: 'something a camera cannot photograph as written: a thought, a smell, a feeling stated in the action' },
] as const;
export type DemandKind = (typeof DEMANDS)[number]['id'];

export const DEMANDS_INSTRUCTIONS = `YOU ARE LISTING WHAT A SCREENPLAY'S PAGES DEMAND OF A PRODUCTION, for the people who schedule and budget it.

Read the numbered pages below. For each scene, list each of these demands the pages show, once per scene and kind:

${DEMANDS.map((d) => `  ${d.id.padEnd(15)} ${d.says}`).join('\n')}

Write one line per demand, and nothing else:

  D <kind> at=<paragraph number> q="<the words of that paragraph that show it, copied exactly>"

Rules:
- Only what the pages state. Never what a scene might need, and never what you know of any film.
- One line for each kind in each scene, at the first paragraph that shows it.
- The quote is a few words copied from that one paragraph, never more than twenty.
- A heading's time of day, a place, or a person's age stated on a cue is not a demand on its own.
- If a scene demands nothing on the list, write nothing for it.`;

/** The prompt for the demands reading: its instructions and the numbered pages. */
export function buildDemandsPrompt(blocks: readonly ScriptBlock[]): string {
  return `${DEMANDS_INSTRUCTIONS}\n\nTHE PAGES\n\n${numberedPages(blocks)}\n`;
}

export interface DemandLine {
  kind: string;
  at: number;
  quote: string;
}

/** The answer's D lines. Anything else in the answer is ignored. */
export function readDemandLines(answer: string): DemandLine[] {
  const out: DemandLine[] = [];
  for (const raw of answer.split(/\r?\n/)) {
    const m = /^\s*D\s+([a-z-]+)\s+at=(\d+)\s+q="(.*)"\s*$/.exec(raw);
    if (m) out.push({ kind: m[1], at: Number(m[2]), quote: m[3] });
  }
  return out;
}

export interface Demand {
  kind: DemandKind;
  cite: { scene: string; line: number; quote?: string; words?: [number, number]; unit?: UnitKind };
  /** Every demand is a reading of the pages, so each waits for a person to confirm it. */
  to_confirm: true;
}

export interface DemandsResult {
  /** The Atlas with each scene's demands in its namespace. Its document fingerprint is unchanged. */
  atlas: AtlasLike;
  added: number;
  dropped: Array<{ line: DemandLine; why: string }>;
}

interface AtlasLike {
  id: string;
  version: string;
  citations?: string;
  world: { scenes: Array<{ id: string; omitted?: unknown; extensions?: Record<string, unknown> }> };
}

/** Where the quote starts and ends among the paragraph's units (units.ts), from 1, with what the span counts when it is
 *  not words; null when the quote is not there. */
function spanOf(paragraph: string, quote: string): { words: [number, number]; unit?: UnitKind } | null {
  const { units } = reducedUnits(paragraph);
  const words = spanIn(units, quote);
  if (!words) return null;
  const unit = kindOf(units.slice(words[0] - 1, words[1]));
  return unit && unit !== 'words' ? { words, unit } : { words };
}

/**
 * Checks a demands reading against the pages and adds what holds to the Atlas, one block on each scene that has a
 * demand. A line is dropped when its kind is not on the list, its paragraph is not in a live scene or is the heading,
 * its words are not in that paragraph, or the scene already has that kind. An Atlas without quotes (citations "by-block") gets the
 * quote's words as a span, never the words themselves.
 */
export function addDemands(atlasIn: AtlasLike, blocks: readonly ScriptBlock[], answer: string): DemandsResult {
  const atlas = structuredClone(atlasIn);
  const read = readPages(blocks);
  const scenes = atlas.world.scenes;
  if (scenes.length !== read.starts.length) throw new Error(`the Atlas has ${scenes.length} scenes and the pages have ${read.starts.length}: they are not the same script`);
  const lineOf = new Array<number>(blocks.length).fill(0);
  read.starts.forEach((s, k) => {
    let n = 0;
    const end = k + 1 < read.starts.length ? read.starts[k + 1] : blocks.length;
    for (let i = s; i < end; i++) if (wordsOf(blocks[i].text)) lineOf[i] = ++n;
  });
  const known = new Set<string>(DEMANDS.map((d) => d.id));
  const byScene = new Map<number, Demand[]>();
  const dropped: DemandsResult['dropped'] = [];
  for (const line of readDemandLines(answer)) {
    const i = line.at - 1;
    const k = read.sceneOfBlock[i] ?? -1;
    if (!known.has(line.kind)) { dropped.push({ line, why: 'not on the list' }); continue; }
    if (i < 0 || i >= blocks.length || k < 0 || !lineOf[i]) { dropped.push({ line, why: 'not a paragraph of a scene' }); continue; }
    if (scenes[k].omitted || blocks[read.starts[k]].omitted) { dropped.push({ line, why: 'the scene is omitted' }); continue; }
    if (blocks[i].kind === 'scene') { dropped.push({ line, why: 'a heading is not a demand on its own' }); continue; }
    const span = spanOf(blocks[i].text, line.quote);
    if (!span) { dropped.push({ line, why: 'the words are not in that paragraph' }); continue; }
    const list = byScene.get(k) ?? [];
    if (list.some((d) => d.kind === line.kind)) { dropped.push({ line, why: 'the scene already has that kind' }); continue; }
    const cite = atlas.citations === 'by-block' ? { scene: scenes[k].id, line: lineOf[i], ...span } : { scene: scenes[k].id, line: lineOf[i], quote: line.quote };
    list.push({ kind: line.kind as DemandKind, cite, to_confirm: true });
    byScene.set(k, list);
  }
  let added = 0;
  for (const [k, demands] of byScene) {
    const s = scenes[k];
    s.extensions = { ...(s.extensions ?? {}), [DEMANDS_NAMESPACE]: { written_against: { id: atlas.id, version: atlas.version }, list_version: DEMANDS_VERSION, demands } };
    added += demands.length;
  }
  return { atlas, added, dropped };
}
