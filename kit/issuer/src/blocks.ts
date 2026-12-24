// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A screenplay's paragraphs.

/** The kinds of paragraph a screenplay has. */
export type ScriptBlockKind = 'scene' | 'action' | 'character' | 'parenthetical' | 'dialogue' | 'transition';

/** One paragraph of a screenplay. */
export interface ScriptBlock {
  kind: ScriptBlockKind;
  text: string;
  /** Fountain's forced action: a line that reads as a scene heading and is kept as action. */
  keepAction?: true;
  /** On a scene heading: the scene number as printed (55, 55A, A56). Never part of the heading's words. */
  number?: string;
  /** On a scene heading: the scene's length in whole eighths of a page, and how it was measured (0.2.0 draft, 5.12). */
  length?: { eighths: number; by: 'file' | 'layout' | 'lines' };
  /** On a scene heading: the label of the page the scene starts on, when the file gives it. */
  page?: string;
  /** On a scene heading: the label of the page the scene ends on, when the file gives it (a PDF does; Final Draft does not). */
  pageTo?: string;
  /** On a scene heading: the file says the scene is omitted. */
  omitted?: true;
  /** The id of the revision set that marked this paragraph, when the file carries revision marks. */
  revision?: string;
  // What a writer sees and no fingerprint or Atlas uses. A reader keeps it so a converter can write it out again.
  /** The words broken at their emphasis, when the file marks some of them; joined, the runs give `text`. */
  runs?: ScriptRun[];
  /** Script notes attached to this paragraph, each as its own words. Never part of `text`. */
  notes?: string[];
  /** On a character cue: the second speaker of dual dialogue, side by side with the one before. */
  dual?: true;
  /** On action: the file sets the paragraph centered on the page (Fountain's > THE END <). */
  centered?: true;
}

/** The state of the script's pages, only as the source file states it (0.2.0 draft, 5.12). */
export interface PagesState {
  scenes_locked?: boolean;
  pages_locked?: boolean;
  revisions?: Array<{ id: string; label: string; date?: string }>;
  current?: string;
}

/** A stretch of a line with one emphasis, as Fountain marks it with asterisks and underscores. */
export interface ScriptRun {
  text: string;
  bold?: true;
  italic?: true;
  underline?: true;
}
