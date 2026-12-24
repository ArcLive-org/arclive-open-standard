// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// WHAT A FOUNTAIN FILE CARRIES THAT IS NOT THE SCREENPLAY: notes, sections, synopses and the boneyard. The Final Draft
// converter writes a script note as `[[...]]`, so a reader that dropped notes would lose them one step later.

import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { parseFountain } from '../src/fountain-read.ts';

const SCRIPT = `INT. KITCHEN - DAY

# Act One

= Rose decides she is finished.

She pours two glasses.

[[check this against the insurance timeline]]

ROSE
Sit down.

/*
She used to say this standing up.
A whole beat that came out.
*/

EXT. FIELD - DAY
`;

describe('the four asides are kept, with where they sat', () => {
  const file = parseFountain(SCRIPT);

  it('keeps a note, without its brackets', () => {
    const note = file.asides.find((a) => a.kind === 'note')!;
    expect(note.text).toBe('check this against the insurance timeline');
  });

  it('keeps a section with its depth, because in a treatment that IS the outline', () => {
    const s = file.asides.find((a) => a.kind === 'section')!;
    expect(s.text).toBe('Act One');
    expect(s.depth).toBe(1);
  });

  it('keeps a synopsis', () => {
    expect(file.asides.find((a) => a.kind === 'synopsis')!.text).toBe('Rose decides she is finished.');
  });

  it('KEEPS THE BONEYARD WHOLE, because it was script and may be script again', () => {
    const b = file.asides.find((a) => a.kind === 'boneyard')!;
    expect(b.text).toContain('She used to say this standing up.');
    expect(b.text).toContain('A whole beat that came out.');
    expect(b.text).not.toContain('*/');
  });

  it('EACH ONE KNOWS WHERE IT SAT, so it can be put back where it was', () => {
    const at = Object.fromEntries(file.asides.map((a) => [a.kind, a.at]));
    // the slugline is block 0, so everything after it sits at 1 or later, in file order
    expect(at.section).toBe(1);
    expect(at.synopsis).toBe(1);
    expect(at.note).toBeGreaterThan(at.synopsis);
    expect(at.boneyard).toBeGreaterThan(at.note);
  });

  it('and the screenplay itself is untouched by any of it', () => {
    expect(file.blocks.map((b) => b.kind)).toEqual([
      'scene',
      'action',
      'character',
      'dialogue',
      'scene',
    ]);
    expect(file.blocks.map((b) => b.text)).not.toContain('Act One');
    expect(file.blocks.some((b) => /standing up/.test(b.text))).toBe(false);
  });

  it('a file with none of them says so with an empty list rather than undefined', () => {
    expect(parseFountain('INT. A - DAY\n\nShe waits.\n').asides).toEqual([]);
  });

  it('a lone = is a synopsis and == is not, because == is front matter', () => {
    expect(parseFountain('= a synopsis\n').asides[0].kind).toBe('synopsis');
    expect(parseFountain('== not one ==\n').asides).toEqual([]);
  });
});

describe('a note off a Final Draft file', () => {
  it('survives the reader, as fdx.ts writes it', () => {
    // fdx.ts writes `[[...]]` for every ScriptNote.
    const out = parseFountain('INT. A - DAY\n\n[[a note off the Final Draft file]]\n\nShe waits.\n');
    expect(out.asides.map((a) => a.text)).toEqual(['a note off the Final Draft file']);
  });
});
