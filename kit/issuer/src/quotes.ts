// An Atlas without quotes (ARCLIVE 0.2.0 draft, 5.3). An option, not the default: a writer who wants to hand the Atlas
// to anyone without handing over the script asks for it.
//
// Every citation's quote becomes `words: [from, to]`, the first and the last unit of the quote among its block's words
// as 3.4 reduces them, counted from 1, and the Atlas says `citations: "by-block"`. A unit is a word, or one character of
// a script written without spaces (units.ts); a span that counted characters says so in `unit`. Names and description
// values stay.
// Whoever holds the pages and the salt gets each quote back: the scene's `blocks` give the block's fingerprint at the
// citation's `line`, and the words at the span are the quote.
//
// The issuer makes the Atlas with its quotes first and checks it, then takes the quotes out. A later version made from
// a parent without quotes gets the parent's quotes back from the new pages and the salt before it starts: a line that is
// still in the script has the same fingerprint, so its words are found; a line that is gone has no quote, as it would
// not have been carried anyway.

import { blockKindOf, blockPrint } from './hash.ts';
import { kindOf, reducedUnits, spanIn, textOfSpan, type Unit, type UnitKind } from './units.ts';
import type { ScriptBlock } from './blocks.ts';

interface Cited {
  scene: string;
  line: number;
  quote?: string;
  words?: [number, number];
  /** what the span counts, when it is not words (5.2) */
  unit?: UnitKind;
}

interface WithScenes {
  world: { scenes: Array<{ id: string; blocks: string[] }> };
  citations?: 'by-block';
}

/** The units of every block on the pages (units.ts), by the block's fingerprint under this salt. */
function unitsByPrint(blocks: readonly ScriptBlock[], salt: string): Map<string, { reduced: string; units: Unit[] }> {
  const out = new Map<string, { reduced: string; units: Unit[] }>();
  for (const b of blocks) {
    const r = reducedUnits(b.text);
    if (r.units.length) out.set(blockPrint(blockKindOf(b), b.text, salt), r);
  }
  return out;
}

const isCited = (x: unknown): x is Cited =>
  !!x && typeof x === 'object' && typeof (x as Cited).scene === 'string' && typeof (x as Cited).line === 'number' && ((x as Cited).quote !== undefined || (x as Cited).words !== undefined);

/** Every citation in the Atlas's own records: never inside what another implementer added under its label. */
function eachCitation(atlas: Record<string, unknown>, visit: (c: Cited) => void): void {
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== 'object') return;
    if (isCited(x)) visit(x);
    for (const [k, v] of Object.entries(x)) if (k !== 'extensions') walk(v);
  };
  for (const [k, v] of Object.entries(atlas)) if (k !== 'extensions' && k !== 'structures' && k !== 'detached' && k !== 'seal') walk(v);
}

function sceneBlocks(atlas: WithScenes): Map<string, string[]> {
  return new Map(atlas.world.scenes.map((s) => [s.id, s.blocks]));
}

/** The Atlas with every quote turned into a span of words. A copy: the Atlas given is not changed. `unplaced` counts
 *  quotes that were not found in their block, which a checked Atlas never has; each loses its quote and gets no span. */
export function withoutQuotes<A extends WithScenes>(atlas: A, blocks: readonly ScriptBlock[], salt: string): { atlas: A; spans: number; unplaced: number } {
  const out = structuredClone(atlas);
  const byPrint = unitsByPrint(blocks, salt);
  const scenes = sceneBlocks(out);
  let spans = 0;
  let unplaced = 0;
  eachCitation(out as unknown as Record<string, unknown>, (c) => {
    if (c.quote === undefined) return;
    const block = byPrint.get(scenes.get(c.scene)?.[c.line - 1] ?? '');
    const span = block ? spanIn(block.units, c.quote) : null;
    delete c.quote;
    if (span && block) {
      c.words = span;
      const unit = kindOf(block.units.slice(span[0] - 1, span[1]));
      if (unit && unit !== 'words') c.unit = unit;
      spans++;
    } else unplaced++;
  });
  out.citations = 'by-block';
  return { atlas: out, spans, unplaced };
}

/** The Atlas with its quotes given back from the pages and the salt, as the reduced words of each span. A copy. A
 *  citation whose block is not on these pages, or whose span runs past the block, stays without a quote. */
export function withQuotes<A extends WithScenes>(atlas: A, blocks: readonly ScriptBlock[], salt: string): { atlas: A; found: number; missing: number } {
  const out = structuredClone(atlas);
  if (out.citations !== 'by-block') return { atlas: out, found: 0, missing: 0 };
  const byPrint = unitsByPrint(blocks, salt);
  const scenes = sceneBlocks(out);
  let found = 0;
  let missing = 0;
  eachCitation(out as unknown as Record<string, unknown>, (c) => {
    if (!c.words) return;
    const block = byPrint.get(scenes.get(c.scene)?.[c.line - 1] ?? '');
    const quote = block ? textOfSpan(block.reduced, block.units, c.words) : null;
    delete c.words;
    delete c.unit;
    if (quote) {
      c.quote = quote;
      found++;
    } else missing++;
  });
  delete out.citations;
  return { atlas: out, found, missing };
}
