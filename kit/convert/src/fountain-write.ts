// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// PARAGRAPHS OUT AS FOUNTAIN TEXT. The Word reader (docx.ts) and the kit's Final Draft reader (kit/issuer/src/fdx.ts)
// give paragraphs with their kinds; this writes them as Fountain, so every file comes out of the converter in the same
// form.
//
// The test of this file is that a Fountain reader gives the same paragraphs back. So a scene heading Fountain would
// not recognize on its own is forced with a dot, a cue that is not all capitals is forced with an @, every transition
// is forced with a >, and an action line that would be read back as a heading, a cue, a transition or one of
// Fountain's marks is forced with a !. Nothing is added to the words: a parenthetical that is not wholly in
// parentheses is written as a line of the speech, which is what Fountain reads it as.
//
// What a paragraph carries besides its words is written in Fountain's own marks: a scene number as #12#, an omitted
// scene as a page prints it (".13 OMITTED 13"), the second cue of dual dialogue with a caret (^), emphasis as
// *italic*, **bold** and _underline_, and script notes as [[...]] on lines of their own, so their words never join
// the paragraph's.

import { readEmphasis, writeEmphasis } from './emphasis.ts';
import type { ScriptBlock, ScriptRun } from './blocks.ts';

/** A slug Fountain would not recognize on its own is forced with a dot. */
const SCENE_PREFIX = /^(int|ext|est|int\.?\/ext|i\/e)[.\s]/i;

/** A line's runs, whatever it arrived carrying: its own, or the Fountain emphasis in its text. */
function runsOf(block: ScriptBlock): readonly ScriptRun[] {
  if (block.runs?.length) return block.runs;
  const read = readEmphasis(block.text);
  return read.runs ?? [{ text: read.text }];
}

/** The plain words of a line. */
function wordsOf(block: ScriptBlock): string {
  if (block.runs?.length) return block.text;
  return readEmphasis(block.text).text;
}

/** A scene number Fountain can carry between its hashes. */
const NUMBER = /^[A-Za-z0-9.-]+$/;

/** An action line that opens with one of Fountain's marks (a forced heading, action, cue, transition, lyric, section,
 *  synopsis or a boneyard) would be read as that mark. */
const MARK = /^(?:[.!@~>#=]|\/\*)/;

/** A line break inside a heading, a cue, a transition, an action line or a parenthetical would make two paragraphs of
 *  one when read back, so it becomes a space. Only a speech keeps its lines (the page rules join them again). */
const oneLine = (s: string): string => s.replace(/\s*\n\s*/g, ' ');

/** The paragraphs as Fountain text, with no title page. */
export function toFountain(blocks: readonly ScriptBlock[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    const speech = b.kind === 'dialogue';
    const text = speech ? writeEmphasis(wordsOf(b), b.runs ?? runsOf(b)) : oneLine(writeEmphasis(wordsOf(b), b.runs ?? runsOf(b)));
    const plain = speech ? wordsOf(b) : oneLine(wordsOf(b));
    switch (b.kind) {
      case 'scene': {
        out.push('');
        const n = b.number && NUMBER.test(b.number) ? b.number : '';
        // an omitted scene is written as a page prints it, since Fountain has no mark for one; the page rules read it
        // back as an omitted scene that keeps its number
        if (b.omitted) out.push(n ? `.${n} OMITTED ${n}` : '.OMITTED');
        else {
          const slug = plain.toUpperCase();
          out.push((SCENE_PREFIX.test(slug) ? slug : `.${slug}`) + (n ? ` #${n}#` : ''));
        }
        break;
      }
      case 'character': {
        out.push('');
        // Forced with an @ where the name is not all capitals or carries something a reader would not take as a cue.
        // A cue that comes back as an action line is a scene with a speaker missing.
        const cue = /^[A-Z0-9 .'\-()]+$/.test(plain.toUpperCase()) ? plain.toUpperCase() : `@${plain}`;
        out.push(b.dual ? `${cue} ^` : cue);
        break;
      }
      case 'parenthetical':
        // only words wholly in parentheses are a parenthetical; anything else is a line of the speech, as written
        out.push(text);
        break;
      case 'dialogue':
        out.push(text);
        break;
      case 'transition':
        out.push('', `> ${plain.toUpperCase()}`);
        break;
      default: {
        out.push('');
        // centered on the page: Fountain's > THE END <, which both Fountain readers take back as centered action
        if (b.centered) {
          out.push(`> ${text.trim()} <`);
          break;
        }
        // An action line that looks like a slug, a cue or a mark is forced with a !. A line reading "OTTO VANCE" as
        // action would come back as a character cue and take the paragraph under it as dialogue.
        const looksOther = b.keepAction || SCENE_PREFIX.test(plain) || MARK.test(plain) || (plain === plain.toUpperCase() && /[A-Z]/.test(plain));
        out.push(looksOther ? `!${text}` : text);
      }
    }
    for (const note of b.notes ?? []) if (oneLine(note).trim()) out.push(`[[${oneLine(note).trim()}]]`);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
