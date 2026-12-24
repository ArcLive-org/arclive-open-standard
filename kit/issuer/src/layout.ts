// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A PDF'S PRODUCTION STATE, FROM ITS PAGES (0.2.0 draft, 5.12). Fountain has no place for page labels, revision marks
// or a scene's length on the page, so the converter (kit/convert) returns them beside the Fountain, as a layout: each
// paragraph with the label of the page it stands on, the revision line of the page where a margin mark stands beside
// it, and, on a scene heading, the scene's length measured from the page. This file puts that layout back onto the
// paragraphs the Fountain reader gives, so the state of a PDF's pages comes from the PDF itself, as a Final Draft file's
// comes from the Final Draft file.
//
// Only what the pages print. A PDF never says its pages are locked, so no lock is recorded from one; nor does it list
// its revision sets, so the sets are the revision lines its pages print, in the order of their dates.

import type { PagesState, ScriptBlock } from './blocks.ts';
import { wordsOf } from './hash.ts';

/** One paragraph as the converter read it off the page. */
export interface LayoutParagraph {
  kind: string;
  text: string;
  /** the label of the page the paragraph starts on, as printed: 12, 12A */
  page?: string;
  /** the revision line of the page where a margin mark stands beside a line of this paragraph */
  revision?: string;
  /** on a scene heading: the label of the page the scene ends on, and its length in eighths measured from the page */
  to?: string;
  eighths?: number;
}

/** What the converter returns beside the Fountain for a PDF. */
export interface PdfLayout {
  /** every page in order, with its label and its revision line when it prints them */
  pages: Array<{ label?: string; revision?: string }>;
  paragraphs: LayoutParagraph[];
  /** the height of the page's text area in points, which eight eighths fill */
  bodyHeight: number;
}

const DATE = /\(?\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\s*\)?/;

/** "Blue Rev. (10/02/26)": the set's name as printed, and its date. */
function readRevisionLine(line: string): { label: string; date?: string; when?: number } {
  const m = DATE.exec(line);
  const label = line.replace(DATE, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || line.slice(0, 40);
  if (!m) return { label };
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return { label, date: `${m[1]}/${m[2]}/${m[3]}`, when: Date.UTC(year, Number(m[1]) - 1, Number(m[2])) };
}

/** The revision sets the pages print, as the Atlas records them: an identifier for each (a PDF gives none, so they are
 *  numbered 1, 2, ... in order), its name and its date. The order is by date when every set has one, and otherwise the
 *  order the pages first print them. The set in force is the last. */
export function revisionSets(layout: PdfLayout): { sets: Array<{ id: string; label: string; date?: string; line: string }>; current?: string } {
  const lines: string[] = [];
  for (const p of layout.pages) if (p.revision && !lines.includes(p.revision)) lines.push(p.revision);
  const read = lines.map((line, i) => ({ line, i, ...readRevisionLine(line) }));
  if (read.every((r) => r.when !== undefined)) read.sort((a, b) => (a.when as number) - (b.when as number) || a.i - b.i);
  const sets = read.map((r, n) => ({ id: String(n + 1), label: r.label, ...(r.date ? { date: r.date } : {}), line: r.line }));
  return { sets, ...(sets.length ? { current: sets[sets.length - 1].id } : {}) };
}

/** Puts a PDF's layout onto the paragraphs the Fountain reader gave for it. The two lists are lined up by their words:
 *  a paragraph of the layout lines up with a paragraph whose words start with its words, and several layout paragraphs
 *  can make one (one speech the page broke in two). A paragraph with no partner is left as it was. */
export function applyLayout(blocks: readonly ScriptBlock[], layout: PdfLayout): { blocks: ScriptBlock[]; pagesState: PagesState } {
  const { sets, current } = revisionSets(layout);
  const idOf = new Map(sets.map((s) => [s.line, s.id] as const));
  const lp = layout.paragraphs.map((p) => ({ p, w: wordsOf(p.text) }));
  const out: ScriptBlock[] = [];
  let j = 0;
  let marked = false;
  for (const b0 of blocks) {
    const b: ScriptBlock = { ...b0 };
    out.push(b);
    const w = wordsOf(b.text === 'OMITTED' && b.omitted ? 'OMITTED' : b.text);
    if (!w) continue;
    // the next layout paragraph whose words this paragraph's words start with, or that start with this paragraph's
    // (a cue the page printed with (CONT'D), which the Fountain reader takes off), looked for a few paragraphs ahead
    let k = -1;
    for (let i = j; i < Math.min(lp.length, j + 12); i++) {
      if (lp[i].w && (w === lp[i].w || w.startsWith(lp[i].w + ' ') || lp[i].w.startsWith(w + ' '))) {
        k = i;
        break;
      }
    }
    if (k < 0) continue;
    let acc = lp[k].w;
    let m = k + 1;
    while (m < lp.length && acc.length < w.length && lp[m].w && w.startsWith(`${acc} ${lp[m].w}`)) acc = `${acc} ${lp[m++].w}`;
    const parts = lp.slice(k, m).map((x) => x.p);
    j = m;
    const revision = parts.map((p) => (p.revision ? idOf.get(p.revision) : undefined)).find(Boolean);
    if (revision) {
      b.revision = revision;
      marked = true;
    }
    if (b.kind === 'scene') {
      const head = parts[0];
      if (head.page) b.page = head.page;
      if (head.to) b.pageTo = head.to;
      if (head.eighths && !b.omitted) b.length = { eighths: head.eighths, by: 'layout' };
    }
  }
  // as for a Final Draft file, a set is the script's only when a paragraph carries its mark
  const pagesState: PagesState = marked ? { revisions: sets.map(({ id, label, date }) => ({ id, label, ...(date ? { date } : {}) })), ...(current ? { current } : {}) } : {};
  return { blocks: out, pagesState };
}
