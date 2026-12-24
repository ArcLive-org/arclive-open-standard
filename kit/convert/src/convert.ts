// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A SCRIPT FILE IN, FOUNTAIN TEXT OUT. The one entry to the converter: a PDF, a Word file or a Final Draft file becomes
// Fountain text, and a Fountain file is handed back as it is. Whatever reads the Fountain next reads every file the
// same way, so a PDF and a Fountain file of the same script cannot disagree about what a scene heading is.
//
// THE FORMAT IS READ FROM THE BYTES FIRST and from the name only when the bytes do not say: a file called .pdf that is
// not a PDF is refused, not laid out on a page and clipped (pdf.ts says why that matters).
//
// TWO KINDS OF NO.
//   - A file in one of the four formats that cannot be read (a scanned PDF, a Word file with no pages) comes back with
//     `refused`: a plain sentence, and no Fountain.
//   - A file in a format this does not read (.doc, .rtf, .celtx, .highland) is not a Conversion at all, and `convert`
//     throws with a plain sentence that says so.
//
// A PDF THAT DOES NOT READ AS A SCREENPLAY STILL COMES IN. A treatment, an outline, or a script whose layout could not
// be read is brought in as its own paragraphs, in order, with lines the page broke joined back (rewrap.ts), and a note
// says so. The screenplay reading is never passed off as good: a poor one is not used at all. Only a PDF with no
// readable text is refused.
//
// Runs in a browser and in Node: nothing here touches a file system, and nothing is sent anywhere.

import { convertPdf, looksLikePdf } from './pdf.ts';
import { parseFdx } from '../../issuer/src/fdx.ts';
import { readDocx } from './docx.ts';
import { parseFountain } from './fountain-read.ts';
import { toFountain } from './fountain-write.ts';
import { rejoinWrappedLines } from './rewrap.ts';
import type { PdfLayout } from '../../issuer/src/layout.ts';

export type ConvertFormat = 'pdf' | 'fdx' | 'docx' | 'fountain';

export interface Conversion {
  format: ConvertFormat;
  /** the script as Fountain text, with no title page; empty when refused */
  fountain: string;
  /** the title, when the file's title page says one */
  title?: string;
  /** the rest of the title page as the reader found it: the credit ("Written by"), the author, and every other line */
  titlePage?: { credit?: string; author?: string; extras?: string[] };
  /** why the file could not be read, in a plain sentence; when set, `fountain` is empty */
  refused?: string;
  /** what the reading did and what it noticed, for a person to read */
  notes?: string[];
  /** A PDF'S PRODUCTION STATE, which Fountain has no place for: each paragraph's page label and revision mark, and each
   *  scene's length measured from the page. Only for a PDF read as a screenplay (kit/issuer/src/layout.ts reads it). */
  layout?: PdfLayout;
}

const NOT_SUPPORTED: Record<string, string> = {
  doc: 'an older Word file (.doc) is not read here; save it from Word as .docx and try again',
  rtf: 'a rich-text file (.rtf) is not read here; save it as .docx, Final Draft (.fdx), PDF or Fountain and try again',
  celtx: 'a Celtx file (.celtx) is not read here; export it from Celtx as PDF, Final Draft (.fdx) or Fountain and try again',
  highland: 'a Highland file (.highland) is not read here; export it from Highland as Fountain, Final Draft (.fdx) or PDF and try again',
};

const TEXT_EXTENSIONS = new Set(['fountain', 'spmd', 'txt', 'md', 'markdown']);

const extensionOf = (filename: string): string => /\.([^./\\]+)$/.exec(filename)?.[1]?.toLowerCase() ?? '';

/** What the first bytes say the file is. Null when they say nothing this reads. */
function sniff(bytes: Uint8Array): 'pdf' | 'zip' | 'xml' | 'ole' | 'rtf' | null {
  if (looksLikePdf(bytes)) return 'pdf';
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return 'zip';
  if (bytes.length >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return 'ole';
  let head = '';
  for (let i = 0; i < Math.min(bytes.length, 512); i++) head += String.fromCharCode(bytes[i]);
  head = head.replace(/^\uFEFF|^\xEF\xBB\xBF/, '').trimStart();
  if (head.startsWith('{\\rtf')) return 'rtf';
  if (/^<\?xml\b/.test(head) || /^<FinalDraft\b/.test(head)) return 'xml';
  return null;
}

const utf8 = (bytes: Uint8Array): string => new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');

/** NO NULL CHARACTERS LEAVE THE CONVERTER. A PDF's text can carry U+0000, which most stores refuse. */
const noNul = (s: string): string => (s.includes('\u0000') ? s.replace(/\u0000/g, '') : s);

function done(c: Conversion): Conversion {
  const out: Conversion = { format: c.format, fountain: noNul(c.fountain) };
  if (c.title && noNul(c.title).trim()) out.title = noNul(c.title).trim();
  if (c.titlePage) {
    const page: NonNullable<Conversion['titlePage']> = {};
    if (c.titlePage.credit?.trim()) page.credit = noNul(c.titlePage.credit).trim();
    if (c.titlePage.author?.trim()) page.author = noNul(c.titlePage.author).trim();
    const extras = (c.titlePage.extras ?? []).map((l) => noNul(l).trim()).filter(Boolean);
    if (extras.length) page.extras = extras;
    if (Object.keys(page).length) out.titlePage = page;
  }
  if (c.refused) out.refused = noNul(c.refused);
  if (c.notes?.length) out.notes = c.notes.map(noNul);
  if (c.layout && !c.refused) out.layout = c.layout;
  return out;
}

const why = (err: unknown): string => (err instanceof Error ? err.message : String(err));

async function fromPdf(bytes: Uint8Array): Promise<Conversion> {
  let pdf;
  try {
    pdf = await convertPdf(bytes);
  } catch (err) {
    return { format: 'pdf', fountain: '', refused: why(err) };
  }
  const report = pdf.report;
  const notes = [`read as a screenplay: ${report.verdict} (score ${report.score.toFixed(2)})`, ...report.warnings, ...report.notes];
  const title = pdf.titlePage.title ?? undefined;
  const titlePage = { author: pdf.titlePage.author ?? undefined, extras: pdf.titlePage.extras };
  if (report.verdict !== 'poor') return { format: 'pdf', fountain: pdf.body, title, titlePage, notes, layout: pdf.layout };

  // not read as a screenplay: the document's own paragraphs, with the lines the page broke joined back
  const read = parseFountain(pdf.paragraphs.filter((t) => t.trim()).join('\n\n'));
  const blocks = rejoinWrappedLines(read.blocks);
  if (!blocks.length) return { format: 'pdf', fountain: '', refused: 'the PDF had no readable lines' };
  // A SHORT PDF is not judged at all: under 12 paragraphs there is too little to tell a cue from a line of action, so
  // the note says that plainly and asks the writer to check, rather than calling the layout poor
  notes.unshift(
    report.short
      ? 'the file is too short to judge its layout, so each paragraph comes in as it is. Check the result'
      : `not read as a screenplay (${report.warnings[0] ?? 'its layout'}), so it is brought in as its own paragraphs`,
  );
  return { format: 'pdf', fountain: toFountain(blocks), title, titlePage, notes };
}

/** What a Final Draft file holds that Fountain has no place for, named when the file has it. */
function leftBehind(xml: string): string[] {
  const kept: string[] = [];
  if (/\bRevisionID="(?!0")[^"]+"/.test(xml)) kept.push('revision marks');
  if (/<SceneProperties\b[^>]*\bLength="/.test(xml)) kept.push('scene lengths');
  if (/<SceneProperties\b[^>]*\bPage="/.test(xml)) kept.push('page labels');
  const locked = /<LockedPages\b[^>]*>([\s\S]*?)<\/LockedPages>/.exec(xml);
  if (locked && /<\w/.test(locked[1])) kept.push('locked pages');
  return kept.length ? [`Fountain has no place for this file's ${kept.join(', ')}, so they are not in the text`] : [];
}

/** A Final Draft file is read by the kit's own reader (kit/issuer/src/fdx.ts), so the issuer and the converter cannot
 *  read one file two ways; its paragraphs are then written out as Fountain like any other. */
function fromFdx(bytes: Uint8Array): Conversion {
  const xml = utf8(bytes);
  try {
    const fdx = parseFdx(xml);
    if (!fdx.blocks.length) return { format: 'fdx', fountain: '', refused: 'the Final Draft file had no readable lines' };
    const { title, ...page } = fdx.titlePage;
    return { format: 'fdx', fountain: toFountain(fdx.blocks), title, titlePage: page, notes: leftBehind(xml) };
  } catch (err) {
    return { format: 'fdx', fountain: '', refused: why(err) };
  }
}

async function fromDocx(bytes: Uint8Array): Promise<Conversion> {
  let docx;
  try {
    docx = await readDocx(bytes);
  } catch (err) {
    return { format: 'docx', fountain: '', refused: why(err) };
  }
  if (!docx.blocks.length) return { format: 'docx', fountain: '', refused: 'the Word file had no readable lines' };
  const notes = [`read as a ${docx.shape} Word file`, ...docx.notes];
  if (docx.continueds) notes.push(`took the automatic (CONT'D) off ${docx.continueds} cue${docx.continueds === 1 ? '' : 's'}`);
  if (docx.pageNumbers) notes.push(`took ${docx.pageNumbers} page number${docx.pageNumbers === 1 ? '' : 's'} out of the words`);
  const page = docx.titlePage;
  const titlePage = { credit: page.credit ?? undefined, author: page.author ?? undefined, extras: page.extras };
  return { format: 'docx', fountain: toFountain(docx.blocks), title: page.title ?? undefined, titlePage, notes };
}

/** ONE SCRIPT FILE, as Fountain text. `filename` is used only when the bytes do not say what the file is. */
export async function convert(bytes: Uint8Array, filename: string): Promise<Conversion> {
  const ext = extensionOf(filename);
  const kind = sniff(bytes);

  if (kind === 'ole') throw new Error(NOT_SUPPORTED.doc);
  if (kind === 'rtf') throw new Error(NOT_SUPPORTED.rtf);
  if (ext in NOT_SUPPORTED) throw new Error(NOT_SUPPORTED[ext]);

  if (kind === 'pdf') return done(await fromPdf(bytes));
  if (kind === 'zip') return done(await fromDocx(bytes));
  if (kind === 'xml') return done(fromFdx(bytes));

  // the bytes say nothing; the name decides, and a name that promises a format the bytes do not have is refused
  if (ext === 'pdf') return done({ format: 'pdf', fountain: '', refused: 'that file is not a PDF, whatever it is named' });
  if (ext === 'docx') return done({ format: 'docx', fountain: '', refused: 'that file is not a Word document, whatever it is named' });
  if (ext === 'fdx') return done({ format: 'fdx', fountain: '', refused: 'that file is not a Final Draft document, whatever it is named' });
  if (TEXT_EXTENSIONS.has(ext) || ext === '') {
    const text = utf8(bytes);
    if (!text.trim()) return done({ format: 'fountain', fountain: '', refused: 'the file had no readable lines' });
    const title = parseFountain(text).meta.title ?? undefined;
    return done({ format: 'fountain', fountain: text, title });
  }
  throw new Error(`a .${ext} file is not read here; the converter reads PDF, Word (.docx), Final Draft (.fdx) and Fountain`);
}
