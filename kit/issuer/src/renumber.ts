// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Bringing a reading across to a new fingerprint recipe. A reading cites paragraphs by number (at=). When the page
// rules change how a script is split into paragraphs (recipe 1's R9 joins a speech that was several paragraphs), the
// old numbers point at the wrong paragraphs. The prompt a reading answered lists its pages, numbered; this matches
// those paragraphs to the new ones by their words and rewrites every at= in the answer, so an Atlas can be issued
// again from its pages, its salt and the readings it already has, with no new reading.

import type { ScriptBlock } from './blocks.ts';
import { wordsOf } from './hash.ts';

/** The numbered paragraphs of a prompt: "[12] ACTION     text" lines, by number. */
export function numberedParagraphs(prompt: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const m of prompt.matchAll(/^\[(\d+)\] \S+\s+(.*)$/gm)) out.set(Number(m[1]), m[2]);
  return out;
}

/** Old paragraph number -> new paragraph number, matched in order by words. Throws when the words do not line up. */
export function paragraphMap(old: ReadonlyMap<number, string>, blocks: readonly ScriptBlock[]): Map<number, number> {
  const olds = [...old].sort((a, b) => a[0] - b[0]).map(([n, t]) => [n, wordsOf(t)] as const).filter(([, w]) => w);
  const news = blocks.map((b, i) => [i + 1, wordsOf(b.text)] as const).filter(([, w]) => w);
  const map = new Map<number, number>();
  let p = 0;
  for (const [n, w] of news) {
    let left = w;
    while (p < olds.length && left && (left === olds[p][1] || left.startsWith(olds[p][1] + ' '))) {
      map.set(olds[p][0], n);
      left = left.slice(olds[p][1].length).trim();
      p++;
    }
    if (left) throw new Error(`paragraph ${n} of the script does not match the prompt's paragraphs from ${olds[p]?.[0] ?? 'the end'}: the pages are not the ones the reading was made from`);
  }
  if (p < olds.length) throw new Error(`the prompt's paragraph ${olds[p][0]} is not in the script`);
  return map;
}

/** The answer with every at= rewritten to the new numbers. A number not on the map is left as it is, for finish to report. */
export function renumberAnswer(answer: string, map: ReadonlyMap<number, number>): string {
  return answer.replace(/(^|\s)at=(\d+)(?=\s|$)/gm, (all, sp: string, n: string) => `${sp}at=${map.get(Number(n)) ?? n}`);
}
