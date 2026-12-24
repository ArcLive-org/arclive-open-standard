// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE ONE ENTRY: a file's bytes and its name in, Fountain text out, or a plain sentence saying why not.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';

import { expect } from './expect.ts';
import { convert } from '../src/convert.ts';
import { parseFountain } from '../src/fountain-read.ts';
import { buildPdf, screenplay } from './pdf-builder.ts';

const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'utf8'));

const FDX = `<?xml version="1.0" encoding="UTF-8"?>
<FinalDraft DocumentType="Script" Version="5"><Content>
<Paragraph Number="1" Type="Scene Heading"><Text>INT. KITCHEN - NIGHT</Text></Paragraph>
<Paragraph Type="Action"><Text>Mara pours two cups.</Text></Paragraph>
<Paragraph Type="Character"><Text>MARA</Text></Paragraph>
<Paragraph Type="Dialogue"><Text>Sit.</Text></Paragraph>
</Content><TitlePage><Content><Paragraph><Text>Salt and Iron</Text></Paragraph></Content></TitlePage></FinalDraft>`;

async function wordFile(paragraphs: string[]): Promise<Uint8Array> {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const zip = new JSZip();
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  const body = paragraphs.map((t) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`).join('');
  zip.file('word/document.xml', `<?xml version="1.0"?><w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`);
  return zip.generateAsync({ type: 'uint8array' });
}

describe('what the file is, by its bytes', () => {
  it('reads a PDF named anything', async () => {
    const out = await convert(buildPdf(screenplay()), 'script.bin');
    expect(out.format).toBe('pdf');
    expect(out.refused).toBeUndefined();
    expect(parseFountain(out.fountain).blocks[0].text).toBe('INT. KITCHEN 1 - DAY');
    expect(out.notes?.[0]).toMatch(/^read as a screenplay: good/);
  });

  it('reads a Final Draft file, with its scene numbers', async () => {
    const out = await convert(bytes(FDX), 'script.fdx');
    expect(out.format).toBe('fdx');
    expect(out.title).toBe('Salt and Iron');
    expect(out.fountain).toBe('INT. KITCHEN - NIGHT #1#\n\nMara pours two cups.\n\nMARA\nSit.\n');
    expect(out.notes).toBeUndefined();
  });

  it('reads a Word file', async () => {
    const out = await convert(await wordFile(['INT. KITCHEN - NIGHT', 'Mara pours two cups.', 'MARA', 'Sit.']), 'script.docx');
    expect(out.format).toBe('docx');
    expect(parseFountain(out.fountain).blocks.map((b) => b.kind)).toEqual(['scene', 'action', 'action', 'action']);
    expect(out.notes?.[0]).toBe('read as a plain Word file');
  });

  it('hands a Fountain file back as it is', async () => {
    const text = 'Title: Salt and Iron\n\nINT. KITCHEN - NIGHT\n\nMara pours two cups.\n';
    const out = await convert(bytes(text), 'salt.fountain');
    expect(out).toEqual({ format: 'fountain', fountain: text, title: 'Salt and Iron' });
  });
});

describe('the two kinds of no', () => {
  it('refuses a file named .pdf that is not one, in a plain sentence', async () => {
    const out = await convert(bytes('<html><body>INT. KITCHEN</body></html>'), 'script.pdf');
    expect(out).toEqual({ format: 'pdf', fountain: '', refused: 'that file is not a PDF, whatever it is named' });
  });

  it('refuses a PDF with no text in it', async () => {
    const out = await convert(buildPdf([[], [], []]), 'scan.pdf');
    expect(out.format).toBe('pdf');
    expect(out.fountain).toBe('');
    expect(out.refused).toMatch(/no text/);
  });

  it('refuses a Word file with no pages', async () => {
    const zip = new JSZip();
    zip.file('hello.txt', 'hi');
    const out = await convert(await zip.generateAsync({ type: 'uint8array' }), 'script.docx');
    expect(out.refused).toBe('that Word file has no pages in it');
  });

  it('throws for a format it does not read, and says what to do', async () => {
    await assert.rejects(convert(bytes('{\\rtf1 hello}'), 'script.rtf'), /rich-text file \(\.rtf\) is not read here/);
    await assert.rejects(convert(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]), 'script.doc'), /older Word file \(\.doc\)/);
    await assert.rejects(convert(await wordFile(['x']), 'script.celtx'), /Celtx file/);
    await assert.rejects(convert(bytes('{}'), 'script.highland'), /Highland file/);
  });
});

describe('no null character leaves the converter', () => {
  it('a script whose text carries NULs comes out without them, every line kept', async () => {
    const text = 'INT. KITCHEN - NIGHT\n\nMara\u0000 pours the coffee.\n\nMARA\nIt has to be ready\u0000 by nine.\n';
    const out = await convert(bytes(text), 'kitchen.fountain');
    expect(out.fountain).not.toContain('\u0000');
    expect(parseFountain(out.fountain).blocks.map((b) => b.text)).toContain('Mara pours the coffee.');
  });
});
