// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A PDF WRITTEN OUT BY HAND, for the tests. A screenplay is somebody's, so the fixtures here are built in PDF syntax
// rather than committed: a page written out in twenty lines of PDF is the kit's own, and it can be laid out to the
// point being made. It is uncompressed and sets Courier, which is what a screenplay is set in, so the monospace pitch
// the run joiner reads is a real measurement and not a stub.

export interface Placed {
  /** left edge in points, from the left of the displayed page */
  x: number;
  /** baseline in points, from the TOP of the displayed page */
  y: number;
  text: string;
  /** set to write the line as a TJ array, so a kerning nudge can sit inside a word */
  tj?: Array<string | number>;
}

const escapePdf = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const W = 612;
const H = 792;

/** One page of PDF content, placed at DISPLAY coordinates. At rotate 90 the MediaBox is landscape and both the position
 *  and the text matrix are written in the frame the page will be turned out of. Measured against pdf.js. */
function contentStream(lines: Placed[], rotate: 0 | 90): string {
  return lines
    .map((l) => {
      const tm = rotate === 0 ? `1 0 0 1 ${l.x} ${H - l.y}` : `0 1 -1 0 ${l.y} ${l.x}`;
      const show = l.tj
        ? `[${l.tj.map((p) => (typeof p === 'number' ? String(p) : `(${escapePdf(p)})`)).join(' ')}] TJ`
        : `(${escapePdf(l.text)}) Tj`;
      return `BT /F1 12 Tf ${tm} Tm ${show} ET`;
    })
    .join('\n');
}

export function buildPdf(pages: Placed[][], rotate: 0 | 90 = 0): Uint8Array {
  const width = rotate === 0 ? W : H;
  const height = rotate === 0 ? H : W;
  const contentIds: number[] = [];
  const pageIds: number[] = [];
  let next = 3;
  for (let i = 0; i < pages.length; i++) {
    contentIds.push(next++);
    pageIds.push(next++);
  }
  const fontId = next;

  const parts = new Map<number, string>();
  parts.set(1, '<< /Type /Catalog /Pages 2 0 R >>');
  parts.set(2, `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  pages.forEach((lines, i) => {
    const stream = contentStream(lines, rotate);
    parts.set(contentIds[i], `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`);
    parts.set(
      pageIds[i],
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Rotate ${rotate} ` +
        `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentIds[i]} 0 R >>`,
    );
  });
  parts.set(fontId, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');

  let out = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let id = 1; id <= fontId; id++) {
    offsets[id] = Buffer.byteLength(out);
    out += `${id} 0 obj\n${parts.get(id)}\nendobj\n`;
  }
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${fontId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= fontId; id++) out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${fontId + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, 'latin1'));
}

export const ACTION = 108;
export const DIALOGUE = 180;
export const PAREN = 209;
export const CUE = 252;

/** Six pages of a screenplay set on the standard grid, with the page number a PDF actually carries. Enough scenes for
 *  the margin fit to anchor and enough pages for the furniture stripper to believe it is looking at a document. `extra`
 *  puts more lines on a page, after its first speech. */
export function screenplay(extra: (page: number, put: (x: number, text: string, gap?: number) => void) => void = () => {}): Placed[][] {
  return Array.from({ length: 6 }, (_, p) => {
    const lines: Placed[] = [{ x: 500, y: 45, text: `${p + 2}.` }];
    let y = 108;
    const put = (x: number, text: string, gap = 12) => {
      lines.push({ x, y, text });
      y += gap;
    };
    put(ACTION, `INT. KITCHEN ${p + 1} - DAY`, 24);
    put(ACTION, 'Mara stands at the sink and does not turn around when', 12);
    put(ACTION, 'the door opens behind her.', 24);
    put(CUE, 'MARA', 12);
    put(PAREN, '(not looking up)', 12);
    put(DIALOGUE, 'You came back.  I did not think you would.', 24);
    extra(p, put);
    put(ACTION, 'He puts the keys on the table.', 24);
    put(CUE, 'TOMAS', 12);
    put(DIALOGUE, 'I said I would.', 24);
    put(ACTION, 'ON THE TABLE', 24);
    put(ACTION, 'The keys sit where he left them.', 24);
    put(455, 'CUT TO:', 24);
    put(ACTION, `EXT. PORCH ${p + 1} - NIGHT`, 24);
    // A page ends mid-scene, on a line that is not the same as the last page's. Ending six pages on one identical line
    // would make it a running header, which is what the furniture stripper is for and not what this fixture is about.
    put(ACTION, `Rain. He waits under the light and does not knock. ${p + 1}`, 24);
    // A REAL PAGE IS FULL: the furniture stripper looks in the top and bottom ninth of each page, so on a page with
    // fourteen lines that band covers real screenplay. On a page with fifty-odd it covers the header and page number.
    while (y < 700) put(ACTION, `He does not move. ${p + 1}-${y}`, 24);
    return lines;
  });
}
