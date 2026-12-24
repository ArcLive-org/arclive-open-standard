// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A PAGE'S TEXT READ FROM ITS DRAWING COMMANDS, glyph by glyph.
//
// pdf.js's own text reading (getTextContent) decides whether a glyph is a mark from the text the glyph stands for. A
// Thai PDF printed by Chrome names each consonant that carries a mark as ONE glyph standing for both letters ("ร้"),
// with the consonant's real width. pdf.js sees the mark in the name, treats the whole glyph as a mark of no width, and
// stops tracking where it is: the consonant is glued onto whatever came before it, which at the start of a line is the
// end of the line above, and a space is put wherever pdf.js then thinks there is a gap ("ข้ าว" for ข้าว). A cue made
// only of such consonants ("น้ำ") vanishes into the line above.
//
// The drawing commands themselves are exact: where each run of glyphs starts, and each glyph's width. So for a PDF with
// this fault (hidesClusterWidths in ./extract.ts), each run of glyphs is placed from those commands instead. It handles
// the commands a PDF uses to place text (the text matrix, its moves, the page transforms, forms placed on the page) and
// not the rarer ones (vertical writing, Type 3 fonts drawn as pictures); the caller compares its letters with pdf.js's
// and keeps pdf.js's reading when they differ.

import { getResolvedPDFJS } from 'unpdf';
import type { Run } from './extract.ts';

type M = [number, number, number, number, number, number];

const IDENTITY: M = [1, 0, 0, 1, 0, 0];

/** p x m, in the PDF's row-vector convention */
function mul(p: M, m: M): M {
  return [
    p[0] * m[0] + p[1] * m[2],
    p[0] * m[1] + p[1] * m[3],
    p[2] * m[0] + p[3] * m[2],
    p[2] * m[1] + p[3] * m[3],
    p[4] * m[0] + p[5] * m[2] + m[4],
    p[4] * m[1] + p[5] * m[3] + m[5],
  ];
}

const at = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** A matrix as the operator list hands it over: six numbers, or one array-like of six. */
function matrixOf(args: unknown[]): M | null {
  const src = (typeof args[0] === 'number' ? args : args[0]) as ArrayLike<number> | undefined;
  if (!src || src.length === undefined) {
    const o = args[0] as Record<string, number> | undefined;
    if (o && typeof o === 'object' && typeof o[0] === 'number') return [o[0], o[1], o[2], o[3], o[4], o[5]];
    return null;
  }
  const m = Array.from(src).slice(0, 6).map(Number);
  return m.length === 6 && m.every(Number.isFinite) ? (m as M) : null;
}

interface Glyph {
  unicode?: string;
  width?: number;
  isSpace?: boolean;
}

interface PageLike {
  getOperatorList(): Promise<{ fnArray: number[]; argsArray: unknown[][] }>;
  commonObjs?: { get(name: string): unknown };
}

/** Every run of glyphs on one page, placed from the drawing commands, in the page's own coordinates (the same ones
 *  getTextContent's runs are given in: viewport applied, y down). */
export async function glyphRuns(page: PageLike, viewport: readonly number[]): Promise<Run[]> {
  const { OPS } = (await getResolvedPDFJS()) as unknown as { OPS: Record<string, number> };
  const ol = await page.getOperatorList();
  const view = [...viewport] as M;
  const runs: Run[] = [];

  let ctm: M = IDENTITY;
  const stack: M[] = [];
  let tm: M = IDENTITY; // text matrix
  let tlm: M = IDENTITY; // the start of the current line
  let font = '';
  let fontScale = 0.001;
  let size = 12;
  let charSpacing = 0;
  let wordSpacing = 0;
  let hScale = 1;
  let leading = 0;
  let rise = 0;

  const scaleOf = (name: string): number => {
    try {
      const f = page.commonObjs?.get(name) as { fontMatrix?: number[] } | undefined;
      const s = f?.fontMatrix?.[0];
      return typeof s === 'number' && s > 0 ? s : 0.001;
    } catch {
      return 0.001;
    }
  };

  const nextLine = (tx: number, ty: number) => {
    tlm = mul([1, 0, 0, 1, tx, ty], tlm);
    tm = tlm;
  };

  const show = (items: unknown[]) => {
    let text = '';
    let start: [number, number] | null = null;
    let endX = 0;
    let user: M = mul(tm, ctm);
    const flush = () => {
      if (text && start) {
        const [x1] = at(view, ...at(user, endX, rise));
        const [x0, y] = start;
        const trm = mul([size * hScale, 0, 0, size, 0, rise], user);
        runs.push({
          text,
          x0: Math.min(x0, x1),
          x1: Math.max(x0, x1),
          y,
          height: Math.hypot(trm[2], trm[3]),
          size: Math.hypot(trm[0], trm[1]) / hScale,
          font,
        });
      }
      text = '';
      start = null;
    };
    let x = 0; // advance along the run, in text space
    for (const item of items) {
      if (typeof item === 'number') {
        const move = (-item / 1000) * size * hScale;
        // a wide move inside one show command is a gap on the page: start a new run there
        if (Math.abs(move) > size * 0.2) {
          endX = x;
          flush();
        }
        x += move;
        continue;
      }
      const g = item as Glyph | null;
      if (!g) continue;
      if (!start) {
        user = mul(tm, ctm);
        const [dx, dy] = at(view, ...at(user, x, rise));
        start = [dx, dy];
      }
      text += g.unicode ?? '';
      x += ((g.width ?? 0) * fontScale * size + charSpacing + (g.isSpace ? wordSpacing : 0)) * hScale;
      endX = x;
    }
    flush();
    tm = mul([1, 0, 0, 1, x, 0], tm);
  };

  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i];
    const args = (ol.argsArray[i] ?? []) as unknown[];
    switch (fn) {
      case OPS.save:
        stack.push(ctm);
        break;
      case OPS.restore:
        ctm = stack.pop() ?? IDENTITY;
        break;
      case OPS.transform: {
        const m = matrixOf(args);
        if (m) ctm = mul(m, ctm);
        break;
      }
      case OPS.paintFormXObjectBegin: {
        stack.push(ctm);
        const m = matrixOf(args);
        if (m) ctm = mul(m, ctm);
        break;
      }
      case OPS.paintFormXObjectEnd:
        ctm = stack.pop() ?? IDENTITY;
        break;
      case OPS.beginText:
        tm = IDENTITY;
        tlm = IDENTITY;
        break;
      case OPS.setFont:
        font = String(args[0] ?? '');
        size = Number(args[1] ?? 12) || 12;
        fontScale = scaleOf(font);
        break;
      case OPS.setTextMatrix: {
        const m = matrixOf(args);
        if (m) {
          tm = m;
          tlm = m;
        }
        break;
      }
      case OPS.moveText:
        nextLine(Number(args[0]) || 0, Number(args[1]) || 0);
        break;
      case OPS.setLeadingMoveText:
        leading = -(Number(args[1]) || 0);
        nextLine(Number(args[0]) || 0, Number(args[1]) || 0);
        break;
      case OPS.setLeading:
        leading = Number(args[0]) || 0;
        break;
      case OPS.nextLine:
        nextLine(0, -leading);
        break;
      case OPS.setCharSpacing:
        charSpacing = Number(args[0]) || 0;
        break;
      case OPS.setWordSpacing:
        wordSpacing = Number(args[0]) || 0;
        break;
      case OPS.setHScale:
        hScale = (Number(args[0]) || 100) / 100;
        break;
      case OPS.setTextRise:
        rise = Number(args[0]) || 0;
        break;
      case OPS.showText:
      case OPS.showSpacedText:
        if (Array.isArray(args[0])) show(args[0]);
        break;
      case OPS.nextLineShowText:
        nextLine(0, -leading);
        if (Array.isArray(args[0])) show(args[0]);
        break;
      case OPS.nextLineSetSpacingShowText:
        wordSpacing = Number(args[0]) || 0;
        charSpacing = Number(args[1]) || 0;
        nextLine(0, -leading);
        if (Array.isArray(args[2])) show(args[2]);
        break;
      default:
        break;
    }
  }
  return runs.filter((r) => r.text.trim());
}

/** The Thai letters in a set of runs, marks left out: what two readings of one page must agree on. */
export function thaiLetterCount(runs: readonly Run[]): number {
  let n = 0;
  for (const r of runs) for (const ch of r.text) if (/[ก-ะาำเ-ๆ]/.test(ch)) n++;
  return n;
}
