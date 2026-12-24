// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE STAGES OF THE PDF READER, ONE AT A TIME. Everything here works on invented lines with made-up left edges, which
// is the only way to state what each stage is for without a screenplay in the repository. The end-to-end reading, on
// real PDF bytes, is pdf.test.ts.

import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { classify, foldCueSpellings } from '../src/pdf/classify.ts';
import { renderFountain } from '../src/pdf/emit.ts';
import { stripFurniture, stripSceneNumberColumn, stripSceneNumbers } from '../src/pdf/furniture.ts';
import { fitMargins } from '../src/pdf/margins.ts';
import { bucketSeparation, element, physLine } from '../src/pdf/model.ts';
import type { PhysLine } from '../src/pdf/model.ts';
import { missingWidth, monospacePitch, repairRun, vocabulary } from '../src/pdf/spacing.ts';
import { scoreConversion } from '../src/pdf/quality.ts';
import { parseFountain } from '../src/fountain-read.ts';

const ACTION = 108;
const DIALOGUE = 180;
const PAREN = 209;
const CUE = 252;

/** One line, at a margin, on a page, at a given height from the top. */
const at = (x: number, y: number, text: string, page = 0): PhysLine =>
  physLine({ text, x0: x, x1: x + text.length * 7.2, y, page });

describe('scene numbers', () => {
  it('takes both numbers off a shooting-script heading', () => {
    const [line] = stripSceneNumbers([at(90, 100, '42 INT. COURTHOUSE - DAY 42')]);
    expect(line.text).toBe('INT. COURTHOUSE - DAY');
    expect(line.sceneNumbered).toBe(true);
  });

  it('keeps a number that is part of the location', () => {
    // "42 INT. ROOM 237" ends in something number-shaped that is not a scene number, and the
    // trailing strip must not take it.
    const [line] = stripSceneNumbers([at(90, 100, '42 INT. ROOM 237')]);
    expect(line.text).toBe('INT. ROOM 237');
  });

  it('leaves a line that merely ends in a number alone', () => {
    // THE REGRESSION. The trailing strip was once gated on nothing, so any line of three or more
    // tokens whose last token was number-shaped lost it. Seven words went out of one feature that
    // way, every one of them a number, and no element count moved.
    const kept = [
      'Cole counts to 10.',
      'She is holding out for 40',
      'The clock reads 3',
      'MARA is 32',
    ];
    const out = stripSceneNumbers(kept.map((t, i) => at(ACTION, 100 + i * 12, t)));
    expect(out.map((l) => l.text)).toEqual(kept);
  });

  it('strips a scene-number column and re-seats the line at the body margin', () => {
    const lines: PhysLine[] = [];
    for (let i = 0; i < 40; i++) lines.push(at(ACTION, 100 + i * 12, `Mara waits by the window ${i}`));
    lines.push(at(60, 700, '43 INT. HIGH SCHOOL CLASSROOM - DAY'));
    const { lines: out, changed } = stripSceneNumberColumn(lines);
    expect(changed).toBe(1);
    const moved = out[out.length - 1];
    expect(moved.text).toBe('INT. HIGH SCHOOL CLASSROOM - DAY');
    expect(moved.x0).toBe(ACTION);
    expect(moved.sceneNumbered).toBe(true);
  });
});

describe('page furniture', () => {
  /** Six pages of body, plus whatever the caller adds. */
  const paged = (extra: (page: number) => PhysLine[]): PhysLine[] => {
    const lines: PhysLine[] = [];
    for (let p = 0; p < 6; p++) {
      lines.push(...extra(p));
      for (let i = 0; i < 12; i++) lines.push(at(ACTION, 120 + i * 24, `Mara waits ${p}-${i}`, p));
    }
    return lines;
  };

  it('drops page numbers and a running header, and keeps the body', () => {
    const { lines } = stripFurniture(
      paged((p) => [at(500, 45, `${p + 2}.`, p), at(ACTION, 55, 'SALT AND IRON - Rev. 4/12/01', p)]),
    );
    expect(lines.some((l) => /^\d+\.$/.test(l.text))).toBe(false);
    expect(lines.some((l) => l.text.includes('SALT AND IRON'))).toBe(false);
    expect(lines.filter((l) => l.text.startsWith('Mara waits'))).toHaveLength(72);
  });

  it('drops the page numbers of a short document, and no other number', () => {
    // four pages, each from the second headed by its own number; "6" in the margin of page 2 is the story's
    const lines: PhysLine[] = [];
    for (let p = 0; p < 4; p++) {
      if (p > 0) lines.push(at(500, 45, String(p + 1), p));
      if (p === 1) lines.push(at(ACTION, 50, '6', p));
      for (let i = 0; i < 12; i++) lines.push(at(ACTION, 120 + i * 24, `Iris waits ${p}-${i}`, p));
    }
    const { lines: out, notes } = stripFurniture(lines);
    expect(out.filter((l) => /^\d+$/.test(l.text)).map((l) => l.text)).toEqual(['6']);
    expect(out.filter((l) => l.text.startsWith('Iris waits'))).toHaveLength(48);
    expect(notes).toContain('stripped 3 x page number');
  });

  it('protects a character cue that lands in the margin band', () => {
    // A busy cue can land in the top band of twenty pages of a feature, so "strip whatever repeats
    // at the top" deletes real dialogue. What saves it is the second half of the test: it also
    // occurs in the body, constantly, which a running header never does.
    const { lines } = stripFurniture(
      paged((p) => [at(CUE, 50, 'VANCE', p), at(CUE, 300, 'VANCE', p), at(CUE, 500, 'VANCE', p)]),
    );
    expect(lines.filter((l) => l.text === 'VANCE')).toHaveLength(18);
  });

  it('drops CONTINUED banners and marks a (MORE)', () => {
    const { lines } = stripFurniture(
      paged((p) => [at(ACTION, 60, 'CONTINUED:', p), at(CUE, 70, '(MORE)', p)]),
    );
    expect(lines.some((l) => l.text === 'CONTINUED:')).toBe(false);
    expect(lines.filter((l) => l.text.endsWith('MORE'))).toHaveLength(6);
  });

  it('takes a revision asterisk off the end of a cue', () => {
    // A revision mark glued to a cue splits one character into two people.
    const { lines } = stripFurniture(paged((p) => [at(CUE, 300, 'OTTO *', p)]));
    expect(lines.filter((l) => l.text === 'OTTO')).toHaveLength(6);
  });
});

describe('margin fitting', () => {
  const page = (p: number): PhysLine[] => [
    at(ACTION, 100, `INT. KITCHEN ${p} - DAY`, p),
    at(ACTION, 124, 'Mara stands at the sink and does not turn around.', p),
    at(CUE, 160, 'MARA', p),
    at(PAREN, 172, '(not looking up)', p),
    at(DIALOGUE, 184, 'You came back.', p),
    at(DIALOGUE, 196, 'I did not think you would.', p),
    at(ACTION, 232, 'He puts the keys on the table.', p),
    at(CUE, 268, 'TOMAS', p),
    at(DIALOGUE, 280, 'I said I would.', p),
  ];

  const lines = [0, 1, 2, 3, 4, 5].flatMap(page);

  it('anchors the action margin on the INT/EXT token itself', () => {
    const model = fitMargins(lines);
    expect(model.action).toBeCloseTo(ACTION, 0);
    expect(model.fittedFrom).toBe('int/ext anchor');
    expect(model.confidence).toBeGreaterThanOrEqual(0.7);
  });

  it('takes the dialogue and cue margins from the geometry the page shows', () => {
    const model = fitMargins(lines);
    expect(Math.abs(model.dialogue - DIALOGUE)).toBeLessThan(6);
    expect(Math.abs(model.character - CUE)).toBeLessThan(6);
    expect(bucketSeparation(model)).toBeGreaterThan(28);
  });

  it('keeps the buckets ordered on a document it cannot read', () => {
    const flat = Array.from({ length: 40 }, (_, i) => at(ACTION, 100 + i * 12, `line ${i}`));
    const model = fitMargins(flat);
    expect(model.action).toBeLessThan(model.dialogue);
    expect(model.dialogue).toBeLessThan(model.parenthetical);
    expect(model.parenthetical).toBeLessThan(model.character);
    expect(model.confidence).toBeLessThan(0.5);
  });
});

describe('classification', () => {
  const model = fitMargins([0, 1, 2, 3, 4, 5].flatMap((p) => [
    at(ACTION, 100, `INT. KITCHEN ${p} - DAY`, p),
    at(CUE, 160, 'MARA', p),
    at(DIALOGUE, 172, 'You came back.', p),
  ]));

  /** A short document has no line pitch to measure, and the block splitter needs one: a page
   *  with two lines on it cannot say whether 24pt is a paragraph break or the leading. So every
   *  case below opens on a settled paragraph, exactly as a page of a screenplay does. */
  const opening = (): PhysLine[] => [
    at(ACTION, 40, 'Mara stands at the sink and does not turn'),
    at(ACTION, 52, 'around when the door opens behind her.'),
    at(ACTION, 76, 'He waits in the doorway with his coat still on,'),
    at(ACTION, 88, 'holding the keys.'),
  ];

  const kinds = (lines: PhysLine[]) =>
    classify([...opening(), ...lines], model)
      .map((e) => e.kind)
      .slice(2);

  it('reads a scene, action, a cue, a parenthetical and a speech', () => {
    expect(
      kinds([
        at(ACTION, 124, 'INT. KITCHEN - DAY'),
        at(ACTION, 148, 'She dries her hands.'),
        at(CUE, 172, 'MARA'),
        at(PAREN, 184, '(not looking up)'),
        at(DIALOGUE, 196, 'You came back.'),
        at(ACTION, 232, 'He puts the keys down.'),
      ]),
    ).toEqual(['scene', 'action', 'character', 'parenthetical', 'dialogue', 'action']);
  });

  it('turns an orphan cue into action, because a shot call is not a name', () => {
    // "ANGLE ON THE DOOR" sits where a cue sits and nobody speaks under it.
    expect(
      kinds([
        at(CUE, 124, 'ANGLE ON THE DOOR'),
        at(ACTION, 148, 'It does not open.'),
      ]),
    ).toEqual(['action', 'action']);
  });

  it('reads a bare location slug by its time of day', () => {
    expect(
      kinds([at(ACTION, 124, "THE DON'S OFFICE - DAY"), at(ACTION, 148, 'He waits.')]),
    ).toEqual(['scene', 'action']);
  });

  it('does not attribute a title card to a character who does not exist', () => {
    // The card's first line sits at the cue margin and its second on the dialogue margin, which
    // by position is a textbook cue and speech. The lead-in above is what settles it.
    expect(
      kinds([
        at(ACTION, 124, 'Title 1:'),
        at(CUE, 148, 'THE RIVER HAS RISEN'),
        at(DIALOGUE, 160, 'AND THE TOWN IS CUT OFF'),
      ]),
    ).toEqual(['action', 'action', 'action']);
  });

  it('merges a speech that runs over several lines', () => {
    const elements = classify(
      [
        at(CUE, 100, 'MARA'),
        at(DIALOGUE, 112, 'You came back.'),
        at(DIALOGUE, 124, 'I did not think you would.'),
      ],
      model,
    );
    expect(elements).toHaveLength(2);
    expect(elements[1].text).toBe('You came back. I did not think you would.');
  });
});

describe('what is emitted comes back as what it was', () => {
  /** Every element kind through the emitter and back through a Fountain reader. */
  it('survives a round trip through parseFountain', () => {
    const elements = [
      { kind: 'scene' as const, text: 'INT. KITCHEN - DAY', page: 0, uncertain: false },
      { kind: 'action' as const, text: 'Mara stands at the sink.', page: 0, uncertain: false },
      { kind: 'character' as const, text: 'MARA', page: 0, uncertain: false },
      { kind: 'parenthetical' as const, text: '(not looking up)', page: 0, uncertain: false },
      { kind: 'dialogue' as const, text: 'You came back.', page: 0, uncertain: false },
      { kind: 'action' as const, text: 'ON HIS DESK', page: 0, uncertain: false },
      { kind: 'action' as const, text: 'He puts the keys down.', page: 0, uncertain: false },
      { kind: 'scene' as const, text: 'ROOFTOP - LATER', page: 0, uncertain: false },
      { kind: 'character' as const, text: 'McCOY', page: 0, uncertain: false },
      { kind: 'dialogue' as const, text: 'Right.', page: 0, uncertain: false },
      { kind: 'transition' as const, text: 'CUT TO:', page: 0, uncertain: false },
    ];
    const blocks = parseFountain(renderFountain(elements)).blocks;
    expect(blocks.map((b) => b.kind)).toEqual(elements.map((e) => e.kind));
    expect(blocks.map((b) => b.text)).toEqual(elements.map((e) => e.text));
  });

  it('forces upper-case action so it is not read back as a cue', () => {
    // Without the '!' this becomes a character cue and swallows the paragraph under it.
    const text = renderFountain([
      { kind: 'action', text: 'ANGLE ON THE DOOR', page: 0, uncertain: false },
      { kind: 'action', text: 'It does not open.', page: 0, uncertain: false },
    ]);
    expect(text).toContain('!ANGLE ON THE DOOR');
    expect(parseFountain(text).blocks.map((b) => b.kind)).toEqual(['action', 'action']);
  });

  it('escapes a literal asterisk so it cannot open a boneyard', () => {
    const text = renderFountain([
      { kind: 'action', text: 'She writes 4*3 on the board.', page: 0, uncertain: false },
    ]);
    expect(text).toContain('4\\*3');
  });

  it('protects a speech line that opens on a sigil', () => {
    const text = renderFountain([
      { kind: 'character', text: 'MARA', page: 0, uncertain: false },
      { kind: 'dialogue', text: '... and then he left.', page: 0, uncertain: false },
    ]);
    const blocks = parseFountain(text).blocks;
    expect(blocks.map((b) => b.kind)).toEqual(['character', 'dialogue']);
  });
});

describe('the quality gate', () => {
  const model = fitMargins([0, 1, 2, 3, 4, 5].flatMap((p) => [
    at(ACTION, 100, `INT. KITCHEN ${p} - DAY`, p),
    at(CUE, 160, 'MARA', p),
    at(DIALOGUE, 172, 'You came back.', p),
  ]));

  const many = (kind: 'scene' | 'action' | 'character' | 'dialogue', n: number) =>
    Array.from({ length: n }, (_, i) => ({ kind, text: `${kind} ${i}`, page: 0, uncertain: false }));

  it('calls a well-shaped screenplay good', () => {
    const elements = [...many('scene', 20), ...many('action', 60), ...many('character', 40), ...many('dialogue', 40)];
    expect(scoreConversion(elements, model, [], 'x').verdict).toBe('good');
  });

  it('refuses a reading with no cues in it', () => {
    const report = scoreConversion([...many('scene', 20), ...many('action', 200)], model, [], 'x');
    expect(report.verdict).toBe('poor');
    expect(report.warnings.join(' ')).toContain('no character cues');
  });

  it('does not punish a script that slugs no scenes for having none', () => {
    const elements = [...many('action', 60), ...many('character', 40), ...many('dialogue', 40)];
    expect(scoreConversion(elements, model, [], 'x', false).verdict).toBe('good');
    expect(scoreConversion(elements, model, [], 'x', true).warnings.join(' ')).toContain(
      'no scene headings',
    );
  });
});

describe('spaces the PDF never had', () => {
  it('reads a steady pitch off a monospaced document and refuses a proportional one', () => {
    const mono = Array.from({ length: 30 }, () => ({ text: 'x'.repeat(30), width: 216, size: 12 }));
    const read = monospacePitch(mono);
    expect(read?.size).toBe(12);
    expect(read?.pitch).toBeCloseTo(7.2, 6);
    const prop = Array.from({ length: 30 }, (_, i) => ({ text: 'x'.repeat(30), width: 150 + i * 5, size: 12 }));
    expect(monospacePitch(prop)).toBeNull();
  });

  it('counts a space that takes no room, and not one the writer typed', () => {
    // Measured against pdf.js: a -130 kerning nudge inside "wondered" comes back as this run.
    expect(missingWidth({ text: 'often wonde red what', width: 138.36, size: 12 }, 0.6)).toBe(1);
    expect(missingWidth({ text: 'often wondered what', width: 136.8, size: 12 }, 0.6)).toBe(0);
    expect(missingWidth({ text: 'a b', width: 21.6, size: 12 }, 0.6)).toBe(0);
  });

  it('joins where the screenplay uses the whole word elsewhere', () => {
    const vocab = vocabulary(['MIRIAM', 'MIRIAM', 'Miriam runs.']);
    expect(repairRun('MIRI AM', 1, vocab)).toEqual({ text: 'MIRIAM', joined: 1, unresolved: 0 });
    // a possessive finds its name
    expect(repairRun('in P arker\u2019s safe.', 1, vocabulary(['PARKER', 'PARKER'])).text).toBe(
      'in Parker\u2019s safe.',
    );
  });

  it('takes the space off punctuation, which never follows one', () => {
    expect(repairRun('Ian .', 1, new Map())).toEqual({ text: 'Ian.', joined: 1, unresolved: 0 });
  });

  it('will not join two words the screenplay uses more than the join', () => {
    const vocab = vocabulary(['to to to', 'get get get', 'her her her', 'together']);
    expect(repairRun('to get her', 1, vocab)).toEqual({ text: 'to get her', joined: 0, unresolved: 1 });
  });

  it('never joins a dash to a word, which would take the separator out of a scene heading', () => {
    const vocab = vocabulary(['LATER LATER', 'later']);
    expect(repairRun('INT. CAR (MOVING) - LATER', 1, vocab)).toEqual({
      text: 'INT. CAR (MOVING) - LATER',
      joined: 0,
      unresolved: 1,
    });
  });

  it('leaves a split it cannot place exactly as it was, and counts it', () => {
    expect(repairRun('the tabzq wv.', 1, new Map())).toEqual({ text: 'the tabzq wv.', joined: 0, unresolved: 1 });
    // a double space is typed
    expect(repairRun('back.  I did', 1, new Map()).text).toBe('back.  I did');
  });
});

describe('cue spellings', () => {
  it('folds a stray full stop into the name the screenplay uses', () => {
    const els = [
      element('character', 'OTTO', 0),
      element('character', 'OTTO (CONT\u2019D)', 0),
      element('character', 'OTTO', 1),
      element('character', 'OTTO.', 2),
    ];
    expect(foldCueSpellings(els)).toEqual(['OTTO. as OTTO']);
    expect(els[3].text).toBe('OTTO');
  });

  it('keeps an abbreviation that is part of a name', () => {
    const els = [element('character', 'BEN SR.', 0), element('character', 'BEN SR.', 1), element('character', 'BEN', 2)];
    expect(foldCueSpellings(els)).toEqual([]);
    expect(els[0].text).toBe('BEN SR.');
  });
});
