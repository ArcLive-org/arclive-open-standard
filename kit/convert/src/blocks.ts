// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A screenplay's paragraphs, as the converter reads them between a file and its Fountain text. A paragraph from the
// kit's own Final Draft reader (kit/issuer/src/blocks.ts) fits this shape as it is.

/** Fountain's six main elements, one for one. */
export type ScriptBlockKind = 'scene' | 'action' | 'character' | 'parenthetical' | 'dialogue' | 'transition';

/** One stretch of a line emphasized the same way throughout. */
export interface ScriptRun {
  text: string;
  bold?: true;
  italic?: true;
  underline?: true;
}

/** One paragraph of a screenplay. */
export interface ScriptBlock {
  kind: ScriptBlockKind;
  /** the whole line as plain words */
  text: string;
  /** the line broken at its emphasis, when any of it is emphasized. Joining the runs' text always gives `text`. */
  runs?: readonly ScriptRun[];
  /** Fountain's forced action: a line kept as action though it reads as a scene heading */
  keepAction?: true;
  /** the casing the file typed, on a scene heading or a cue whose words are drawn in capitals */
  typed?: string;
  /** on a scene heading: its number, written as Fountain writes one (#12#) */
  number?: string;
  /** on a scene heading: the file says the scene is omitted */
  omitted?: true;
  /** on a character cue: the second speaker of dual dialogue, written with Fountain's caret */
  dual?: true;
  /** script notes attached to the paragraph, written as Fountain notes ([[...]]) on lines of their own */
  notes?: readonly string[];
  /** on action: the file sets it centered on the page, written as Fountain's > THE END < */
  centered?: true;
}
