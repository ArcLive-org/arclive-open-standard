// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// CENTERED TEXT AND SHOTS. Centered action in a Word or Final Draft file comes out in Fountain's centered form,
// > THE END <, which both Fountain readers take back as centered action. A Shot paragraph stays action, as the page
// rules read it, with the capitals its kind sets it in kept.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';

import { convert } from '../src/convert.ts';
import { parseFountain } from '../src/fountain-read.ts';
import { parseFountain as kitFountain } from '../../issuer/src/fountain.ts';

const bytes = (s: string) => new TextEncoder().encode(s);
const SETTINGS = `<ElementSettings Type="Shot"><FontSpec Font="Courier Final Draft" Size="12" Style="AllCaps"/><ParagraphSpec Alignment="Left" LeftIndent="1.50" Type="Shot"/></ElementSettings>
<ElementSettings Type="New Act"><FontSpec Font="Courier Final Draft" Size="12" Style="Underline+AllCaps"/><ParagraphSpec Alignment="Center" LeftIndent="1.00" Type="New Act"/></ElementSettings>
<ElementSettings Type="Action"><FontSpec Font="Courier Final Draft" Size="12" Style=""/><ParagraphSpec Alignment="Left" LeftIndent="1.50" Type="Action"/></ElementSettings>`;
const fdx = `<?xml version="1.0" encoding="UTF-8"?><FinalDraft DocumentType="Script" Version="5"><Content>
  <Paragraph Type="New Act"><Text>Act one</Text></Paragraph>
  <Paragraph Number="1" Type="Scene Heading"><Text>INT. KITCHEN - NIGHT</Text></Paragraph>
  <Paragraph Type="Action"><Text>Mara turns on the radio.</Text></Paragraph>
  <Paragraph Type="Shot"><Text>Close on the radio dial</Text></Paragraph>
  <Paragraph Type="Action"><Text>The needle drifts to the left.</Text></Paragraph>
  <Paragraph Alignment="Center" Type="Action"><Text>THE END</Text></Paragraph>
  <Paragraph Alignment="Left" Type="New Act"><Text>Not centered here</Text></Paragraph>
</Content><ElementSettings>${SETTINGS}</ElementSettings></FinalDraft>`.replace('<ElementSettings>', '').replace('</ElementSettings></FinalDraft>', '</FinalDraft>');

test('Final Draft: centered action is written > THE END <, by the paragraph or by its kind', async () => {
  const out = await convert(bytes(fdx), 'script.fdx');
  assert.equal(out.refused, undefined);
  const lines = out.fountain.split('\n');
  assert.ok(lines.includes('> THE END <'), out.fountain);
  // a New Act paragraph is centered by its kind, and keeps the capitals its kind sets it in
  assert.ok(lines.includes('> ACT ONE <'), out.fountain);
  // a paragraph that says Left is not centered, whatever its kind says
  assert.ok(lines.includes('!NOT CENTERED HERE'), out.fountain);
  // both Fountain readers take the centered lines back as action, with the words alone
  for (const read of [parseFountain(out.fountain).blocks, kitFountain(out.fountain).blocks]) {
    assert.deepEqual(read.filter((b) => b.text === 'THE END').map((b) => b.kind), ['action']);
  }
  assert.equal(parseFountain(out.fountain).blocks.find((b) => b.text === 'THE END')?.centered, true);
});

test('Final Draft: a Shot stays action, with the capitals its kind sets it in kept', async () => {
  const out = await convert(bytes(fdx), 'script.fdx');
  // forced with a ! so that a line in capitals is not read back as a cue, as the writer does for any action in capitals
  assert.ok(out.fountain.split('\n').includes('!CLOSE ON THE RADIO DIAL'), out.fountain);
  const shot = kitFountain(out.fountain).blocks.find((b) => /radio dial/i.test(b.text));
  assert.deepEqual(shot, { kind: 'action', text: 'CLOSE ON THE RADIO DIAL' });
  // the scene is not split at the Shot: one heading, and the action after the Shot is in the same scene
  assert.equal(kitFountain(out.fountain).blocks.filter((b) => b.kind === 'scene').length, 1);
});

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
async function docx(body: string): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="2160"/></w:sectPr></w:body></w:document>`);
  zip.file('word/styles.xml', `<?xml version="1.0"?><w:styles ${W}>${['Scene Heading', 'Action', 'Character', 'Dialogue'].map((n) => `<w:style w:type="paragraph" w:styleId="${n.replace(' ', '')}"><w:name w:val="${n}"/></w:style>`).join('')}</w:styles>`);
  return new Uint8Array(await zip.generateAsync({ type: 'nodebuffer' }));
}
const P = (style: string, text: string, jc = '') => `<w:p><w:pPr><w:pStyle w:val="${style}"/>${jc ? `<w:jc w:val="${jc}"/>` : ''}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

test('Word: a centered action paragraph is written > THE END <', async () => {
  const file = await docx([P('SceneHeading', 'INT. KITCHEN - NIGHT'), P('Action', 'Mara turns on the radio.'), P('Character', 'MARA'), P('Dialogue', 'Listen.'), P('Action', 'THE END', 'center'), P('Action', 'Left as it is.')].join(''));
  const out = await convert(file, 'script.docx');
  assert.equal(out.refused, undefined);
  const lines = out.fountain.split('\n');
  assert.ok(lines.includes('> THE END <'), out.fountain);
  assert.ok(lines.includes('Left as it is.'), out.fountain);
});
