// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A THAI SCREENPLAY, READ AND KEPT IN THAI. Every line of Thai here is made up for the test. The runs are laid out the
// way pdf.js hands over a PDF exported from Pages, as measured on a real script: a consonant that carries a mark comes
// as a run of zero width, and pdf.js adds a " " run of its own wherever it sees a gap.

import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { convertLines } from '../src/pdf.ts';
import { parseFountain } from '../src/fountain-read.ts';
import { linesOfRuns, textLayerQuality } from '../src/pdf/extract.ts';
import type { Run } from '../src/pdf/extract.ts';
import { renderFountain } from '../src/pdf/emit.ts';
import { stripFurniture, stripSceneNumbers } from '../src/pdf/furniture.ts';
import { element, physLine } from '../src/pdf/model.ts';
import type { PhysLine } from '../src/pdf/model.ts';

const MARK = /[ัิ-ฺ็-๎]/;
const SIZE = 12;
/** A made-up face: every letter its own width, in points at 12. */
const widthOf = (ch: string): number => (ch === ' ' ? 4 : ch === 'า' || ch === 'ำ' ? 6 : ch === 'เ' || ch === 'ไ' ? 4.5 : /[A-Za-z0-9]/.test(ch) ? 7.5 : 7.2);

/** Lay a line out as pdf.js reports it: letters with no mark gather into runs that report their width; a consonant
 *  with its marks (and a following ำ) is a run of zero width; a space is a gap, with pdf.js's own " " run beside it. */
function layout(text: string, x0: number, y: number): Run[] {
  const runs: Run[] = [];
  let x = x0;
  let open: { text: string; from: number } | null = null;
  const close = () => {
    if (open) runs.push({ text: open.text, x0: open.from, x1: x, y, height: SIZE, size: SIZE, font: 'f1' });
    open = null;
  };
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === ' ') {
      close();
      runs.push({ text: ' ', x0: x, x1: x + 0.6, y, height: SIZE, size: SIZE, font: 'f1' });
      x += widthOf(' ');
      continue;
    }
    if (MARK.test(chars[i + 1] ?? '')) {
      close();
      let cluster = ch;
      let advance = widthOf(ch);
      while (MARK.test(chars[i + 1] ?? '')) cluster += chars[++i];
      if (chars[i + 1] === 'ำ') {
        cluster += chars[++i];
        advance += widthOf('ำ');
      }
      runs.push({ text: cluster, x0: x, x1: x, y, height: SIZE, size: SIZE, font: 'f1' });
      // pdf.js sees the consonant's own width as a gap and reports a space there
      runs.push({ text: ' ', x0: x, x1: x + 0.6, y, height: SIZE, size: SIZE, font: 'f1' });
      x += advance;
      continue;
    }
    if (!open) open = { text: '', from: x };
    open.text += ch;
    x += widthOf(ch);
  }
  close();
  return runs;
}

describe('a Thai line is rebuilt with the spaces the writer typed, and no others', () => {
  // made-up lines: "the clear water flows cool", "here, there", "about 28 years", a camera note, a word ending in ำ
  const lines = ['น้ำใสไหลเย็น', 'ที่นี่ ที่นั่น', 'อายุราว 28 ปี', 'POV มะลิเดินเข้าบ้าน', 'เรือคว่ำอยู่ ข้างท่าน้ำ', 'ตาดำ มองฟ้า'];
  const runs = lines.flatMap((t, i) => layout(t, 108, 100 + i * 18));
  const read = linesOfRuns(runs).map((l) => l.text.trim());

  it('reads every line back exactly', () => {
    expect(read).toEqual(lines);
  });

  it('puts no space after a mark that the writer did not type', () => {
    // the old rule read each marked consonant's width as a space: "น้ ำใสไหลเย็ น"
    expect(read[0]).toBe('น้ำใสไหลเย็น');
    expect(read[0]).not.toMatch(/ /);
  });

  it('keeps the space after a word that ends in a mark', () => {
    expect(read[1]).toBe('ที่นี่ ที่นั่น');
    expect(read[4]).toBe('เรือคว่ำอยู่ ข้างท่าน้ำ');
  });

  it('keeps the space between Thai and a number or an English word', () => {
    expect(read[2]).toBe('อายุราว 28 ปี');
    expect(read[3]).toBe('POV มะลิเดินเข้าบ้าน');
  });
});

describe('the word test knows a Thai word', () => {
  it('counts Thai tokens as words, and names the alphabet', () => {
    const q = textLayerQuality([['มะลิเดินเข้าบ้าน', 'แล้วนั่งลง', 'Scene', '1', 'EXT.', 'ตลาดเช้า']]);
    expect(q.wordiness).toBeGreaterThan(0.45);
    expect(q.alphabet?.alphabet).toBe('thai');
  });

  it('still fails a junk OCR layer', () => {
    const q = textLayerQuality([['~~|', 'x#@', 'l1l1', '°°', 'rn¬', '|||', 'qzx']]);
    expect(q.wordiness).toBeLessThan(0.45);
  });

  it('names an alphabet the converter does not read yet, so the refusal can say so', () => {
    const q = textLayerQuality([['Анна', 'входит', 'в', 'комнату', 'и', 'молчит']]);
    expect(q.alphabet?.alphabet).toBe('cyrillic');
  });
});

// ---- the whole reading, on made-up pages ---------------------------------------------------------------------------------

const ACTION = 108;
const DIALOGUE = 180;
const PAREN = 234;
const CUE = 270;
const RIGHT = 520;

const at = (x: number, y: number, text: string, page: number, x1?: number): PhysLine =>
  physLine({ text, x0: x, x1: x1 ?? Math.min(RIGHT, x + [...text.replace(/[ัิ-ฺ็-๎]/g, '')].length * 7), y, page });

// a different line at the top and at the foot of each page: the same line on every page would be a running header
const TOPS = ['มะลิเดินกลับบ้านคนเดียว', 'ฝนเริ่มตก', 'รถเมล์จอดที่ป้าย', 'แมวนอนอยู่หน้าร้าน', 'ไฟถนนเปิดทีละดวง'];
const FEET = ['ป้าศรีโบกมือลา', 'มะลิกางร่ม', 'คนขับมองกระจกหลัง', 'แมวลืมตาข้างเดียว', 'ตลาดเงียบลง'];

/** A cover and five pages of a made-up script: "Jasmine", written by a made-up name. */
function script(): PhysLine[] {
  const lines: PhysLine[] = [
    at(ACTION, 46, 'มะลิ | Draft 1        1', 0),
    at(272, 320, 'มะลิ', 0),
    at(286, 342, '(JASMINE)', 0),
    at(236, 384, 'เขียนโดย สมใจ ใจดี', 0),
  ];
  for (let page = 1; page <= 5; page++) {
    let y = 46;
    const add = (x: number, text: string, gap = 36, x1?: number) => {
      lines.push(at(x, y, text, page, x1));
      y += gap;
    };
    add(ACTION, `มะลิ | Draft 1        ${page + 1}`);
    // a line of the script that happens to stand at the very top of the page, as hundreds of lines of a real script did
    add(ACTION, TOPS[page - 1]);
    add(ACTION, `Scene ${page} EXT. ตลาดเช้า / Day`);
    // a paragraph the page wrapped: the first line runs to the right edge
    add(ACTION, 'แม่ค้าตะโกนขายของเสียงดังไปทั่วตลาด ผู้คนเดินเบียดกันไปมาจนแทบไม่มีที่', 18, RIGHT);
    add(ACTION, 'ยืน');
    // two beats the writer set a line each, with no blank line between them
    add(ACTION, 'มะลิหยุดเดิน', 18);
    add(ACTION, 'เธอมองไปที่ร้านดอกไม้');
    add(CUE, 'มะลิ', 18);
    add(PAREN, '(ยิ้ม)', 18);
    add(DIALOGUE, 'วันนี้ดอกไม้สวยจังเลยค่ะ');
    add(CUE, 'ป้าศรี', 18);
    add(DIALOGUE, 'เอาไปสักกำสิลูก');
    add(475, 'CUT TO:');
    add(ACTION, `Scene ${page}.B`);
    add(CUE, 'มะลิ(ในใจ)', 18);
    add(DIALOGUE, 'ไว้พรุ่งนี้ค่อยมาใหม่');
    lines.push(at(ACTION, 760, FEET[page - 1], page));
  }
  return lines;
}

describe('a Thai screenplay becomes pages', () => {
  const out = convertLines({ lines: script(), pageWidth: 595, pageCount: 6 });
  const blocks = parseFountain(out.body).blocks;
  const of = (kind: string) => blocks.filter((b) => b.kind === kind).map((b) => b.text);

  it('reads the title and the author off a Thai cover, past the running header', () => {
    expect(out.titlePage.title).toBe('มะลิ');
    expect(out.titlePage.author).toBe('สมใจ ใจดี');
  });

  it('reads as a screenplay, well', () => {
    expect(out.report.verdict).toBe('good');
  });

  it('knows a name by where it stands, since Thai has no capitals', () => {
    expect(new Set(of('character'))).toEqual(new Set(['มะลิ', 'ป้าศรี', 'มะลิ(ในใจ)']));
    expect(of('character')).toHaveLength(15);
    expect(of('dialogue')).toContain('วันนี้ดอกไม้สวยจังเลยค่ะ');
    expect(of('parenthetical')).toContain('(ยิ้ม)');
  });

  it("keeps the writer's scene label, with INT. or EXT. after it or alone", () => {
    expect(of('scene')).toContain('Scene 1 EXT. ตลาดเช้า / Day');
    expect(of('scene')).toContain('Scene 1.B');
    expect(of('scene')).toHaveLength(10);
  });

  it('joins a wrapped Thai line with no space, and keeps a line the writer ended as its own', () => {
    expect(of('action')).toContain('แม่ค้าตะโกนขายของเสียงดังไปทั่วตลาด ผู้คนเดินเบียดกันไปมาจนแทบไม่มีที่ยืน');
    expect(of('action')).toContain('มะลิหยุดเดิน');
    expect(of('action')).toContain('เธอมองไปที่ร้านดอกไม้');
  });

  it('keeps a Thai line at the top or the foot of a page: it is not a page number', () => {
    for (const line of [...TOPS, ...FEET]) expect(of('action')).toContain(line);
  });

  it('takes the running header off every page', () => {
    expect(blocks.some((b) => b.text.includes('Draft 1'))).toBe(false);
  });
});

describe('the stages, on Thai', () => {
  it('does not take a Thai line in the page margin for a page number', () => {
    const lines: PhysLine[] = [];
    for (let page = 0; page < 6; page++) {
      lines.push(at(ACTION, 40, TOPS[page % 5] + (page === 5 ? 'อีกครั้ง' : ''), page));
      for (let i = 0; i < 20; i++) lines.push(at(ACTION, 100 + i * 30, `มะลิรออยู่ที่เดิม ${page}-${i}`, page));
      lines.push(at(300, 780, `${page + 1}`, page));
    }
    const kept = stripFurniture(lines).lines.map((l) => l.text);
    for (const line of TOPS) expect(kept).toContain(line);
    expect(kept.some((t) => /^\d$/.test(t))).toBe(false);
  });

  it('marks the Thai scene label, and leaves English action that opens "Scene 5" alone', () => {
    const thai = stripSceneNumbers([at(ACTION, 100, 'ฉากที่ 12 ห้องนอน / กลางคืน', 0)], { labelsAlone: true });
    expect(thai[0].sceneLabel).toBe(true);
    expect(thai[0].text).toBe('ฉากที่ 12 ห้องนอน / กลางคืน');
    const english = stripSceneNumbers([at(ACTION, 100, 'Scene 5 of the play begins.', 0)]);
    expect(english[0].sceneLabel).toBeUndefined();
    const labeled = stripSceneNumbers([at(ACTION, 100, 'Scene 5 INT. KITCHEN - DAY', 0)]);
    expect(labeled[0].sceneLabel).toBe(true);
  });

  it('writes a Thai name with @, which is how Fountain says "this is a name"', () => {
    const text = renderFountain([element('character', 'มะลิ', 0), element('dialogue', 'สวัสดีค่ะ', 0)]);
    expect(text).toBe('@มะลิ\nสวัสดีค่ะ\n');
    expect(parseFountain(text).blocks.map((b) => b.kind)).toEqual(['character', 'dialogue']);
  });

  it('writes an English name exactly as it did', () => {
    expect(renderFountain([element('character', 'MARA (V.O.)', 0), element('dialogue', 'Hello.', 0)])).toBe('MARA (V.O.)\nHello.\n');
  });
});
