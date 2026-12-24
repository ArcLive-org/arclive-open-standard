// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// PDF, Word and Final Draft files as job choices. A PDF or a Word file is sent as base64 in `data` and read through the
// converter add-on (kit/convert); these tests are skipped when it is not installed. Every file here is invented.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';

import { newSecret } from './notice.ts';
import { createService, type Result } from './service.ts';

const here = new URL('.', import.meta.url).pathname;
const installed = existsSync(here + '../convert/node_modules/unpdf') && existsSync(here + '../convert/node_modules/jszip');
const skip = installed ? false : 'the converter add-on is not installed (npm install in kit/convert)';
const reading = readFileSync(here + '../issuer/test/fixtures/night-shift.reading.txt', 'utf8');
const fountain = readFileSync(here + '../issuer/test/fixtures/night-shift.fountain', 'utf8');
const b64 = (b: Uint8Array | string) => Buffer.from(b).toString('base64');

function start() {
  const results: Result[] = [];
  const { server, jobs } = createService({
    authorize: async (k) => (k === 'test_abc' ? { account: 'acct-1', test: true, noticeSecret: newSecret() } : null),
    readWith: async () => ({ text: reading }),
    issuer: { id: 'https://atlas.example', name: 'Atlas service', envoy: 'envoy:atlas.example/reading' },
    testIssuer: { id: 'https://atlas.example/test', name: 'Atlas service (test)', envoy: 'envoy:atlas.example/test' },
    waitImpl: async () => undefined,
    fetchImpl: (async (_u: string, init: { body: string }) => (results.push(jobs.get((JSON.parse(init.body) as { data: { job: string } }).data.job)!.result as Result), new Response('ok'))) as unknown as typeof fetch,
  });
  return new Promise<{ base: string; results: Result[]; close: () => void }>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve({ base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, results, close: () => server.close() })),
  );
}
const submit = (base: string, script: Record<string, unknown>) =>
  fetch(`${base}/v1/jobs`, { method: 'POST', headers: { authorization: 'Bearer test_abc', 'content-type': 'application/json' }, body: JSON.stringify({ script: { kind: 'short', ...script }, notify: { url: 'https://caller.example/hook' } }) });
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ok(), 'timed out');
};

/** a styled Word file of the Night Shift fixture's first scene, built here */
async function styledDocx(): Promise<Uint8Array> {
  const { default: JSZip } = (await import(here + '../convert/node_modules/jszip/lib/index.js')) as { default: new () => { file(n: string, t: string): void; generateAsync(o: { type: 'uint8array' }): Promise<Uint8Array> } };
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const P = (style: string, text: string) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  const styles = ['Scene Heading', 'Action', 'Character', 'Dialogue'].map((n) => `<w:style w:type="paragraph" w:styleId="${n.replace(' ', '')}"><w:name w:val="${n}"/></w:style>`).join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${[
      P('SceneHeading', 'INT. AMBULANCE BAY - NIGHT'),
      P('Action', 'Rain hammers the bay doors. MARA OKAFOR, late thirties, in a gray parka, waits by the gurney.'),
      P('Character', 'MARA'),
      P('Dialogue', 'They said ten minutes. That was an hour ago.'),
      P('SceneHeading', 'EXT. HOSPITAL ROOF - NIGHT'),
      P('Action', 'Mara climbs onto the roof, the parka soaked through.'),
    ].join('')}</w:body></w:document>`,
  );
  zip.file('word/styles.xml', `<?xml version="1.0"?><w:styles ${W}>${styles}</w:styles>`);
  return zip.generateAsync({ type: 'uint8array' });
}

test('a PDF job: read through the converter, issued, and what the converter noticed comes back', { skip }, async () => {
  const s = await start();
  try {
    const r = await submit(s.base, { format: 'pdf', data: b64(readFileSync(here + '../convert/test/fixtures/night-shift.pdf')) });
    assert.equal(r.status, 202);
    const got = (await r.json()) as { converted?: { from: string; notes: string[] } };
    assert.equal(got.converted?.from, 'pdf');
    await until(() => s.results.length === 1);
    const n = s.results[0];
    assert.equal(n.status, 'done', n.error);
    assert.equal(n.converted?.from, 'pdf');
    assert.ok((n.atlas?.world.scenes.length ?? 0) >= 2);
    // a scene's length is measured from the PDF's page layout, not estimated from its lines
    for (const sc of n.atlas?.world.scenes ?? []) assert.equal((sc as { length?: { by: string } }).length?.by, 'layout');
  } finally {
    s.close();
  }
});

test('a Word job: a styled .docx is read by its styles', { skip }, async () => {
  const s = await start();
  try {
    const r = await submit(s.base, { format: 'docx', data: b64(await styledDocx()) });
    assert.equal(r.status, 202);
    await until(() => s.results.length === 1);
    const n = s.results[0];
    assert.equal(n.status, 'done', n.error);
    assert.equal(n.converted?.from, 'docx');
    assert.equal(n.atlas?.world.scenes.length, 2);
  } finally {
    s.close();
  }
});

test('a Final Draft job may send the file in base64 as well as its text', async () => {
  const fdx = `<?xml version="1.0" encoding="UTF-8"?><FinalDraft DocumentType="Script" Version="5"><Content>
<Paragraph Type="Scene Heading" Number="1"><Text>INT. AMBULANCE BAY - NIGHT</Text></Paragraph>
<Paragraph Type="Action"><Text>Rain hammers the bay doors. Mara waits by the gurney.</Text></Paragraph>
<Paragraph Type="Scene Heading" Number="2"><Text>EXT. HOSPITAL ROOF - NIGHT</Text></Paragraph>
<Paragraph Type="Action"><Text>Mara climbs onto the roof.</Text></Paragraph>
</Content></FinalDraft>`;
  const s = await start();
  try {
    const r = await submit(s.base, { format: 'fdx', data: b64(fdx) });
    assert.equal(r.status, 202);
    await until(() => s.results.length === 1);
    assert.equal(s.results[0].status, 'done', s.results[0].error);
    assert.deepEqual(s.results[0].atlas?.world.scenes.map((x) => x.scene_number), ['1', '2']);
  } finally {
    s.close();
  }
});

test('refusals: a scan, a file sent as the wrong format, missing data, an unknown format', { skip }, async () => {
  const s = await start();
  try {
    // a PDF with no text layer: a page with nothing on it
    const empty = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';
    const scan = await submit(s.base, { format: 'pdf', data: b64(empty) });
    assert.equal(scan.status, 422);
    const why = ((await scan.json()) as { error: string }).error;
    assert.match(why, /no text|picture|scan/i);

    const wrong = await submit(s.base, { format: 'docx', data: b64(readFileSync(here + '../convert/test/fixtures/night-shift.pdf')) });
    assert.equal(wrong.status, 422);
    assert.match(((await wrong.json()) as { error: string }).error, /sent as a Word file is a PDF/);

    assert.equal((await submit(s.base, { format: 'pdf' })).status, 400);
    const other = await submit(s.base, { format: 'doc', data: b64('x') });
    assert.equal(other.status, 400);
    assert.match(((await other.json()) as { error: string }).error, /fountain, fdx, pdf, docx or paragraphs/);
    assert.equal(s.results.length, 0);
  } finally {
    s.close();
  }
});

test('Fountain jobs are unchanged and say nothing about a conversion', async () => {
  const s = await start();
  try {
    const r = await submit(s.base, { format: 'fountain', text: fountain });
    assert.equal(r.status, 202);
    assert.equal(((await r.json()) as { converted?: unknown }).converted, undefined);
    await until(() => s.results.length === 1);
    assert.equal(s.results[0].converted, undefined);
  } finally {
    s.close();
  }
});
