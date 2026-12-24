// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A Thai PDF printed by Chrome: the glyph-by-glyph reading and the repairs used when it cannot run. Made-up Thai only.

import { describe, it } from 'node:test';
import { getResolvedPDFJS } from 'unpdf';

import { expect } from './expect.ts';
import { dropInWordSpaces, hidesClusterWidths, reattachClusters } from '../src/pdf/extract.ts';
import type { Run } from '../src/pdf/extract.ts';
import { glyphRuns, thaiLetterCount } from '../src/pdf/glyph-runs.ts';
import { physLine } from '../src/pdf/model.ts';

const line = (text: string, x0: number, y: number, page = 0) => physLine({ text, x0, x1: x0 + 200, y, page });

describe('a PDF that hides the width of a consonant with a mark', () => {
  it('is told apart from one that hands each such consonant over alone', () => {
    const run = (text: string, x0: number, w: number): Run => ({ text, x0, x1: x0 + w, y: 100, height: 12, size: 12 });
    const chrome = Array.from({ length: 12 }, (_, i) => run('านข้าวมันไก่', 100, 40 + i));
    const mac = Array.from({ length: 12 }, (_, i) => [run('ข้', 100, 0), run('าว', 108, 14 + i), run('มั', 122, 0), run('น', 130, 7)]).flat();
    expect(hidesClusterWidths(chrome)).toBe(true);
    expect(hidesClusterWidths(mac)).toBe(false);
    expect(hidesClusterWidths([run('Hello there', 100, 60)])).toBe(false);
  });
});

describe('dropInWordSpaces', () => {
  it('drops a space inside a word and keeps one between phrases', () => {
    expect(dropInWordSpaces('ร้านข้ าวมันไก่')).toBe('ร้านข้าวมันไก่');
    expect(dropInWordSpaces('ลู กค้ารออยู่')).toBe('ลูกค้ารออยู่');
    expect(dropInWordSpaces('เบา ๆ ไอน้ำลอยขึ้น')).toBe('เบา ๆ ไอน้ำลอยขึ้น');
    expect(dropInWordSpaces('INT. ROOM / Day')).toBe('INT. ROOM / Day');
  });
});

describe('reattachClusters', () => {
  // margins at 100 (action) and 250 (cue); a consonant is about 7 points wide at 12 points
  const base = [line('ลมพัดผ่านประตู', 100, 100), line('ชายคนหนึ่งเดินเข้ามา', 100, 118), line('เสือ', 250, 150), line('อรุณ', 250, 200)];

  it('gives a line back the consonant pdf.js put at the end of the line before', () => {
    const lines = [...base, line('มีเสียงรถผ่านป้', 100, 300), line('าศรี', 257.2, 330)];
    const out = reattachClusters(lines);
    expect(out.at(-2)?.text).toBe('มีเสียงรถผ่าน');
    expect(out.at(-1)?.text).toBe('ป้าศรี');
  });

  it('moves it even when the line could begin as it stands, if the line starts off every margin', () => {
    const lines = [...base, line('ต้นยืนอยู่หน้าร้านพ่', 100, 300), line('อของเขามาด้วย', 107.2, 318)];
    const out = reattachClusters(lines);
    expect(out.at(-1)?.text).toBe('พ่อของเขามาด้วย');
  });

  it('leaves a line alone that starts on its margin: the consonant is the line before\'s own last word', () => {
    const lines = [...base, line('ทุกครั้งที่มี', 100, 300), line('เสียงมอเตอร์ไซค์', 100, 318)];
    const out = reattachClusters(lines);
    expect(out.at(-2)?.text).toBe('ทุกครั้งที่มี');
    expect(out.at(-1)?.text).toBe('เสียงมอเตอร์ไซค์');
  });
});

describe('glyphRuns: a page read from its drawing commands', () => {
  it('places a consonant with a mark by its own width, so nothing is glued to the run before', async () => {
    const { OPS } = (await getResolvedPDFJS()) as unknown as { OPS: Record<string, number> };
    const g = (unicode: string, width: number) => ({ unicode, width, isSpace: unicode === ' ' });
    const page = {
      getOperatorList: async () => ({
        fnArray: [OPS.beginText, OPS.setFont, OPS.setTextMatrix, OPS.showText, OPS.moveText, OPS.showText, OPS.moveText, OPS.showText],
        argsArray: [
          [],
          ['f1', 10],
          [[1, 0, 0, 1, 100, 700]],
          [[g('ร้', 500), g('า', 500), g('น', 600)]],
          [16, 0], // the next run starts after the three glyphs: 5 + 5 + 6 points
          [[g('ข้', 600), g('า', 500), g('ว', 500)]],
          [-16, -20], // the next line, back at the left
          [[g('น้', 600), g('ำ', 500)]],
        ],
      }),
    };
    const runs = await glyphRuns(page, [1, 0, 0, -1, 0, 792]);
    expect(runs.map((r) => r.text)).toEqual(['ร้าน', 'ข้าว', 'น้ำ']);
    expect(runs[0].x0).toBeCloseTo(100);
    expect(runs[0].x1).toBeCloseTo(116);
    expect(runs[1].x0).toBeCloseTo(116);
    expect(runs[2].x0).toBeCloseTo(100);
    expect(runs[2].y).toBeCloseTo(792 - 680);
    expect(runs[0].size).toBeCloseTo(10);
    expect(thaiLetterCount(runs)).toBe(8);
  });
});
