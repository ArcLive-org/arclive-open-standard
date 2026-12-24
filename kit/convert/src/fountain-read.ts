// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// FOUNTAIN IN, for the converter's own use. A Word file that holds plain paragraphs, or a printed page read by the PDF
// reader, is read as Fountain text into paragraphs here, so the Word reader can work on them (take off an app's
// automatic (CONT'D), join lines a copy out of a PDF broke) before it writes Fountain again (fountain-write.ts).
//
// It reads Fountain's six main elements and keeps what is not a line of the screenplay (notes, sections, synopses,
// the boneyard) apart, with the place each one stood. The issuer reads the converter's output with its own Fountain
// reader and its own page rules; this one never decides what an issuer sees.

import { readEmphasis } from './emphasis.ts';
import { TITLE_CARD } from './title-cards.ts';
import type { ScriptBlock, ScriptBlockKind } from './blocks.ts';

/** What the file carries that is not the screenplay:
 *
 *    note      `[[...]]`      the writer's marginalia, at a point in the pages
 *    section   `# ...`        the document's own outline
 *    synopsis  `= ...`        a line describing the scene it sits with
 *    boneyard  `/* ... *\/`   words that were script, taken out, and kept */
export type AsideKind = 'note' | 'section' | 'synopsis' | 'boneyard';

export interface FountainAside {
  kind: AsideKind;
  /** the words, with the sigil taken off */
  text: string;
  /** how many blocks precede it, so it can be put back where it was */
  at: number;
  /** section depth (`#` = 1, `##` = 2); absent on everything else */
  depth?: number;
}

export interface FountainFile {
  /** the title page or front matter, lower-cased keys */
  meta: Record<string, string>;
  blocks: ScriptBlock[];
  /** everything the file carries that is not a line of the screenplay, in the order it appeared */
  asides: FountainAside[];
}

/** A scene heading opens with one of Fountain's prefixes, or is forced with a leading dot. */
const SCENE = /^(int|ext|est|int\.?\/ext|i\/e)[.\s]/i;

/** A transition is upper case and lands on TO:, or is forced with a leading `>`. */
const TRANSITION = /^[A-Z0-9\s'&.,()-]*\bTO:$/;

/** Blank once the invisible characters are gone. Converted files carry stray no-break spaces, and a line that looks
 *  blank has to BE blank or every cue after it is misread. */
const blank = (l: string) => l.replace(/[\s\u200b]+/g, '') === '';

/** A character cue: upper case, may carry an extension and the dual-dialogue caret. Digits and punctuation are allowed
 *  because "MAN #2" and "MRS. GRAY" are cues. It must contain a letter, which is what keeps "1985" and "---" out. */
function isCue(line: string): boolean {
  const t = line.trim().replace(/\s*\^$/, '');
  if (!t || t.length > 60) return false;
  if (!/[A-Za-z]/.test(t)) return false;
  const bare = t.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (!bare) return false;
  return bare === bare.toUpperCase() && !SCENE.test(bare) && !TRANSITION.test(t);
}

/** FOUNTAIN'S OWN TITLE-PAGE KEYS. The spec's list, and the guard that keeps this from eating a line of somebody's
 *  script: a title page is only read where the FIRST line is one of these. Without that, an opening action line
 *  reading "MIRIAM: get the files" is a title page with a key called MIRIAM, and the writer's first line is gone. */
const TITLE_KEYS = new Set([
  'title',
  'credit',
  'author',
  'authors',
  'source',
  'draft date',
  'date',
  'contact',
  'copyright',
  'notes',
  'revision',
]);

/** Strip the title page and hand back what it said. Two shapes: YAML front matter between `---` rules, and Fountain's
 *  own title page, bare `Title: ...` lines at the very top, ended by a blank line. */
function splitMeta(src: string): { meta: Record<string, string>; body: string } {
  const meta: Record<string, string> = {};
  const text = src.replace(/^\ufeff/, '');

  if (text.startsWith('---')) {
    const end = text.indexOf('\n---', 3);
    if (end < 0) return { meta, body: text };
    for (const line of text.slice(3, end).split('\n')) {
      const m = /^([A-Za-z_][\w -]*)\s*:\s*(.*)$/.exec(line.trim());
      if (m) meta[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, '');
    }
    return { meta, body: text.slice(end + 4) };
  }

  const lines = text.split(/\r?\n/);
  const first = /^([A-Za-z][\w -]*)\s*:\s*(.*)$/.exec(lines[0] ?? '');
  if (!first || !TITLE_KEYS.has(first[1].trim().toLowerCase())) return { meta, body: text };

  let i = 0;
  let key = '';
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') break; // a blank line ends the title page
    const m = /^([A-Za-z][\w -]*)\s*:\s*(.*)$/.exec(line);
    if (m && TITLE_KEYS.has(m[1].trim().toLowerCase())) {
      key = m[1].trim().toLowerCase();
      meta[key] = m[2].trim();
      continue;
    }
    // AN INDENTED LINE CONTINUES THE VALUE ABOVE IT, which is how Fountain writes a two-line credit. A line that is
    // neither a key nor a continuation ends the title page, so half a title page never swallows the first scene.
    if (key && /^\s+\S/.test(line)) {
      meta[key] = (meta[key] ? meta[key] + ' ' : '') + line.trim();
      continue;
    }
    return { meta: {}, body: text };
  }
  return { meta, body: lines.slice(i + 1).join('\n') };
}

/** The kinds that carry emphasis: what somebody says and what the camera sees. Never a slug, a cue or a transition,
 *  which are typed in capitals and have no business with an asterisk in them. The same set the Final Draft reader
 *  holds (fdx.ts). */
const EMPHASIS_KINDS = new Set<ScriptBlockKind>(['action', 'dialogue', 'parenthetical']);

/** One screenplay, read. */
export function parseFountain(src: string): FountainFile {
  const { meta, body } = splitMeta(src);
  const lines = body.split(/\r?\n/);
  const blocks: ScriptBlock[] = [];
  const asides: FountainAside[] = [];
  const aside = (kind: AsideKind, text: string, depth?: number) => {
    const t = text.trim();
    if (t) asides.push({ kind, text: t, at: blocks.length, ...(depth ? { depth } : {}) });
  };

  const push = (kind: ScriptBlockKind, text: string, extra: Partial<ScriptBlock> = {}) => {
    const t = text.trim();
    if (!t) return;
    // Fountain's emphasis is part of the script, not punctuation to carry through as words.
    if (!EMPHASIS_KINDS.has(kind)) {
      blocks.push({ kind, text: t, ...extra });
      return;
    }
    const { text: words, runs } = readEmphasis(t);
    blocks.push(runs ? { kind, text: words, runs, ...extra } : { kind, text: words, ...extra });
  };

  /** true while the lines being read belong to somebody who is speaking */
  let speaking = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();

    if (blank(raw)) {
      speaking = false;
      continue;
    }

    // Fountain's own metadata: not a line of the screenplay, and not nothing. Kept with the place it stood.
    const section = line.match(/^(#{1,6})\s+(.*)$/);
    if (section) {
      aside('section', section[2], section[1].length);
      continue;
    }
    if (line.startsWith('=') && !line.startsWith('==')) {
      aside('synopsis', line.slice(1).trim());
      continue;
    }
    if (line.startsWith('[[') && line.endsWith(']]')) {
      aside('note', line.slice(2, -2).trim());
      continue;
    }
    if (line.startsWith('/*')) {
      // The boneyard runs to its close. Kept whole, with its own line breaks.
      const held: string[] = [line.replace(/^\/\*/, '')];
      while (i < lines.length && !lines[i].includes('*/')) {
        i++;
        if (i < lines.length) held.push(lines[i]);
      }
      aside('boneyard', held.join('\n').replace(/\*\/\s*$/, '').trim());
      continue;
    }

    // Forced elements. The sigil is the writer being explicit and it wins over every guess below. A lone dot is not
    // a forced heading, it is an ellipsis.
    if (line.startsWith('.') && !line.startsWith('..')) {
      push('scene', line.slice(1));
      speaking = false;
      continue;
    }
    if (line.startsWith('>')) {
      const centered = line.endsWith('<');
      push(centered ? 'action' : 'transition', line.replace(/^>\s*/, '').replace(/\s*<$/, ''), centered ? { centered: true } : {});
      speaking = false;
      continue;
    }
    if (line.startsWith('@')) {
      push('character', line.slice(1));
      speaking = true;
      continue;
    }
    if (line.startsWith('!')) {
      push('action', line.slice(1), { keepAction: true });
      speaking = false;
      continue;
    }

    if (SCENE.test(line)) {
      push('scene', line);
      speaking = false;
      continue;
    }

    // A parenthetical belongs to whoever is speaking. The same shape in an action paragraph is an aside.
    if (speaking && /^\(.*\)$/.test(line)) {
      push('parenthetical', line);
      continue;
    }

    if (speaking) {
      push('dialogue', line);
      continue;
    }

    if (TRANSITION.test(line) && line === line.toUpperCase()) {
      push('transition', line);
      continue;
    }

    // A CUE IS KNOWN BY WHAT FOLLOWS IT, not by being upper case. Screenplays are full of shouted action lines, and
    // the only thing that separates a name from those is that somebody speaks on the next line. A title card
    // (title-cards.ts) is never a name.
    if (isCue(line) && !TITLE_CARD.test(line) && i + 1 < lines.length && !blank(lines[i + 1])) {
      push('character', line);
      speaking = true;
      continue;
    }

    push('action', line);
  }

  return { meta, blocks, asides };
}
