// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// FOUNTAIN'S EMPHASIS, READ AND WRITTEN BY ONE SET OF RULES.
//
// Final Draft and Word files carry italics, bold and underlines on the words themselves, and a screenplay uses them for
// real work: a word in another language, a word to stress for the actor, an object that matters. When such a file
// becomes Fountain text, that emphasis has to come through as Fountain's own delimiters, and a reader of that text has
// to take the delimiters back off, or a line ends up holding literal asterisks.
//
// THE RULES ARE FOUNTAIN'S:
//
//     *italic*      **bold**      ***bold italic***      _underline_
//
// and a backslash escapes a delimiter that is meant literally. Three things this holds to that a naive regex would
// not:
//
//   1. A LONE DELIMITER IS A CHARACTER, not a broken tag. "4 * 3" is arithmetic and "the file_name" is a file name.
//      An unclosed run is left exactly as it was typed.
//   2. THE DELIMITERS MUST HUG THEIR WORDS, AND SIT ON A WORD BOUNDARY. `* word *` is not emphasis in Fountain: an
//      opener cannot be followed by a space, a closer cannot be preceded by one, and neither may sit INSIDE a word,
//      which is what keeps `file_name_here` a file name rather than an underline round "name". `(*bon*-*voyage*)`
//      still reads as two italics, because a bracket and a hyphen are not word characters.
//   3. WRITING IS THE INVERSE OF READING. `readEmphasis(writeEmphasis(runs))` gives the same runs back for every run
//      this can produce.

import type { ScriptRun } from './blocks.ts';

/** A line as plain words, and the emphasis beside them when there is any. `runs` is absent on a line with no
 *  emphasis, which is nearly every line. */
export interface EmphasizedLine {
  text: string;
  runs?: ScriptRun[];
}

type Flags = { bold?: true; italic?: true; underline?: true };

const same = (a: Flags, b: Flags) =>
  Boolean(a.bold) === Boolean(b.bold) &&
  Boolean(a.italic) === Boolean(b.italic) &&
  Boolean(a.underline) === Boolean(b.underline);

const plain = (f: Flags) => !f.bold && !f.italic && !f.underline;

/** A delimiter may not sit inside a word. Undefined is the edge of the line, which counts. */
const WORD = /[A-Za-z0-9]/;
const boundary = (c: string | undefined) => c === undefined || !WORD.test(c);

/** READ. Fountain emphasis in, plain words plus runs out.
 *
 *  Scanned rather than matched with a regex, because the interesting cases are all about what is NOT emphasis: a lone
 *  asterisk, an underscore inside a word, a run that never closes. A scanner can leave those alone; a regex has to be
 *  talked out of them one at a time. */
export function readEmphasis(src: string): EmphasizedLine {
  const out: ScriptRun[] = [];
  let buf = '';
  const flags: Flags = {};

  const flush = () => {
    if (!buf) return;
    const run: ScriptRun = { text: buf };
    if (flags.bold) run.bold = true;
    if (flags.italic) run.italic = true;
    if (flags.underline) run.underline = true;
    const last = out[out.length - 1];
    if (last && same(last, run)) last.text += run.text;
    else out.push(run);
    buf = '';
  };

  for (let i = 0; i < src.length; i++) {
    const c = src[i];

    // A BACKSLASH MAKES THE NEXT CHARACTER LITERAL, and takes itself out of the words. This is how a writer puts a
    // real asterisk in a line about a footnote.
    if (c === '\\' && i + 1 < src.length && '*_\\'.includes(src[i + 1])) {
      buf += src[i + 1];
      i++;
      continue;
    }

    if (c !== '*' && c !== '_') {
      buf += c;
      continue;
    }

    // How many of this delimiter are stacked here: * ** or ***.
    let run = 1;
    while (run < 3 && src[i + run] === c) run++;
    const kinds: Array<keyof Flags> =
      c === '_' ? ['underline'] : run === 1 ? ['italic'] : run === 2 ? ['bold'] : ['bold', 'italic'];
    const open = kinds.every((k) => !flags[k]);

    if (open) {
      // AN OPENER HUGS THE WORD AFTER IT and must have a closer to reach. Neither true means the character is a
      // character: "4 * 3", "a lone * here".
      const after = src[i + run];
      if (
        after === undefined ||
        after === ' ' ||
        after === '\t' ||
        !boundary(src[i - 1]) ||
        !closerAhead(src, i + run, c, run)
      ) {
        buf += c;
        continue;
      }
      flush();
      for (const k of kinds) flags[k] = true;
      i += run - 1;
      continue;
    }

    // A CLOSER HUGS THE WORD BEFORE IT. `*word *` never closes, so the asterisk is literal and the run keeps looking
    // for a real one.
    const before = src[i - 1];
    if (before === undefined || before === ' ' || before === '\t' || !boundary(src[i + run])) {
      buf += c;
      continue;
    }
    flush();
    for (const k of kinds) delete flags[k];
    i += run - 1;
  }

  // ANYTHING STILL OPEN AT THE END NEVER CLOSED, so it was not emphasis at all. Fall back to the line exactly as it
  // was typed rather than italicizing the rest of somebody's sentence.
  if (!plain(flags)) return { text: stripEscapes(src) };

  flush();
  if (!out.some((r) => r.bold || r.italic || r.underline)) {
    return { text: out.map((r) => r.text).join('') };
  }
  return { text: out.map((r) => r.text).join(''), runs: out };
}

/** Is there a closing delimiter of this shape ahead, hugging the word before it? Answering no is what lets a lone
 *  asterisk stay a lone asterisk. */
function closerAhead(src: string, from: number, c: string, run: number): boolean {
  for (let i = from; i < src.length; i++) {
    if (src[i] === '\\') {
      i++;
      continue;
    }
    if (src[i] !== c) continue;
    let n = 1;
    while (n < 3 && src[i + n] === c) n++;
    if (n !== run) continue;
    const before = src[i - 1];
    if (before === undefined || before === ' ' || before === '\t') continue;
    if (!boundary(src[i + n])) continue;
    return true;
  }
  return false;
}

const stripEscapes = (s: string) => s.replace(/\\([*_\\])/g, '$1');

/** The delimiter for a set of flags, longest first so bold italic is *** and not ** then *. */
const OPEN: Array<[keyof Flags, string]> = [
  ['bold', '**'],
  ['italic', '*'],
];

/** WRITE. Runs in, Fountain emphasis out. The inverse of readEmphasis.
 *
 *  Underline nests OUTSIDE the asterisks, because `_**word**_` reads back cleanly and `**_word_**` makes the
 *  underscore look like part of the bold's own text to a reader that handles asterisks first. */
export function writeEmphasis(text: string, runs?: readonly ScriptRun[]): string {
  if (!runs?.length) return escapeEmphasis(text);
  let out = '';
  for (const r of runs) {
    const body = escapeEmphasis(r.text);
    if (!body) continue;
    // The delimiters have to hug the words, so leading and trailing spaces stay OUTSIDE them: `* word *` is not
    // emphasis, and a run that arrived with a space on it is common.
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(body)!;
    const [, lead, core, trail] = m;
    if (!core) {
      out += body;
      continue;
    }
    let wrapped = core;
    for (const [flag, d] of OPEN) if (r[flag]) wrapped = d + wrapped + d;
    if (r.underline) wrapped = '_' + wrapped + '_';
    out += lead + wrapped + trail;
  }
  return out;
}

/** A real asterisk or underscore in a writer's own words, escaped so reading it back does not turn it into emphasis.
 *  Only the characters that could be read as a delimiter. */
const escapeEmphasis = (s: string) => s.replace(/([*_\\])/g, '\\$1');
