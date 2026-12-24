// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// LINES BROKEN BY THE PAGE, JOINED BACK INTO PARAGRAPHS. A document made by copying text out of a PDF carries a hard
// return at the end of every printed line, so a paragraph arrives as five or six paragraphs of one line each, cut
// mid-sentence.
//
// A line the page broke runs to about the page's full width; the last line of a paragraph stops short of it. So in a
// document that is plainly wrapped this way, a full-width line is joined to the one after it. Only prose is joined:
// a scene heading, a character's name, a line of dialogue or a parenthetical is never joined to anything, and a
// document whose lines do not look wrapped (a screenplay, a Word file of real paragraphs) is left exactly as it is.
//
// Pure: blocks in, blocks out.

import type { ScriptBlock } from './blocks.ts';

const ENDS_SENTENCE = /[.!?:;"\u201D\u2019)\]]$/;

/** Whether the prose in these blocks is lines broken by a page's width rather than paragraphs. */
export function looksWrapped(blocks: readonly ScriptBlock[]): { wrapped: boolean; width: number } {
  const prose = blocks.filter((b) => b.kind === 'action' && b.text.trim());
  if (prose.length < 8) return { wrapped: false, width: 0 };
  const lengths = prose.map((b) => b.text.trim().length).sort((a, b) => a - b);
  // the page's width: the length most full lines reach
  const width = lengths[Math.floor(lengths.length * 0.8)];
  if (width < 40) return { wrapped: false, width };
  // a wrapped document has many full-width lines that stop mid-sentence
  const cut = prose.filter((b) => {
    const t = b.text.trim();
    return t.length >= width * 0.8 && !ENDS_SENTENCE.test(t);
  }).length;
  return { wrapped: cut / prose.length >= 0.3, width };
}

// A PAGE NUMBER THE COPY CARRIED ALONG ("discharged.2", "and sees3"). Copying out of a PDF puts each page's number
// straight after the last line of the page before it, with no space, or leaves it as a line of its own. One number
// proves nothing ("Catch-22", a footnote mark), so the numbers are only taken out when they count up through the
// document one by one from 1 or 2: that is what page numbers do and nothing else on a page does.
const GLUED_NUMBER = /^(.*[A-Za-z.!?,;:"\u201D\u2019)\]])(\d{1,3})$/;
const LONE_NUMBER = /^\d{1,3}$/;

/** The blocks without the page numbers a copy out of a PDF left in the prose; the same blocks when there are none. */
export function dropCopiedPageNumbers(blocks: readonly ScriptBlock[]): ScriptBlock[] {
  const found: { at: number; n: number; lone: boolean }[] = [];
  blocks.forEach((b, at) => {
    if (b.kind !== 'action') return;
    const t = b.text.trim();
    if (LONE_NUMBER.test(t)) found.push({ at, n: Number(t), lone: true });
    else {
      const m = GLUED_NUMBER.exec(t);
      if (m) found.push({ at, n: Number(m[2]), lone: false });
    }
  });
  // the longest run that counts up by one, from page 1 or page 2
  let run: typeof found = [];
  for (const first of [1, 2]) {
    const chain: typeof found = [];
    let next = first;
    for (const f of found) if (f.n === next) { chain.push(f); next++; }
    if (chain.length > run.length) run = chain;
  }
  if (run.length < 2) return [...blocks];
  const numbered = new Map(run.map((f) => [f.at, f]));
  const out: ScriptBlock[] = [];
  blocks.forEach((b, at) => {
    const f = numbered.get(at);
    if (!f) { out.push(b); return; }
    if (f.lone) return;
    const digits = String(f.n).length;
    const text = b.text.replace(/\s+$/, '').slice(0, -digits);
    const cut: ScriptBlock = { ...b, text };
    if (b.runs?.length) {
      // the number is the tail of the last run; a last run that was only the number goes
      const runs = b.runs.map((r) => ({ ...r }));
      const tail = runs[runs.length - 1];
      tail.text = tail.text.replace(/\s+$/, '').slice(0, -digits);
      cut.runs = tail.text ? runs : runs.slice(0, -1);
    }
    out.push(cut);
  });
  return out;
}

/** The blocks with page-broken lines joined back into paragraphs; the same blocks when the prose is not wrapped. */
export function rejoinWrappedLines(source: readonly ScriptBlock[]): ScriptBlock[] {
  const { wrapped, width } = looksWrapped(source);
  if (!wrapped) return [...source];
  // only a document copied out of a PDF carries its page numbers in its lines, and they go before the lines are joined
  const blocks = dropCopiedPageNumbers(source);
  const out: ScriptBlock[] = [];
  let open = false;
  for (const b of blocks) {
    const t = b.text.trim();
    const last = out[out.length - 1];
    // WHEN IN DOUBT, A NEW PARAGRAPH: a full line that ends a sentence, followed by one that opens with a capital,
    // may be a paragraph's last line or only a sentence's; splitting a paragraph at a sentence reads fine, and
    // running two paragraphs together does not
    const doubt = last ? ENDS_SENTENCE.test(last.text.trim()) && /^[A-Z"\u201C\u2018(]/.test(t) : false;
    if (open && !doubt && last && b.kind === 'action' && t) {
      // emphasis rides along: the runs are joined as the text is, so joining the runs still gives the text
      if (last.runs || b.runs) last.runs = [...(last.runs ?? [{ text: last.text }]), { text: ' ' }, ...(b.runs ?? [{ text: b.text }])];
      last.text = `${last.text} ${b.text}`;
    } else {
      out.push({ ...b });
    }
    // the line just placed runs on when it is prose and reaches the page's width: the last line of a paragraph
    // stops short of it
    open = b.kind === 'action' && t.length >= width * 0.85;
  }
  return out;
}
