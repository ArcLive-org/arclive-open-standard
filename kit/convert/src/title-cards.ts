// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE LINES THAT LOOK LIKE A CUE AND ARE NOT A PERSON. "THE END", "FADE IN", "MAIN TITLES": upper case, short, and
// on a page that carries during-credits cards they are followed by a non-blank line, which is the one thing the
// Fountain reader uses to tell a name from a shouted action line. An outline that ends "THE END" and then a credits
// card would otherwise have THE END as its only character.
//
// ONE LIST, TWO READERS. The PDF reader (pdf/classify.ts) calls these transitions, and the Fountain reader
// (fountain-read.ts) never takes one for a cue, so the two cannot disagree about which upper-case lines are furniture.

export const TITLE_CARD =
  /^(FADE IN|FADE OUT|FADE TO BLACK|THE END|MAIN TITLES?|END CREDITS|MAIN ON END|TITLE CARD)\s*[:.]?$/i;
