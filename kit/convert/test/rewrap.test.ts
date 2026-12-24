// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Lines broken by the page, joined back into paragraphs. The treatment below is invented, laid out as a document
// copied out of a PDF arrives: a hard return at every printed line.

import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { rejoinWrappedLines } from '../src/rewrap.ts';
import type { ScriptBlock } from '../src/blocks.ts';

const a = (text: string): ScriptBlock => ({ kind: 'action', text });

const TREATMENT: ScriptBlock[] = [
  a('The Salt Clock'),
  a('A Treatment by'),
  a('Ada Vance'),
  a('TOMAS BASTIER (60s) has wound the tower clock in a small fishing town every morning since he left Ferry'),
  a('9, the last wooden boat to cross the bay. He knows every gear by its sound, and he talks to the big one on'),
  a('cold days, when the oil is slow and the hands of the clock run four minutes behind the rest of the town.'),
  a('His niece wants him to retire. The council has bought a digital clock and set a date to hang it. On the'),
  a('last night of summer, the old clock stops by itself. Tomas climbs the tower and finds one gear is gone.'),
  a('By winter, Tomas has a list of everyone who ever had a key: the baker, the priest, two mayors and the boy'),
  a('who painted the railings one June. He visits them one at a time. He brings each of them a loaf of bread'),
  a('and asks the same three questions about the tower.'),
  a('One day when Tomas comes back with an empty basket, a tall stranger named ORLA QUILL is waiting'),
  a('by the tower door. Orla wants to buy the rest of the gears, all of them, for a museum up the coast.'),
  a('Orla says the town will not miss them.'),
];

describe('lines broken by the page, joined back into paragraphs', () => {
  it('joins a treatment copied out of a PDF back into its paragraphs', () => {
    const out = rejoinWrappedLines(TREATMENT).map((b) => b.text);
    expect(out.slice(0, 3)).toEqual(['The Salt Clock', 'A Treatment by', 'Ada Vance']);
    // split, when in doubt, at a sentence: never run into the next paragraph
    expect(out[3]).toMatch(/^TOMAS BASTIER .* the rest of the town\.$/);
    expect(out[4]).toMatch(/^His niece wants him .* one gear is gone\.$/);
    expect(out[5]).toMatch(/^By winter, .* about the tower\.$/);
    expect(out.length).toBeLessThan(TREATMENT.length);
  });

  it('leaves a screenplay alone', () => {
    const script: ScriptBlock[] = Array.from({ length: 12 }, (_, i) => [
      { kind: 'scene', text: `INT. KITCHEN ${i} - DAY` } as ScriptBlock,
      a('Mara sets the cup down.'),
      { kind: 'character', text: 'MARA' } as ScriptBlock,
      { kind: 'dialogue', text: 'You came back, and I did not think you would, not after the way it ended last winter.' } as ScriptBlock,
    ]).flat();
    expect(rejoinWrappedLines(script)).toEqual(script);
  });

  it('leaves real paragraphs alone', () => {
    const paras = Array.from({ length: 12 }, (_, i) => a(`Paragraph ${i} is a whole paragraph of a treatment, and it ends where the writer ended it.`));
    expect(rejoinWrappedLines(paras)).toEqual(paras);
  });

  // page breaks, as a copy out of a PDF carries them: each page's number glued to the line before it
  const PAGED: ScriptBlock[] = [
    ...TREATMENT,
    a('surprised when the council heard Tomas had locked the tower and kept the only key.2'),
    a('As Tomas is called to the town hall, he slips out by the kitchen. He goes to see Ines. The two of them agree'),
    a('that the way to find the gear is to wind the story backwards.'),
    a('kitchen. While Orla wraps the smallest gears and weighs each one, Tomas looks along the shelf and sees3'),
    a('jars of brass screws labeled by year, by town and by clock. He walks slowly around the room,'),
    a('counting the years under his breath.'),
    a('questions for the baker, the priest and Ines.4'),
    a('Ines comes home and tells Tomas about the bell. It\u2019s definitely someone who knew the old ferry.'),
  ];

  it('takes out the page numbers a copy out of a PDF left on the ends of lines', () => {
    const out = rejoinWrappedLines(PAGED).map((b) => b.text).join('\n');
    expect(out).toContain('kept the only key.\n');
    expect(out).toContain('along the shelf and sees jars of brass screws');
    expect(out).toContain('the priest and Ines.\n');
    expect(out).not.toMatch(/[A-Za-z.]\d(\s|$)/);
    // a number that belongs to the story stays: "Ferry" / "9, the last wooden boat"
    expect(out).toContain('Ferry 9, the last wooden boat');
  });

  it('takes out page numbers left on lines of their own', () => {
    const lone = [...TREATMENT.slice(0, 8), a('2'), ...TREATMENT.slice(8), a('3'), a('The last page begins here and runs on.')];
    const out = rejoinWrappedLines(lone).map((b) => b.text);
    expect(out).not.toContain('2');
    expect(out).not.toContain('3');
    expect(out.join(' ')).not.toMatch(/gone\. 2 By/);
  });

  it('leaves a single number glued to a word alone: one number is not a page count', () => {
    const one = [...TREATMENT, a('He had read Catch-22 twice and it showed in everything he said to the clerk at the store that day, MI6')];
    expect(rejoinWrappedLines(one).map((b) => b.text).join('\n')).toContain('MI6');
    const two = [...TREATMENT, a('surprised when the council heard Tomas had locked the tower and kept the only key.2')];
    expect(rejoinWrappedLines(two).map((b) => b.text).join('\n')).toContain('only key.2');
  });

  it('keeps emphasis with its words when a page number comes off a line', () => {
    const lines = PAGED.map((b) => (b.text.endsWith('sees3') ? ({ ...b, runs: [{ text: b.text.slice(0, -5) }, { text: 'sees3', italic: true }] } as ScriptBlock) : b));
    for (const b of rejoinWrappedLines(lines)) if (b.runs) expect(b.runs.map((r) => r.text).join('')).toBe(b.text);
  });

  it('keeps emphasis with its words', () => {
    const lines = TREATMENT.map((b, i) => (i === 9 ? ({ ...b, runs: [{ text: 'who', italic: true }, { text: b.text.slice('who'.length) }] } as ScriptBlock) : b));
    const joined = rejoinWrappedLines(lines)[5];
    expect(joined.runs?.map((r) => r.text).join('')).toBe(joined.text);
  });
});
