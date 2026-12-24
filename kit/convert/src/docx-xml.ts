// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A WORD FILE, OPENED AND READ PARAGRAPH BY PARAGRAPH, WITH EVERYTHING WORD SAYS ABOUT EACH ONE.
//
// A .docx is a zip of XML parts. The pages are one part (word/document.xml, named by the package's own
// relationships); the styles and the settings are others. Each paragraph is read with its place in the part, Word's
// own id for it (`w14:paraId`), its style, and its geometry AS DRAWN: indents, alignment and spacing with the style's
// settings filled in under the paragraph's own. That geometry is what lets a Word screenplay laid out by hand, with no
// styles at all, be read by its margins (docx.ts).
//
// Pure apart from `openDocx`, which only unzips.

import JSZip from 'jszip';

/** The parts of a Word file the converter reads. */
export interface DocxPackage {
  /** the pages' part, by the package's own relationship: word/document.xml in every file seen */
  documentPath: string;
  document: string;
  styles: string | null;
  settings: string | null;
}

/** A WORD FILE SAYS WHAT IT IS in its first bytes (a zip), and in its parts (a document part). Anything else is refused
 *  with a sentence a person can read, before a line is looked at. */
export async function openDocx(bytes: Uint8Array): Promise<DocxPackage> {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('that file is not a Word document, whatever it is named (an older .doc file needs saving as .docx first)');
  }
  const zip = await JSZip.loadAsync(bytes);
  const rels = await zip.file('_rels/.rels')?.async('string');
  const target = rels ? /Type="[^"]*\/officeDocument"[^>]*Target="\/?([^"]+)"|Target="\/?([^"]+)"[^>]*Type="[^"]*\/officeDocument"/.exec(rels) : null;
  const documentPath = target?.[1] ?? target?.[2] ?? 'word/document.xml';
  const document = await zip.file(documentPath)?.async('string');
  if (!document) throw new Error('that Word file has no pages in it');
  const dir = documentPath.includes('/') ? documentPath.slice(0, documentPath.lastIndexOf('/') + 1) : '';
  const styles = (await zip.file(`${dir}styles.xml`)?.async('string')) ?? null;
  const settings = (await zip.file(`${dir}settings.xml`)?.async('string')) ?? null;
  return { documentPath, document, styles, settings };
}

// ---- small readers --------------------------------------------------------------------------------------------------

export const decodeXml = (s: string): string =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');

const attrs = (tag: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([A-Za-z_][\w.:-]*)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
};

/** The first element of this name inside some XML, as its whole tag (self-closing) or its open tag. */
const tagOf = (xml: string, name: string): string | null => new RegExp(`<${name}(?=[\\s/>])[^>]*>`).exec(xml)?.[0] ?? null;

/** Word's on/off properties: present means on, unless its value says off. Absent is undefined, so a style's setting
 *  shows through. */
function toggle(xml: string, name: string): boolean | undefined {
  const t = tagOf(xml, name);
  if (!t) return undefined;
  const v = attrs(t)['w:val'];
  return !(v === '0' || v === 'false' || v === 'off' || v === 'none');
}

const num = (v: string | undefined): number | undefined => {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

// ---- styles ---------------------------------------------------------------------------------------------------------

/** What a paragraph's settings come to once its style's are filled in under its own. Lengths in twentieths of a point
 *  (Word's unit: 1440 to the inch). */
export interface ParaProps {
  left: number;
  right: number;
  /** the first line's own offset: positive for a first-line indent, negative for a hanging one */
  first: number;
  jc: 'left' | 'right' | 'center' | 'both';
  before: number;
  after: number;
  pageBreakBefore: boolean;
  /** custom tab stops, from the text margin */
  tabs: number[];
}

/** What a run's settings come to, the same way. Only what the converter reads. */
export interface RunProps {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  caps?: boolean;
  hidden?: boolean;
  /** half-points, Word's unit for a font's size (24 is 12pt) */
  size?: number;
  font?: string;
}

interface Partial_ {
  ppr: Partial<Omit<ParaProps, 'tabs'>> & { tabs?: number[] };
  rpr: RunProps;
}

interface StyleDef extends Partial_ {
  id: string;
  name: string;
  type: string;
  basedOn: string | null;
}

export interface StyleTable {
  byId: Map<string, StyleDef>;
  /** the paragraph style a paragraph with none named has ("Normal") */
  defaultPara: string | null;
  defaults: Partial_;
  /** the default tab stop interval (settings.xml), 720 when unsaid */
  tabInterval: number;
}

function pprFrom(xml: string): Partial_['ppr'] {
  const out: Partial_['ppr'] = {};
  const ind = tagOf(xml, 'w:ind');
  if (ind) {
    const a = attrs(ind);
    const left = num(a['w:left'] ?? a['w:start']);
    const right = num(a['w:right'] ?? a['w:end']);
    if (left !== undefined) out.left = left;
    if (right !== undefined) out.right = right;
    const firstLine = num(a['w:firstLine']);
    const hanging = num(a['w:hanging']);
    if (hanging !== undefined && hanging !== 0) out.first = -hanging;
    else if (firstLine !== undefined) out.first = firstLine;
  }
  const jc = tagOf(xml, 'w:jc');
  if (jc) {
    const v = attrs(jc)['w:val'];
    out.jc = v === 'right' || v === 'end' ? 'right' : v === 'center' ? 'center' : v === 'both' || v === 'distribute' ? 'both' : 'left';
  }
  const sp = tagOf(xml, 'w:spacing');
  if (sp) {
    const a = attrs(sp);
    const before = num(a['w:before']);
    const after = num(a['w:after']);
    // "before lines" is in hundredths of a line, which at 12pt is 240 twips a line
    const beforeLines = num(a['w:beforeLines']);
    if (before !== undefined) out.before = before;
    else if (beforeLines !== undefined) out.before = (beforeLines / 100) * 240;
    if (after !== undefined) out.after = after;
  }
  const pb = toggle(xml, 'w:pageBreakBefore');
  if (pb !== undefined) out.pageBreakBefore = pb;
  const tabs = /<w:tabs>([\s\S]*?)<\/w:tabs>/.exec(xml);
  if (tabs) {
    out.tabs = [...tabs[1].matchAll(/<w:tab\b[^>]*>/g)]
      .map((m) => attrs(m[0]))
      .filter((a) => a['w:val'] !== 'clear')
      .map((a) => num(a['w:pos']) ?? 0)
      .sort((x, y) => x - y);
  }
  return out;
}

export function rprFrom(xml: string): RunProps {
  const out: RunProps = {};
  const b = toggle(xml, 'w:b');
  if (b !== undefined) out.bold = b;
  const i = toggle(xml, 'w:i');
  if (i !== undefined) out.italic = i;
  const u = tagOf(xml, 'w:u');
  if (u) {
    const v = attrs(u)['w:val'];
    out.underline = !(v === 'none' || v === '0' || v === 'false');
  }
  const caps = toggle(xml, 'w:caps');
  if (caps !== undefined) out.caps = caps;
  const hidden = toggle(xml, 'w:vanish');
  if (hidden !== undefined) out.hidden = hidden;
  const sz = tagOf(xml, 'w:sz');
  if (sz) {
    const v = num(attrs(sz)['w:val']);
    if (v !== undefined) out.size = v;
  }
  const f = tagOf(xml, 'w:rFonts');
  if (f) {
    const a = attrs(f);
    const font = a['w:ascii'] ?? a['w:hAnsi'];
    if (font) out.font = font;
  }
  return out;
}

const pprPart = (xml: string) => /<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(xml)?.[1] ?? '';
const rprPart = (xml: string) => /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(xml)?.[1] ?? '';

export function readStyles(styles: string | null, settings: string | null): StyleTable {
  const byId = new Map<string, StyleDef>();
  let defaultPara: string | null = null;
  const defaults: Partial_ = { ppr: {}, rpr: {} };
  if (styles) {
    const dd = /<w:docDefaults>([\s\S]*?)<\/w:docDefaults>/.exec(styles)?.[1] ?? '';
    defaults.ppr = pprFrom(/<w:pPrDefault>([\s\S]*?)<\/w:pPrDefault>/.exec(dd)?.[1] ?? '');
    defaults.rpr = rprFrom(/<w:rPrDefault>([\s\S]*?)<\/w:rPrDefault>/.exec(dd)?.[1] ?? '');
    for (const m of styles.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g)) {
      const a = attrs(m[1]);
      const id = a['w:styleId'];
      if (!id) continue;
      const body = m[2];
      const name = attrs(tagOf(body, 'w:name') ?? '')['w:val'] ?? id;
      const basedOn = attrs(tagOf(body, 'w:basedOn') ?? '')['w:val'] ?? null;
      byId.set(id, { id, name, type: a['w:type'] ?? 'paragraph', basedOn, ppr: pprFrom(pprPart(body)), rpr: rprFrom(rprPart(body)) });
      if ((a['w:type'] ?? 'paragraph') === 'paragraph' && (a['w:default'] === '1' || a['w:default'] === 'true')) defaultPara = id;
    }
  }
  const interval = settings ? num(attrs(tagOf(settings, 'w:defaultTabStop') ?? '')['w:val']) : undefined;
  return { byId, defaultPara, defaults, tabInterval: interval && interval > 0 ? interval : 720 };
}

/** A style's settings with everything it is based on filled in under it, root first. */
function chain(table: StyleTable, id: string | null): StyleDef[] {
  const out: StyleDef[] = [];
  const seen = new Set<string>();
  let at = id;
  while (at && !seen.has(at)) {
    seen.add(at);
    const s = table.byId.get(at);
    if (!s) break;
    out.unshift(s);
    at = s.basedOn;
  }
  return out;
}

// ---- the body -------------------------------------------------------------------------------------------------------

/** One stretch of a paragraph worn the same way. `text` may hold a tab ("\t") and a line break ("\n"). */
export interface DocxRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  caps: boolean;
  size: number | null;
  font: string | null;
}

/** A page's size and margins, for the paragraphs of its section (twips). */
export interface SectionGeometry {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface DocxParagraph {
  /** its place among the file's paragraphs, in reading order */
  index: number;
  /** Word's own id for the paragraph; null in a file that writes none */
  paraId: string | null;
  styleId: string | null;
  styleName: string | null;
  props: ParaProps;
  runs: DocxRun[];
  /** the words, runs joined */
  text: string;
  /** a page starts at this paragraph: Word's "page break before", or a page break typed ahead of its words */
  breakBefore: boolean;
  /** a page ends after it: a page break typed after its words, or a section that ends here on a new page */
  breakAfter: boolean;
  section: SectionGeometry;
}

export interface DocxBody {
  paragraphs: DocxParagraph[];
  styles: StyleTable;
}

/** Every paragraph not standing inside another (a text box's paragraphs belong to its picture, not to the pages). */
function paragraphSpans(xml: string, from: number, to: number): Array<{ start: number; end: number }> {
  const out: Array<{ start: number; end: number }> = [];
  const re = /<w:p(?=[\s>/])[^>]*?(\/?)>|<\/w:p>/g;
  re.lastIndex = from;
  let depth = 0;
  let at = -1;
  for (let m = re.exec(xml); m && m.index < to; m = re.exec(xml)) {
    if (m[0] === '</w:p>') {
      depth -= 1;
      if (depth === 0) out.push({ start: at, end: m.index + m[0].length });
    } else if (m[1]) {
      if (depth === 0) out.push({ start: m.index, end: m.index + m[0].length });
    } else {
      if (depth === 0) at = m.index;
      depth += 1;
    }
  }
  return out;
}

function sectionOf(sectPr: string | null): SectionGeometry {
  const pg = attrs(sectPr ? (tagOf(sectPr, 'w:pgSz') ?? '') : '');
  const mar = attrs(sectPr ? (tagOf(sectPr, 'w:pgMar') ?? '') : '');
  return {
    width: num(pg['w:w']) ?? 12240,
    height: num(pg['w:h']) ?? 15840,
    left: num(mar['w:left']) ?? 1440,
    right: num(mar['w:right']) ?? 1440,
    top: num(mar['w:top']) ?? 1440,
    bottom: num(mar['w:bottom']) ?? 1440,
  };
}

/** What Word leaves out of the words: deleted text under tracked changes, pictures and their text boxes. */
const IGNORED = /<w:del\b[^>]*>[\s\S]*?<\/w:del>|<w:moveFrom\b[^>]*>[\s\S]*?<\/w:moveFrom>|<mc:AlternateContent>[\s\S]*?<\/mc:AlternateContent>|<w:drawing>[\s\S]*?<\/w:drawing>|<w:pict>[\s\S]*?<\/w:pict>|<w:object\b[^>]*>[\s\S]*?<\/w:object>/g;

/** A paragraph's runs, in order, with what is between them: field codes give their result and never their code. */
function readRuns(raw: string, styles: StyleTable, base: RunProps): { runs: DocxRun[]; breakBefore: boolean; breakAfter: boolean } {
  const inner = raw.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/, '').replace(IGNORED, '');
  const runs: DocxRun[] = [];
  let breakBefore = false;
  let breakAfter = false;
  // a field (a page number, a date, a cross-reference) is its code and then its result; only the result is words
  const fields: Array<'code' | 'result'> = [];
  for (const m of inner.matchAll(/<w:r(?=[\s>/])[^>]*?(?:\/>|>([\s\S]*?)<\/w:r>)/g)) {
    const body = m[1] ?? '';
    const own = rprFrom(rprPart(body));
    const rStyle = attrs(tagOf(rprPart(body), 'w:rStyle') ?? '')['w:val'];
    const styled: RunProps = {};
    for (const s of chain(styles, rStyle ?? null)) Object.assign(styled, s.rpr);
    const p: RunProps = { ...base, ...styled, ...own };
    // emphasis is what the writer set on the words, not what a paragraph style draws every line of that kind in
    const bold = own.bold ?? styled.bold ?? false;
    const italic = own.italic ?? styled.italic ?? false;
    const underline = own.underline ?? styled.underline ?? false;
    let text = '';
    const flush = () => {
      if (!text) return;
      if (!p.hidden) runs.push({ text, bold, italic, underline, caps: Boolean(p.caps), size: p.size ?? null, font: p.font ?? null });
      text = '';
    };
    for (const t of body.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, '').matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(tab|cr|noBreakHyphen|softHyphen|lastRenderedPageBreak)\b[^>]*\/>|<w:br\b([^>]*)\/>|<w:sym\b([^>]*)\/>|<w:fldChar\b([^>]*)\/>|<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/g)) {
      const [, words, empty, br, sym, fld] = t;
      if (fld !== undefined) {
        const type = attrs(fld)['w:fldCharType'];
        if (type === 'begin') fields.push('code');
        else if (type === 'separate' && fields.length) fields[fields.length - 1] = 'result';
        else if (type === 'end') fields.pop();
        continue;
      }
      if (fields.length && fields[fields.length - 1] === 'code') continue;
      if (words !== undefined) text += decodeXml(words);
      else if (empty === 'tab') text += '\t';
      else if (empty === 'cr') text += '\n';
      else if (empty === 'noBreakHyphen') text += '-';
      else if (br !== undefined) {
        const type = attrs(br)['w:type'];
        if (type === 'page') {
          flush();
          if (!runs.length) breakBefore = true;
          else breakAfter = true;
        } else if (type !== 'column') text += '\n';
      } else if (sym !== undefined) {
        const c = attrs(sym)['w:char'];
        if (c) text += String.fromCodePoint(parseInt(c, 16) & 0xffff);
      }
    }
    flush();
  }
  return { runs, breakBefore, breakAfter };
}

/** THE PAGES, READ: every paragraph with its settings as drawn. */
export function readBody(pkg: Pick<DocxPackage, 'document' | 'styles' | 'settings'>): DocxBody {
  const xml = pkg.document;
  const open = /<w:body(?:\s[^>]*)?>/.exec(xml);
  const close = xml.lastIndexOf('</w:body>');
  if (!open || close < 0) throw new Error('that Word file has no pages in it');
  const start = open.index + open[0].length;
  const end = close;
  const styles = readStyles(pkg.styles, pkg.settings);

  // each section's page, by the settings that close it: a paragraph's own, or the body's last. The body's own closing
  // settings are its last element, so the last settings in the body are the final section's either way.
  const finalSect = [...xml.slice(start, end).matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)].pop()?.[0] ?? null;
  const spans = paragraphSpans(xml, start, end);
  const sects: Array<{ end: number; geometry: SectionGeometry }> = [];
  for (const s of spans) {
    const raw = xml.slice(s.start, s.end);
    const sp = /<w:pPr>[\s\S]*?(<w:sectPr\b[\s\S]*?<\/w:sectPr>)[\s\S]*?<\/w:pPr>/.exec(raw)?.[1];
    if (sp) sects.push({ end: s.end, geometry: sectionOf(sp) });
  }
  // a body with no closing settings of its own (Google Docs writes some that way) runs on its last section's page
  const finalGeometry = finalSect ? sectionOf(finalSect) : (sects[sects.length - 1]?.geometry ?? sectionOf(null));
  const sectionFor = (at: number) => sects.find((s) => s.end >= at)?.geometry ?? finalGeometry;

  const paragraphs: DocxParagraph[] = spans.map((s, index) => {
    const raw = xml.slice(s.start, s.end);
    const ppr = pprPart(raw);
    const styleId = attrs(tagOf(ppr, 'w:pStyle') ?? '')['w:val'] ?? styles.defaultPara;
    const styleChain = chain(styles, styleId);
    const p: Partial_['ppr'] = { ...styles.defaults.ppr };
    const r: RunProps = { ...styles.defaults.rpr };
    for (const st of styleChain) {
      Object.assign(p, st.ppr);
      Object.assign(r, st.rpr);
    }
    Object.assign(p, pprFrom(ppr.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, '').replace(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/, '')));
    const props: ParaProps = {
      left: p.left ?? 0,
      right: p.right ?? 0,
      first: p.first ?? 0,
      jc: p.jc ?? 'left',
      before: p.before ?? 0,
      after: p.after ?? 0,
      pageBreakBefore: p.pageBreakBefore ?? false,
      tabs: p.tabs ?? [],
    };
    const read = readRuns(raw, styles, r);
    const sectPr = /<w:sectPr\b[\s\S]*?<\/w:sectPr>/.exec(ppr)?.[0] ?? null;
    const continuous = sectPr ? /<w:type\s+w:val="continuous"/.test(sectPr) : false;
    return {
      index,
      paraId: attrs(/^<w:p\b[^>]*>/.exec(raw)?.[0] ?? '')['w14:paraId'] ?? null,
      styleId,
      styleName: styleChain.length ? styleChain[styleChain.length - 1].name : null,
      props,
      runs: read.runs,
      text: read.runs.map((x) => x.text).join(''),
      breakBefore: props.pageBreakBefore || read.breakBefore,
      breakAfter: read.breakAfter || Boolean(sectPr && !continuous),
      section: sectionFor(s.end),
    };
  });
  return { paragraphs, styles };
}

/** WHERE A PARAGRAPH'S FIRST LINE STARTS, in points from the page's text margin: its indent, its first line's own
 *  offset, and any tabs or spaces typed in front of its words (a screenplay laid out by hand in Word is often indented
 *  with tabs). */
export function leftEdge(p: DocxParagraph, tabInterval: number): number {
  let x = p.props.left + p.props.first;
  const lead = /^[\t ]*/.exec(p.text)?.[0] ?? '';
  const charTwips = ((p.runs[0]?.size ?? 24) / 2) * 0.6 * 20;
  for (const ch of lead) {
    if (ch === ' ') {
      x += charTwips;
      continue;
    }
    const stop = p.props.tabs.find((t) => t > x + 1);
    x = stop ?? (Math.floor(x / tabInterval) + 1) * tabInterval;
  }
  return x / 20;
}
