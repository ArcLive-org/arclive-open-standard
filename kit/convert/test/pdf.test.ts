// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE PDF READER END TO END, ON REAL PDF BYTES. The stage-by-stage tests are stages.test.ts; what this file adds is
// the extractor, which is the one part that cannot be checked with made-up coordinates because its whole job is to
// produce them. The PDFs are written out by hand (pdf-builder.ts).

import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { convertPdf, looksLikePdf } from '../src/pdf.ts';
import { parseFountain } from '../src/fountain-read.ts';
import { buildPdf, screenplay } from './pdf-builder.ts';
import type { Placed } from './pdf-builder.ts';

describe('a PDF becomes pages', () => {
  it('reads the screenplay off the geometry and hands back Fountain', async () => {
    const result = await convertPdf(buildPdf(screenplay()));

    expect(result.pageCount).toBe(6);
    expect(result.report.verdict).toBe('good');
    expect(result.report.warnings).toEqual([]);

    const blocks = parseFountain(result.body).blocks;
    const kinds = blocks.map((b) => b.kind);

    // Two slugs and a full speech per page, six pages over.
    expect(kinds.filter((k) => k === 'scene')).toHaveLength(12);
    expect(kinds.filter((k) => k === 'character')).toHaveLength(12);
    expect(kinds.filter((k) => k === 'parenthetical')).toHaveLength(6);
    expect(kinds.filter((k) => k === 'transition')).toHaveLength(6);

    expect(blocks[0]).toEqual({ kind: 'scene', text: 'INT. KITCHEN 1 - DAY' });
    expect(blocks[1]).toEqual({
      kind: 'action',
      text: 'Mara stands at the sink and does not turn around when the door opens behind her.',
    });
    expect(blocks[2]).toEqual({ kind: 'character', text: 'MARA' });
    expect(blocks[3]).toEqual({ kind: 'parenthetical', text: '(not looking up)' });

    // THE PAGE NUMBER IS NOT A LINE OF THE SCREENPLAY, and it repeats on every page.
    expect(result.body).not.toMatch(/^\d+\.$/m);
  });

  it('keeps the spacing the writer typed, which the runs on the page do not carry', async () => {
    // A monospaced page says how many spaces are between two runs by how far apart they sit, and
    // two spaces after a full stop are what the writer typed.
    const result = await convertPdf(buildPdf(screenplay()));
    expect(result.body).toContain('You came back.  I did not think you would.');
  });

  it('does not let an upper-case action line become a cue', async () => {
    // "ON THE TABLE" sits at the action margin with a paragraph under it. Read as a cue it would
    // swallow that paragraph as somebody's dialogue.
    const blocks = parseFountain((await convertPdf(buildPdf(screenplay()))).body).blocks;
    const at = blocks.findIndex((b) => b.text === 'ON THE TABLE');
    expect(blocks[at].kind).toBe('action');
    expect(blocks[at + 1]).toEqual({ kind: 'action', text: 'The keys sit where he left them.' });
  });

  it('does not read the same words twice when a PDF prints them over themselves', async () => {
    // MEASURED ON A REAL FINAL DRAFT EXPORT. Its page foot writes "(MORE)" and the continuation
    // cue over themselves, so extraction returns each run twice at identical coordinates. Joined
    // naively the cue becomes "MARA (CONT'D)MARA (CONT'D)", which is a person who does not
    // exist arriving in the list of characters, and the "(MORE)" no longer reads as a page break, so the speech
    // it splits is never rejoined.
    const pages = screenplay();
    for (const page of pages) {
      const cue = page.find((l) => l.text === 'TOMAS');
      if (cue) page.push({ ...cue });
    }
    const blocks = parseFountain((await convertPdf(buildPdf(pages))).body).blocks;
    expect(blocks.filter((b) => b.text.includes('TOMASTOMAS'))).toEqual([]);
    expect(blocks.filter((b) => b.kind === 'character' && b.text === 'TOMAS')).toHaveLength(6);
  });

  it('reads a turned page exactly as it reads an upright one', async () => {
    // A non-zero /Rotate returns coordinates in unrotated space, which yields a vertical smear of
    // x values and collapses every margin heuristic at once.
    const upright = await convertPdf(buildPdf(screenplay(), 0));
    const turned = await convertPdf(buildPdf(screenplay(), 90));
    expect(turned.body).toBe(upright.body);
    expect(turned.report.verdict).toBe('good');
  });

  it('reads a title page and takes it out of the screenplay', async () => {
    const cover: Placed[] = [
      { x: 264, y: 273, text: 'THE LONG WAY ROUND' },
      { x: 108, y: 609, text: 'By Ada Vance' },
      { x: 108, y: 621, text: 'ada@example.com' },
    ];
    const result = await convertPdf(buildPdf([cover, ...screenplay()]));
    expect(result.titlePage).toEqual({
      title: 'THE LONG WAY ROUND',
      author: 'Ada Vance',
      extras: ['ada@example.com'],
    });
    expect(result.body).not.toContain('THE LONG WAY ROUND');
    expect(result.body).not.toContain('ada@example.com');
    expect(parseFountain(result.body).blocks[0].kind).toBe('scene');
  });

  it('leaves a first page that is already the screenplay where it is', async () => {
    const pages = screenplay();
    const result = await convertPdf(buildPdf(pages));
    expect(result.titlePage.title).toBeNull();
    expect(parseFountain(result.body).blocks[0].text).toBe('INT. KITCHEN 1 - DAY');
  });
});

describe('what the reader refuses', () => {
  it('knows a PDF by its bytes and not by its name', () => {
    expect(looksLikePdf(new Uint8Array(Buffer.from('%PDF-1.4\n...')))).toBe(true);
    expect(looksLikePdf(new Uint8Array(Buffer.from('<html><body>INT. KITCHEN')))).toBe(false);
  });

  it('refuses a file that is not a PDF, whatever it is called', async () => {
    // An HTML file handed to a PDF reader because of its name comes back with every line clipped
    // at the right edge while the verdict stays good, so the bytes decide.
    const html = new Uint8Array(Buffer.from('<html><body><pre>INT. KITCHEN - DAY</pre></body></html>'));
    await expect(convertPdf(html)).rejects.toThrow(/not a PDF/);
  });

  it('reads a Node Buffer, which is what an upload actually is', async () => {
    // Every other case here builds a Uint8Array by hand; a server hands over a Buffer, and pdf.js
    // refuses one by name.
    const buffer = Buffer.from(buildPdf(screenplay()));
    const result = await convertPdf(buffer);
    expect(result.report.verdict).toBe('good');
    expect(parseFountain(result.body).blocks[0].text).toBe('INT. KITCHEN 1 - DAY');
  });

  it('refuses a PDF with no text layer rather than importing three elements', async () => {
    // A scan. Reading one needs OCR, which does not run here, so the answer is a sentence.
    const blank = buildPdf([[], [], [], [], [], []]);
    await expect(convertPdf(blank)).rejects.toThrow(/no text/);
  });
});

describe('spaces the PDF never had', () => {
  /** The six-page screenplay with a kerning nudge written inside chosen lines of its first page. */
  const nudged = (tj: Record<string, Array<string | number>>) => {
    const pages = screenplay();
    for (const [text, parts] of Object.entries(tj)) {
      const line = pages[0].find((l) => l.text === text);
      if (!line) throw new Error(`the fixture has no line "${text}"`);
      line.tj = parts;
    }
    return buildPdf(pages);
  };

  it('takes out a space a kerning nudge put inside a word, and keeps the ones the writer typed', async () => {
    // -130 is the smallest nudge pdf.js turns into a space, and the size Final Draft's export uses.
    const result = await convertPdf(
      nudged({ 'I said I would.': ['I said I wou', -130, 'ld.'], TOMAS: ['TOM', -130, 'AS'] }),
    );
    expect(result.body).not.toContain('wou ld');
    const blocks = parseFountain(result.body).blocks;
    expect(blocks.filter((b) => b.text.includes('TOM AS'))).toEqual([]);
    expect(blocks.filter((b) => b.kind === 'character' && b.text === 'TOMAS')).toHaveLength(6);
    expect(result.body).toContain('You came back.  I did not think you would.');
    expect(result.report.notes.join(' ')).toMatch(/rejoined 2 words/);
    expect(result.report.warnings).toEqual([]);
  });

  it('leaves a split nothing can place as the page has it, and says so', async () => {
    const result = await convertPdf(
      nudged({ 'He puts the keys on the table.': ['He puts the keys on the tabzq', -130, 'wv.'] }),
    );
    expect(result.body).toContain('tabzq wv.');
    expect(result.report.warnings.join(' ')).toMatch(/1 word look split/);
    expect(result.report.verdict).toBe('good');
  });
});
