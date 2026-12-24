// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Fountain's emphasis: *italic*, **bold**, _underline_, read off a line and written back. Every line here is invented.

import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { readEmphasis, writeEmphasis } from '../src/emphasis.ts';

describe('lines of the kind writers type, which is why this exists', () => {
  it('one italic word in a line', () => {
    const got = readEmphasis('tucks the hem of her rain *slicker* into her tool belt and pulls the strap tight.');
    expect(got.text).toBe('tucks the hem of her rain slicker into her tool belt and pulls the strap tight.');
    expect(got.runs).toEqual([
      { text: 'tucks the hem of her rain ' },
      { text: 'slicker', italic: true },
      { text: ' into her tool belt and pulls the strap tight.' },
    ]);
  });

  it('four separate italics in one phrase, and the plain word between them', () => {
    // (*Valse* *Lente* Con *Moto*): the one case a lazy pattern turns into a single long italic running from the
    // first asterisk to the last.
    const got = readEmphasis('a Slow-Turning-Left-Hand Waltz (*Valse* *Lente* Con *Moto*)');
    expect(got.text).toBe('a Slow-Turning-Left-Hand Waltz (Valse Lente Con Moto)');
    expect(got.runs?.filter((r) => r.italic).map((r) => r.text)).toEqual(['Valse', 'Lente', 'Moto']);
    expect(got.runs?.find((r) => r.text === ' Con ')?.italic).toBeUndefined();
  });

  it('italics inside a hyphenated word', () => {
    const got = readEmphasis('a perfectly played old folk tune (*tra*-la-*lee*).');
    expect(got.text).toBe('a perfectly played old folk tune (tra-la-lee).');
    expect(got.runs?.filter((r) => r.italic).map((r) => r.text)).toEqual(['tra', 'lee']);
  });

  it('a whole line of dialogue that is two italics and a full stop', () => {
    expect(readEmphasis('Otto *ciao*. *A-Ok*.').text).toBe('Otto ciao. A-Ok.');
    expect(readEmphasis('*Niiice*.').runs).toEqual([{ text: 'Niiice', italic: true }, { text: '.' }]);
  });
});

describe('a delimiter that is only a character', () => {
  it('a lone asterisk is arithmetic, not a broken tag', () => {
    expect(readEmphasis('The clock reads 4 * 3 in chalk.')).toEqual({ text: 'The clock reads 4 * 3 in chalk.' });
  });

  it('an opener with nothing to close it leaves the line exactly as typed', () => {
    // The alternative is italicizing the whole rest of somebody's sentence because they typed a footnote marker.
    expect(readEmphasis('He circles it with a *.')).toEqual({ text: 'He circles it with a *.' });
    expect(readEmphasis('*starts here and never stops')).toEqual({ text: '*starts here and never stops' });
  });

  it('the delimiters have to hug their words', () => {
    expect(readEmphasis('a * b * c')).toEqual({ text: 'a * b * c' });
  });

  it('an underscore inside a word is part of the word', () => {
    expect(readEmphasis('open the file_name_here on the desk')).toEqual({ text: 'open the file_name_here on the desk' });
  });

  it('a backslash makes one literal, and takes itself out of the words', () => {
    expect(readEmphasis('a real \\*asterisk\\* here')).toEqual({ text: 'a real *asterisk* here' });
  });
});

describe('the three, and the two of them together', () => {
  it('reads each one', () => {
    expect(readEmphasis('*a*').runs).toEqual([{ text: 'a', italic: true }]);
    expect(readEmphasis('**a**').runs).toEqual([{ text: 'a', bold: true }]);
    expect(readEmphasis('_a_').runs).toEqual([{ text: 'a', underline: true }]);
    expect(readEmphasis('***a***').runs).toEqual([{ text: 'a', bold: true, italic: true }]);
  });

  it('the car EXPLODES, bold and all caps, which is what a shock looks like', () => {
    const got = readEmphasis('The car **EXPLODES**.');
    expect(got.text).toBe('The car EXPLODES.');
    expect(got.runs?.[1]).toEqual({ text: 'EXPLODES', bold: true });
  });

  it('underline on a phrase', () => {
    const got = readEmphasis('He pockets the _sugar packet_ on the way out.');
    expect(got.runs?.[1]).toEqual({ text: 'sugar packet', underline: true });
  });
});

describe('writing is the inverse of reading, which is what a round trip rests on', () => {
  const lines = [
    'tucks the hem of her rain *slicker* into her tool belt.',
    'a Waltz (*Valse* *Lente* Con *Moto*)',
    '(*tra*-la-*lee*)',
    'Otto *ciao*. *A-Ok*.',
    'The car **EXPLODES**.',
    'He pockets the _sugar packet_ on the way out.',
    '***everything at once***',
    'nothing emphasized at all',
  ];

  it('every line survives read then write then read', () => {
    for (const line of lines) {
      const first = readEmphasis(line);
      const written = writeEmphasis(first.text, first.runs);
      const second = readEmphasis(written);
      expect(second.text).toBe(first.text);
      expect(second.runs).toEqual(first.runs);
    }
  });

  it('a real asterisk in the words comes back a real asterisk', () => {
    // It goes out escaped so that reading it back does not turn it into emphasis.
    const written = writeEmphasis('The clock reads 4 * 3.');
    expect(readEmphasis(written).text).toBe('The clock reads 4 * 3.');
  });

  it('a space on the edge of a run stays outside the delimiters', () => {
    // `* word *` is not emphasis in Fountain, so a run that arrived with a space on it would otherwise be written in a
    // form that cannot be read back.
    const written = writeEmphasis('a b c', [{ text: 'a' }, { text: ' b ', italic: true }, { text: 'c' }]);
    expect(written).toBe('a *b* c');
    expect(readEmphasis(written).text).toBe('a b c');
  });

  it('a line with no emphasis is written unchanged, bar the escapes', () => {
    expect(writeEmphasis('He turns off the light.')).toBe('He turns off the light.');
  });
});
