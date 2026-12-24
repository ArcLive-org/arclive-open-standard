// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE PAGE READER'S RULES. Every reader in the kit (Fountain and Final Draft; a PDF or a Word file reaches the Fountain
// reader through kit/convert) turns its file into paragraphs of the same kinds, and then runs them through these rules,
// so one script in two formats gives the same scene splits, the same block kinds and the same fingerprints (0.2.0
// draft, 3.4). The README lists each rule beside its test.

import type { ScriptBlock, ScriptRun } from './blocks.ts';

/** R1. A scene starts at a heading, and a heading begins INT, EXT, EST, INT./EXT., EXT./INT. or I/E. Fountain's forced
 *  heading (a line that starts with a full stop) and a paragraph Final Draft calls a Scene Heading also start one. */
export const HEADING = /^(?:int|ext|est|int\.?\s*\/\s*ext|ext\.?\s*\/\s*int|int\.?\s*-\s*ext|i\s*\/\s*e)[.\s]/i;

/** R2. A scene number on either side of a heading, as Fountain writes it (#12A#) or as a page prints it (12A ... 12A). */
const FOUNTAIN_NUMBER = /\s*#([^#\s]+)#\s*$/;
const PRINTED_NUMBER = /^([A-Z]?\d+[A-Z]*(?:-\d+[A-Z]*)?)\s+(.+?)(?:\s+\1)?$/;

/** R3. A shot names what the camera sees inside a scene. It never starts a scene, and it is never a character's name. */
export const SHOT = /^(?:angle on|another angle|reverse angle|close on|close up|closeup|extreme close|ecu\b|cu\b|insert\b|pov\b|.*'s pov$|wide shot|wide on|back to scene|back on|on (?:the )?[a-z]|over the shoulder|ots\b|tracking|moving shot|series of shots|montage\b|end montage|end of montage|aerial|later$|moments later$|continuous$)/i;

/** R4. INTERCUT lines say two places are cut between. They never start a scene. */
export const INTERCUT = /^intercut\b|\bintercut with\b|^end intercut/i;

/** R5. What a page layout adds, left out of the words: MORE, CONTINUED, page numbers, revision asterisks. */
const LAYOUT_ONLY = /^(?:\(more\)|\(continued\)|continued:?(?:\s*\(\d+\))?|\(cont'?d\)|cont'?d:?|\d{1,3}\.?|\*+)$/i;
const MARGIN_STAR = /\s+\*+$|^\*+\s+/g;
/** R6. A character's "continued" mark, which a page layout adds when one person speaks across a break. */
const CONT_D = /\s*\((?:cont'?d|cont[’']d|continued|cont\.)\)\s*/gi;

/** R7. A scene the file says is omitted: "42 OMITTED", "OMITTED 42", or a Final Draft scene so marked. */
const OMITTED = /^(?:([A-Z]?\d+[A-Z]*)\s+)?omitted(?:\s+([A-Z]?\d+[A-Z]*))?$/i;

/** R8. A parenthetical is words wholly in parentheses. A paragraph that goes on after the closing parenthesis, as in
 *  "(laughing) That's weird", is dialogue, as Fountain reads it, whatever another program called it. */
const WHOLLY_IN_PARENTHESES = /^\([^]*\)$/;

/** R10. A paragraph that is only a standard transition phrase is a transition, whatever the file called it.
 *  A closed list, compared by its words, so capitals and punctuation do not matter: "FADE IN:", "Fade in."
 *  and "FADE IN" are all the same phrase. A line someone speaks is not a transition, so dialogue keeps its kind. */
export const TRANSITIONS: readonly string[] = [
  'fade in', 'fade out', 'fade to', 'fade to black', 'fade to white', 'fade up', 'cut to', 'cut to black', 'smash cut to',
  'match cut to', 'jump cut to', 'hard cut to', 'quick cut to', 'time cut', 'dissolve to', 'match dissolve to',
  'cross dissolve to', 'wipe to', 'iris in', 'iris out',
];
const TRANSITION_WORDS = new Set(TRANSITIONS);
const phraseOf = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

export function tidyBlocks(input: readonly ScriptBlock[]): ScriptBlock[] {
  const out: ScriptBlock[] = [];
  for (const b0 of input) {
    let b: ScriptBlock = { ...b0, text: b0.text.replace(MARGIN_STAR, '').trim() };
    if (b.runs) b = keepRuns(b, b0.text);
    if (!b.text || LAYOUT_ONLY.test(b.text)) continue;
    if (b.kind === 'parenthetical' && !WHOLLY_IN_PARENTHESES.test(b.text)) b = { ...b, kind: 'dialogue' };
    if (b.kind === 'character') {
      b.text = b.text.replace(CONT_D, ' ').replace(/\s+/g, ' ').trim();
      if (b.runs) b = keepRuns(b, b0.text);
      if (SHOT.test(b.text) || INTERCUT.test(b.text)) b = { ...b, kind: 'action' };
    }
    const om = OMITTED.exec(b.text);
    if (om && (om[1] || om[2] || b.kind === 'scene')) {
      // the omission of a scene is a revision, so a mark on the OMITTED line stays with the scene
      out.push({ kind: 'scene', text: 'OMITTED', omitted: true, ...((om[1] ?? om[2] ?? b.number) ? { number: om[1] ?? om[2] ?? b.number } : {}), ...(b.revision ? { revision: b.revision } : {}) });
      continue;
    }
    if (b.kind === 'scene') {
      const f = FOUNTAIN_NUMBER.exec(b.text);
      if (f) b = { ...b, text: b.text.replace(FOUNTAIN_NUMBER, '').trim(), number: b.number ?? f[1] };
      const p = PRINTED_NUMBER.exec(b.text);
      if (p && HEADING.test(p[2])) b = { ...b, text: p[2].trim(), number: b.number ?? p[1] };
    }
    if (b.kind === 'action' && HEADING.test(b.text) && b.text === b.text.toUpperCase() && !b.keepAction) b = { ...b, kind: 'scene' };
    if (!['scene', 'transition', 'dialogue', 'parenthetical'].includes(b.kind) && TRANSITION_WORDS.has(phraseOf(b.text))) b = { ...b, kind: 'transition' };
    // R9. One speech is one paragraph: dialogue that follows dialogue, with nothing between, joins it. A page cannot show
    // where a writer pressed return inside a speech, so every reader joins it the same way.
    const last = out[out.length - 1];
    if (b.kind === 'dialogue' && last?.kind === 'dialogue') {
      const joined: ScriptBlock = { ...last, text: `${last.text}\n${b.text}` };
      if (last.runs || b.runs) joined.runs = [...(last.runs ?? [{ text: last.text }]), { text: '\n' }, ...(b.runs ?? [{ text: b.text }])];
      if (b.notes) joined.notes = [...(last.notes ?? []), ...b.notes];
      out[out.length - 1] = joined;
      continue;
    }
    out.push(b);
  }
  return out;
}

/** A paragraph's emphasis runs, cut to the words the rules kept of `from`. Runs that no longer give the words are
 *  dropped: emphasis is for a writer to see again, and the words are what count. */
function keepRuns(b: ScriptBlock, from: string): ScriptBlock {
  const at = from.indexOf(b.text);
  const { runs, ...rest } = b;
  if (!runs || at < 0) return rest;
  const end = at + b.text.length;
  const kept: ScriptRun[] = [];
  let pos = 0;
  for (const r of runs) {
    const s = Math.max(at, pos);
    const e = Math.min(end, pos + r.text.length);
    if (e > s) kept.push({ ...r, text: r.text.slice(s - pos, e - pos) });
    pos += r.text.length;
  }
  return pos === from.length && kept.some((r) => r.bold || r.italic || r.underline) ? { ...rest, runs: kept } : rest;
}

/** A length written as Final Draft writes it ("3/8", "1 3/8", "2") in whole eighths: 3, 11, 16. */
export function eighthsOf(text: string | null | undefined): number | null {
  const m = /^\s*(?:(\d+)\s*)?(?:(\d+)\s*\/\s*8)?\s*$/.exec(text ?? '');
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  const n = Number(m[1] ?? 0) * 8 + Number(m[2] ?? 0);
  return n > 0 ? n : null;
}

/** A length estimated from the line count of a standard page: 50 lines once the margins Final Draft keeps are counted, action 61 characters wide, dialogue 35,
 *  parentheticals 25, a blank line before each paragraph that is not dialogue or a parenthetical. Never under 1. */
const WIDTH: Record<string, number> = { scene: 61, action: 61, character: 38, parenthetical: 25, dialogue: 35, transition: 61 };
export function estimateEighths(blocks: readonly ScriptBlock[]): number {
  let lines = 0;
  for (const b of blocks) {
    const w = WIDTH[b.kind] ?? 61;
    const wrapped = b.text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / w)), 0);
    lines += wrapped + (b.kind === 'dialogue' || b.kind === 'parenthetical' ? 0 : 1);
  }
  return Math.max(1, Math.round((lines / 50) * 8));
}
