// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// WHICH LANGUAGE A SCRIPT IS IN, AND THAI WORDS. The Thai here is made up for the test.

import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { countWords, dominantAlphabet, languageOf, thaiWords } from '../src/language.ts';

describe('the language of a script', () => {
  it('is Thai when most of its letters are Thai, whatever English its headings are in', () => {
    expect(languageOf('Scene 1 EXT. ตลาดเช้า / Day\nมะลิเดินกลับบ้านคนเดียว แล้วนั่งลงที่หน้าร้าน\nCUT TO:')).toBe('th');
  });

  it('is English for an English script', () => {
    expect(languageOf('INT. KITCHEN - DAY\nMara waits by the window. She looks at the clock and then at the door, as if it were going to open for her.')).toBe('en');
  });

  it('is undetermined for the Latin alphabet in another language, never called English', () => {
    expect(languageOf('María entra en la cocina. Mira por la ventana y no dice nada. Su madre está sentada junto a la mesa, con las manos sobre el mantel.')).toBe('und');
  });

  it('names the alphabet', () => {
    expect(dominantAlphabet('Анна входит в комнату')?.alphabet).toBe('cyrillic');
    expect(dominantAlphabet('12 \u2014 34')).toBeNull();
  });
});

describe('Thai words', () => {
  it('finds the words of a line written without spaces', () => {
    const words = thaiWords('มะลิเดินกลับบ้านคนเดียว');
    expect(words.length).toBeGreaterThan(3);
    expect(words.join('')).toBe('มะลิเดินกลับบ้านคนเดียว');
  });

  it('adds nothing for a line with no Thai, so English counts as it did', () => {
    expect(thaiWords('Mara waits by the window.')).toEqual([]);
    expect(countWords('Mara waits  by the window.')).toBe(5);
  });

  it('counts Thai words and the English ones beside them', () => {
    expect(countWords('มะลิเดินกลับบ้านคนเดียว')).toBeGreaterThan(3);
    expect(countWords('POV มะลิ')).toBe(countWords('มะลิ') + 1);
  });
});
