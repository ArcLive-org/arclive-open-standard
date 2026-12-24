// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A Final Draft file (.fdx), read into paragraphs. Final Draft names each paragraph's kind, so it maps straight onto
// the kit's kinds; then the page reader's rules (source.ts) run, as for every reader. This reads the one XML shape
// Final Draft writes, with no XML library, so the kit still installs nothing.
//
// What it takes from the file, besides the words: each scene's number, its length in eighths and the page it starts
// on (from the heading's SceneProperties), the revision set that marked each paragraph (RevisionID on its text), and
// the state of the pages, as the file states it: the revision sets, the set in force, and locked pages. It never infers a lock.
//
// THE PARAGRAPHS ARE READ AS A TREE, not as a flat list, because Final Draft puts paragraphs inside paragraphs:
//   - Dual dialogue is one outer paragraph (often of Type "General") holding <DualDialogue>, which holds both
//     speeches as Character and Dialogue paragraphs. The outer paragraph has no words of its own; the inner ones are
//     read in order, and the second cue is marked `dual`.
//   - A script note (<ScriptNote>) and a scene's arc beats (<SceneArcBeats>) hold paragraphs of their own. Those are
//     not the script's words: a note is kept on the paragraph it is attached to, and arc beats are left out.
// Only a paragraph's own <Text> runs are its words.
//
// What a writer sees and the fingerprints never use is kept on the paragraph too, for the converter (kit/convert) to
// write as Fountain: italic, bold and underline (`runs`), script notes (`notes`), and the second cue of dual dialogue
// (`dual`). An Atlas never reads them.

import type { PagesState, ScriptBlock, ScriptBlockKind, ScriptRun } from './blocks.ts';
import { eighthsOf, tidyBlocks } from './source.ts';

/** What a Final Draft title page says, read line by line. A title page is free layout, so this is a best reading: the
 *  first line with a letter or a digit is the title, a line like "Written by" is the credit and the line after it the
 *  author, and every other line is kept in order. */
export interface FdxTitlePage {
  title?: string;
  credit?: string;
  author?: string;
  extras: string[];
}

export interface FdxFile {
  meta: Record<string, string>;
  blocks: ScriptBlock[];
  pagesState: PagesState;
  titlePage: FdxTitlePage;
  /** paragraph kinds the file uses that the kit reads as action */
  readAsAction: Record<string, number>;
}

const KIND: Record<string, ScriptBlockKind> = {
  'Scene Heading': 'scene',
  Action: 'action',
  Character: 'character',
  Parenthetical: 'parenthetical',
  Dialogue: 'dialogue',
  Transition: 'transition',
};

/** The kinds whose words can carry emphasis. A heading or a cue never does. */
const EMPHASIS_KINDS = new Set<ScriptBlockKind>(['action', 'dialogue', 'parenthetical']);

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTITY[e.toLowerCase()] ?? m),
  );
const attrs = (s: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of s.matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*"([^"]*)"/g)) out[m[1]] = decode(m[2]);
  return out;
};

/** One element of the file: its name, its attributes, and what it holds, in order (text already decoded). */
interface Node {
  name: string;
  attrs: Record<string, string>;
  kids: Array<Node | string>;
}

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][\s\S]*?>|<(\/?)([A-Za-z_][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)/g;

/** A stretch of XML as a tree. Forgiving: a closing tag with no opening one is ignored, and one left open is closed at
 *  the end. */
function tree(xml: string): Node {
  const root: Node = { name: '', attrs: {}, kids: [] };
  const stack: Node[] = [root];
  for (const m of xml.matchAll(TOKEN)) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.kids.push(m[1]);
    else if (m[5] !== undefined) top.kids.push(decode(m[5]));
    else if (m[3] === undefined) continue; // a comment or a declaration
    else if (m[2] === '/') {
      const at = stack.map((n) => n.name).lastIndexOf(m[3]);
      if (at > 0) stack.length = at;
    } else {
      const node: Node = { name: m[3], attrs: attrs(m[4]), kids: [] };
      top.kids.push(node);
      if (!/\/\s*$/.test(m[4])) stack.push(node);
    }
  }
  return root;
}

const children = (n: Node, name: string): Node[] => n.kids.filter((k): k is Node => typeof k !== 'string' && k.name === name);
const textOf = (n: Node): string => n.kids.filter((k): k is string => typeof k === 'string').join('');
const runsOf = (p: Node) => children(p, 'Text').map((t) => ({ text: textOf(t).replace(/\r\n?/g, '\n'), attrs: t.attrs }));
const lineOf = (p: Node): string => runsOf(p).map((r) => r.text).join('').replace(/\s+/g, ' ').trim();

/** What a run is wearing. Final Draft says it two ways: a Style attribute joining names with a plus
 *  (Style="Bold+Underline+AllCaps"), and the older AdornmentStyle="-1" for italic. */
function emphasis(runs: Array<{ text: string; attrs: Record<string, string> }>): ScriptRun[] | undefined {
  const out: ScriptRun[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const style = r.attrs.Style ?? '';
    const run: ScriptRun = { text: r.text };
    if (style.includes('Bold')) run.bold = true;
    if (r.attrs.AdornmentStyle === '-1' || style.includes('Italic')) run.italic = true;
    if (style.includes('Underline')) run.underline = true;
    // neighbors wearing the same thing are one run, however Final Draft happened to split them
    const last = out[out.length - 1];
    if (last && !last.bold === !run.bold && !last.italic === !run.italic && !last.underline === !run.underline) last.text += run.text;
    else out.push(run);
  }
  return out.some((r) => r.bold || r.italic || r.underline) ? out : undefined;
}

/** The paragraphs of <Content>, in reading order: dual dialogue opened up, its second cue marked. */
function paragraphs(content: Node): Array<{ p: Node; dual?: true }> {
  const out: Array<{ p: Node; dual?: true }> = [];
  for (const p of children(content, 'Paragraph')) {
    const duals = children(p, 'DualDialogue');
    if (!duals.length) {
      out.push({ p });
      continue;
    }
    if (lineOf(p)) out.push({ p }); // words of its own, which Final Draft does not write, are still words
    for (const d of duals) {
      let cues = 0;
      for (const q of children(d, 'Paragraph')) {
        const cue = (q.attrs.Type ?? 'Action') === 'Character';
        out.push(cue && cues++ > 0 ? { p: q, dual: true } : { p: q });
      }
    }
  }
  return out;
}

function readTitlePage(src: string): FdxTitlePage {
  const page = /<TitlePage\b[^>]*>([\s\S]*?)<\/TitlePage>/.exec(src)?.[1] ?? '';
  const content = children(tree(page), 'Content')[0];
  const lines = content ? children(content, 'Paragraph').map(lineOf).filter(Boolean) : [];
  const t = lines.findIndex((l) => /[\p{L}\p{N}]/u.test(l));
  const by = lines.findIndex((l, i) => i !== t && /^(?:written|screenplay|story|teleplay|by)\b.*\bby$|^by$/i.test(l));
  const used = new Set([t, ...(by >= 0 ? [by, by + 1] : [])]);
  return {
    ...(t >= 0 ? { title: lines[t] } : {}),
    ...(by >= 0 ? { credit: lines[by] } : {}),
    ...(by >= 0 && lines[by + 1] ? { author: lines[by + 1] } : {}),
    extras: lines.filter((_, i) => !used.has(i)),
  };
}

/** What the file's own paragraph types say about every paragraph of that type: set in capitals, and centered. */
function typeSettings(src: string): Map<string, { caps: boolean; centered: boolean }> {
  const out = new Map<string, { caps: boolean; centered: boolean }>();
  for (const m of src.matchAll(/<ElementSettings\b[^>]*\bType="([^"]+)"[^>]*>([\s\S]*?)<\/ElementSettings>/g)) {
    const font = /<FontSpec\b([^>]*)\/?>/.exec(m[2])?.[1] ?? '';
    const para = /<ParagraphSpec\b([^>]*)\/?>/.exec(m[2])?.[1] ?? '';
    out.set(decode(m[1]), { caps: /\bStyle="[^"]*AllCaps/.test(font), centered: /\bAlignment="Center"/.test(para) });
  }
  return out;
}

export function parseFdx(src: string): FdxFile {
  if (!/<FinalDraft\b/.test(src)) throw new Error('This is not a Final Draft file: it has no FinalDraft element.');
  const settings = typeSettings(src);
  const content = tree(/<Content\b[^>]*>([\s\S]*?)<\/Content>/.exec(src)?.[1] ?? '');
  // the revision sets, in the file's own order
  const revisionsTag = /<Revisions\b([^>]*)>([\s\S]*?)<\/Revisions>/.exec(src);
  const sets = revisionsTag ? [...revisionsTag[2].matchAll(/<Revision\b([^>]*)\/?>/g)].map((m) => attrs(m[1])).filter((a) => a.ID) : [];
  const rank = new Map(sets.map((a, i) => [a.ID, i] as const));
  const readAsAction: Record<string, number> = {};
  const raw: ScriptBlock[] = [];
  for (const { p, dual } of paragraphs(content)) {
    const type = p.attrs.Type ?? 'Action';
    const kind = KIND[type];
    if (!kind) readAsAction[type] = (readAsAction[type] ?? 0) + 1;
    const set = settings.get(type);
    // A Shot, or another kind the kit reads as action, keeps the capitals its kind sets it in, as the page prints it
    // (Final Draft keeps the words as typed and sets them in capitals by the kind's style)
    const runs = runsOf(p).map((r) => (!kind && set?.caps ? { ...r, text: r.text.toUpperCase() } : r));
    const text = runs.map((r) => r.text).join('');
    // centered by the paragraph itself, or by its kind when the paragraph says nothing
    const centered = (kind ?? 'action') === 'action' && (p.attrs.Alignment ? p.attrs.Alignment === 'Center' : !!set?.centered);
    const marked = runs.map((r) => r.attrs.RevisionID).filter((id) => id && id !== '0' && rank.has(id));
    const revision = marked.sort((x, y) => (rank.get(y) as number) - (rank.get(x) as number))[0];
    const block: ScriptBlock = { kind: kind ?? 'action', text, ...(revision ? { revision } : {}) };
    if (kind === 'scene') {
      const props = children(p, 'SceneProperties')[0]?.attrs ?? {};
      const eighths = eighthsOf(props.Length);
      if (p.attrs.Number) block.number = p.attrs.Number;
      if (eighths) block.length = { eighths, by: 'file' };
      if (props.Page) block.page = props.Page;
    }
    const styled = EMPHASIS_KINDS.has(block.kind) ? emphasis(runs) : undefined;
    if (styled) block.runs = styled;
    const notes = children(p, 'ScriptNote').flatMap((n) => children(n, 'Paragraph').map(lineOf)).filter(Boolean);
    if (notes.length) block.notes = notes;
    if (dual) block.dual = true;
    if (centered) block.centered = true;
    raw.push(block);
  }
  const blocks = tidyBlocks(raw);
  const used = blocks.some((b) => b.revision);
  const locked = /<LockedPages\b[^>]*>([\s\S]*?)<\/LockedPages>/.exec(src);
  const pagesState: PagesState = {
    ...(locked && /<\w/.test(locked[1]) ? { pages_locked: true } : {}),
    // A set list Final Draft writes into every file is not the script's own until a paragraph carries one.
    ...(used ? { revisions: sets.map((s) => ({ id: s.ID, label: s.Name ?? s.ID })), ...(revisionsTag && attrs(revisionsTag[1]).ActiveSet ? { current: attrs(revisionsTag[1]).ActiveSet } : {}) } : {}),
  };
  const titlePage = readTitlePage(src);
  const meta: Record<string, string> = {};
  if (titlePage.title) meta.title = titlePage.title;
  if (titlePage.credit) meta.credit = titlePage.credit;
  if (titlePage.author) meta.author = titlePage.author;
  return { meta, blocks, pagesState, titlePage, readAsAction };
}
