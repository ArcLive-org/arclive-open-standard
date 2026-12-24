// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A TITLE CARD IS NOT A PERSON. An outline that ends "THE END" and then carries a during-credits card would otherwise
// pass the what-follows test for a cue, and THE END would be its only character. The PDF reader and the Fountain reader
// share one list of such lines (title-cards.ts).

import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { parseFountain } from '../src/fountain-read.ts';
import { TITLE_CARD } from '../src/title-cards.ts';

const kinds = (src: string) => parseFountain(src).blocks.map((b) => b.kind);

describe('THE END is furniture, not a cue', () => {
  it('a title card followed by a credits card is not a character', () => {
    const src = `EXT. CLIFF - DAY
The old man waves from the edge, and is gone.
THE END
During the credits: two sisters on a beach, arguing.
`;
    expect(kinds(src)).not.toContain('character');
  });

  it('a person followed by a line is still a cue', () => {
    const src = `EXT. CLIFF - DAY
MAN #2
Hold on a second.
`;
    expect(kinds(src)).toContain('character');
  });

  it("the list is the PDF reader's list, punctuation and all", () => {
    for (const line of ['THE END', 'THE END.', 'FADE IN:', 'MAIN TITLES', 'END CREDITS', 'TITLE CARD:']) {
      expect(TITLE_CARD.test(line)).toBe(true);
    }
    for (const line of ['THE ENDING', 'ROSE', 'MAN #2', 'THE END OF THE LINE']) {
      expect(TITLE_CARD.test(line)).toBe(false);
    }
  });
});
