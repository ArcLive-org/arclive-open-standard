// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// PDF BYTES -> PHYSICAL LINES, WITH THEIR LEFT EDGES. The only stage of this reader that knows what a PDF is.
// Furniture stripping, margin fitting and classification downstream never learn.
//
// THE EXTRACTOR. pdf.js is the one JavaScript reader that hands back a per-item TRANSFORM MATRIX rather than a
// flattened string, and a transform is exactly the x and y the classifier needs. It is reached through `unpdf`, which
// is pdf.js packaged to run anywhere (Node, a browser, a worker) with no worker file to locate and no native canvas
// binary. THE TRADE: unpdf pins its own pdf.js version, so an upstream fix arrives when unpdf ships it.
//
// WHAT PDF.JS GIVES. A reader that splits a line into words could join on word boxes; pdf.js hands back RUNS, which
// are usually a whole line but may be several pieces where the writer typed two spaces or the font changed mid-line.
// So a single gap rule over runs puts the spaces back: a gap wider than half a character is a space. A screenplay is
// set in a monospaced face, so half a character is a measurable quantity and not a guess.
//
// WHAT IS NOT DONE: OCR. A PDF with no usable text layer is REFUSED with a plain sentence rather than read as three
// elements; see textLayerQuality below and the refusal in ../pdf.ts.

import { getDocumentProxy } from 'unpdf';

import { alphabetCounts, dominantAlphabet } from '../language.ts';
import type { Alphabet } from '../language.ts';
import { physLine, median } from './model.ts';
import type { PhysLine } from './model.ts';
import { glyphRuns, thaiLetterCount } from './glyph-runs.ts';
import { missingWidth, monospacePitch, repairRun, vocabulary } from './spacing.ts';
import type { SpacedRun } from './spacing.ts';

/** A pdf.js text item: a run of glyphs with the matrix that places it on the page. */
interface TextItem {
  str: string;
  width: number;
  height: number;
  /** [a, b, c, d, e, f], text space to PDF user space. e and f are the baseline origin. */
  transform: number[];
  hasEOL?: boolean;
}

export interface ExtractedPages {
  lines: PhysLine[];
  pageCount: number;
  /** display-space page width, which the classifier uses to decide "right aligned" */
  pageWidth: number;
  /** what the text layer looks like, sampled across the document. See textLayerQuality. */
  quality: { tokens: number; wordiness: number; alphabet: { alphabet: Alphabet; share: number } | null };
  /** spaces taken out of words because the page had no room for them, and the ones nothing could place. See
   *  ./spacing.ts. */
  split: { joined: number; unresolved: number };
  notes: string[];
}

/** Apply a 2x3 affine matrix to a point. */
const apply = (m: readonly number[], x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

/** One run's box in DISPLAY space: rotation applied, y growing downward.
 *
 *  The viewport transform is what carries the page's /Rotate. A non-zero rotation is the fault that collapses every
 *  margin heuristic at once, because the coordinates come back in unrotated space and a 270 degree page yields a
 *  vertical smear of x values. Both ends of the run are mapped rather than just its origin, so the box stays
 *  axis-aligned in display space whichever way the page is turned. */
function runBox(
  item: TextItem,
  viewport: readonly number[],
): { x0: number; x1: number; y: number; height: number } | null {
  const [a, b, , , e, f] = item.transform;
  const scaleX = Math.hypot(a, b) || 1;
  // item.width is already scaled by the font size, so the advance vector in user space is the run's own direction
  // (a, b), normalized, times that width.
  const advX = (a / scaleX) * item.width;
  const advY = (b / scaleX) * item.width;
  const [px0, py0] = apply(viewport, e, f);
  const [px1, py1] = apply(viewport, e + advX, f + advY);
  if (!Number.isFinite(px0) || !Number.isFinite(py0)) return null;
  return {
    x0: Math.min(px0, px1),
    x1: Math.max(px0, px1),
    y: (py0 + py1) / 2,
    height: item.height,
  };
}

export interface Run {
  text: string;
  x0: number;
  x1: number;
  y: number;
  height: number;
  /** the font size in points, and pdf.js's name for the font: what a Thai letter's width is measured against */
  size?: number;
  font?: string;
}

// ---- THAI, AND ANY WRITING WHOSE MARKS SIT ABOVE OR BELOW A LETTER ---------------------------------------------------
//
// The gap rule in joinRuns assumes a typewriter face. Thai is set in a face whose letters each have their own width,
// and its vowel and tone marks take no width at all. pdf.js reports a consonant that carries a mark ("รุ", "ที่", "ผู้")
// as a run of ZERO width, so that consonant's real width appears as a gap before the next run, and the typewriter rule
// read every one of those gaps as a space: thousands of false spaces in a feature-length Thai screenplay ("ข้ าว" for
// ข้าว). A real space is still a gap, about a third of the font size, on top of the letter's own width. So the widths
// of the letters are measured from the runs that do report one, and a space is counted only where the gap is wider
// than the letters before it.

const THAI = /[\u0E00-\u0E7F]/;
/** Thai marks that take no width: the vowels above and below, the tone marks and the other signs above. Sara am
 *  (U+0E33) is NOT one of them: it stands after its consonant and has a width of its own. */
const THAI_MARK = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;
const THAI_MARKS = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g;
/** A real space in a proportional face is a quarter to a third of the font size. Half of the narrower is the line
 *  between "a space" and "no space". */
const SPACE_EM = 0.13;
const FALLBACK_EM = 0.6;

/** The letters of a run that take width, in order. */
const widthLetters = (text: string): string[] => [...text.replace(/\s+/g, '').replace(THAI_MARKS, '')];

// A LETTER THAT CARRIES A MARK MAY BE GIVEN NO WIDTH INSIDE A LONGER RUN (a Thai screenplay printed to PDF by Chrome).
// A PDF made on macOS hands each consonant with a mark over as a run of its own, of zero width. Chrome's PDF gives the
// same consonants no width but leaves them INSIDE longer runs: "านข้ าวมันไก่ป้" is reported 45 points wide, the
// widths of ข, ก and ป missing. pdf.js then puts a space where ข's width should be ("ข้ าว"), sees a gap after the run
// that is really ป, and hands a line's first such consonant over at the end of the line before ("ผ่านป้" over "าศรี"
// for ผ่าน over ป้าศรี). Other PDF readers read the same file right, so the letters are in it. The three repairs: the
// true end of a run (runEnd), a space pdf.js put inside a word (dropInWordSpaces), and the consonant put back at the
// start of its own line (reattachClusters).

const CLUSTERS = /[ก-ฮ](?=[ัิ-ฺ็-๎])/g;
/** What a Thai line can never begin with: a vowel written after its consonant, a mark, the repeat sign, or closing
 *  punctuation. A line that begins with one has lost its first letters to the line before. */
const CANNOT_BEGIN = /^[ะาำๅๆฯัิ-ฺ็-๎!?.,;:)\]\u201D\u2019\u2026]/;

/** The letters of a run that the PDF reported a width for: a consonant carrying a mark is left out, since a PDF that
 *  keeps it inside a longer run gives it none (Chrome). A run made only of such a cluster reports no width and is never
 *  measured this way. */
const reportedLetters = (text: string): string[] => widthLetters(text.replace(CLUSTERS, ''));

/** The consonants in a run that carry a mark, whose widths a run that reports a width left out. */
const clusterLetters = (text: string): string[] => [...(text.match(CLUSTERS) ?? [])];

const THAI_WORDS = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('th', { granularity: 'word' }) : null;

/** Whether the point between two pieces of Thai falls inside one word, by the Thai dictionary built into the runtime. */
function insideWord(left: string, right: string): boolean {
  if (!THAI_WORDS) return false;
  const l = left.slice(-14);
  const joined = l + right.slice(0, 14);
  for (const seg of THAI_WORDS.segment(joined)) {
    if (seg.index === l.length) return false;
    if (seg.index > l.length) return true;
  }
  return false;
}

/** A SPACE PDF.JS PUT INSIDE A THAI WORD is dropped: "ข้ าว" is ข้าว. A space between two words is kept, since nothing
 *  in the text says whether it was typed. Run on a whole line, and only for a PDF that hides consonant widths
 *  (hidesClusterWidths), where pdf.js loses its place after each hidden width and may put the false space a letter or
 *  two later ("ผ ม" for ผม). */
export function dropInWordSpaces(text: string): string {
  if (!THAI.test(text)) return text;
  // never beside ๆ or ฯ: a space before the repeat sign is how many writers set it (เบา ๆ)
  return text.replace(/([\u0E01-\u0E45\u0E47-\u0E5B]) (?=[\u0E01-\u0E2E\u0E30-\u0E45\u0E47-\u0E5B])/g, (m, left: string, at: number, whole: string) =>
    insideWord(whole.slice(0, at + 1), whole.slice(at + 2)) ? left : m,
  );
}

/** WHETHER THIS PDF HIDES THE WIDTH OF A CONSONANT WITH A MARK INSIDE LONGER RUNS (Chrome), rather than handing each
 *  such consonant over as a run of its own (macOS). True when at least a fifth of the Thai runs that report a width
 *  hold such a consonant with other letters. */
export function hidesClusterWidths(runs: readonly Run[]): boolean {
  let thai = 0;
  let hiding = 0;
  for (const r of runs) {
    const t = r.text.trim();
    if (!THAI.test(t) || r.x1 - r.x0 < (r.size ?? 12) * 0.05) continue;
    thai++;
    if (clusterLetters(t).length && reportedLetters(t).length) hiding++;
  }
  return thai >= 10 && hiding / thai >= 0.2;
}

const TRAILING_CLUSTER = /[\u0E01-\u0E2E][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]+\u0E33?$/;

/** A LINE'S FIRST CONSONANTS, HANDED OVER AT THE END OF THE LINE BEFORE, PUT BACK.
 *
 *  pdf.js adds a letter it was told has no width to the run before it, and at the start of a line the run before is
 *  the end of the previous line. The line that lost them then starts to the right of its margin by their width. So the
 *  margins are read off the lines that cannot have lost anything (the line before ends on no such consonant), and a
 *  line that starts off every margin, or on a letter no Thai line begins with, takes back as many of the consonants at
 *  the end of the line before as bring it onto a margin. A line that starts on a margin is left alone: the consonant
 *  at the end of the line before is that line's own last word. */
export function reattachClusters(lines: PhysLine[], widths: Map<string, number> | null = null, size = 12): PhysLine[] {
  const out = [...lines];
  const em = (letters: string[]) =>
    letters.reduce((n, ch) => n + (widths?.get(`*\u0000${ch}`) ?? widths?.get('*\u0000*') ?? FALLBACK_EM), 0) * size;
  const trailing = (text: string): string[] => {
    const found: string[] = [];
    let rest = text.trimEnd();
    for (let m = TRAILING_CLUSTER.exec(rest); m && found.length < 4; m = TRAILING_CLUSTER.exec(rest)) {
      found.unshift(m[0]);
      rest = rest.slice(0, -m[0].length);
    }
    return found;
  };
  // the margins: where lines begin that cannot have lost a letter, seen on two lines or more
  const seen = new Map<number, number>();
  out.forEach((l, i) => {
    const before = out[i - 1];
    if (CANNOT_BEGIN.test(l.text)) return;
    if (before && before.page === l.page && trailing(before.text).length) return;
    const x = Math.round(l.x0 * 2) / 2;
    seen.set(x, (seen.get(x) ?? 0) + 1);
  });
  const margins = [...seen].filter(([, n]) => n >= 2).map(([x]) => x);
  const offMargin = (x: number) => Math.min(Infinity, ...margins.map((m) => Math.abs(x - m)));
  const near = Math.max(1.5, size * 0.12);

  for (let i = 0; i + 1 < out.length; i++) {
    const a = out[i];
    const b = out[i + 1];
    if (a.page !== b.page) continue;
    const tail = trailing(a.text);
    if (!tail.length) continue;
    const mustMove = CANNOT_BEGIN.test(b.text);
    if (!mustMove && offMargin(b.x0) <= near) continue;
    let take = 0;
    let best = Infinity;
    for (let k = 1; k <= tail.length; k++) {
      const moved = tail.slice(-k).join('');
      const x = b.x0 - em(widthLetters(moved));
      const miss = offMargin(x);
      if (miss < best - 0.01) {
        best = miss;
        take = k;
      }
    }
    if (best > Math.max(near, size * 0.3)) take = mustMove ? 1 : 0;
    if (!take) continue;
    const moved = tail.slice(-take).join('');
    const head = a.text.trimEnd().slice(0, -moved.length).trimEnd();
    const x0 = b.x0 - em(widthLetters(moved));
    out[i] = physLine({ text: head, x0: a.x0, x1: a.x1, y: a.y, page: a.page });
    out[i + 1] = physLine({ text: moved + b.text, x0, x1: b.x1, y: b.y, page: b.page });
  }
  return out.filter((l) => l.text.trim());
}

/** HOW WIDE EACH THAI LETTER IS, in parts of the font size, measured off this document's own runs.
 *
 *  Every run that reports a width and holds only Thai is one sum: the widths of its letters add up to the run's width
 *  over its size. A run of one letter gives that letter directly; the rest are worked out one unknown at a time until
 *  nothing more can be. Kept per font where the font is known (a bold face is wider), with the letter's width across
 *  all fonts as the fallback. Null when the document has no Thai, so an English screenplay never reaches this. */
export function thaiLetterWidths(runs: readonly Run[]): Map<string, number> | null {
  const sums: Array<{ font: string; letters: string[]; em: number }> = [];
  let any = false;
  for (const r of runs) {
    if (!THAI.test(r.text)) continue;
    any = true;
    const size = r.size ?? 0;
    const width = r.x1 - r.x0;
    if (size <= 0 || width < size * 0.05) continue;
    const t = r.text.trim();
    if (!t || /[^\u0E00-\u0E7F]/.test(t)) continue;
    const letters = reportedLetters(t);
    if (letters.length) sums.push({ font: r.font ?? '', letters, em: width / size });
  }
  if (!any) return null;

  const samples = new Map<string, number[]>();
  const known = new Map<string, number>();
  const key = (font: string, ch: string) => `${font}\u0000${ch}`;
  for (let pass = 0; pass < 12; pass++) {
    samples.clear();
    for (const s of sums) {
      const unknown = new Set(s.letters.filter((ch) => !known.has(key(s.font, ch))));
      if (unknown.size !== 1) continue;
      const [ch] = [...unknown];
      const rest = s.letters.reduce((n, c) => (c === ch ? n : n + (known.get(key(s.font, c)) ?? 0)), 0);
      const each = (s.em - rest) / s.letters.filter((c) => c === ch).length;
      if (each > 0.05 && each < 1.6) {
        const k = key(s.font, ch);
        samples.set(k, [...(samples.get(k) ?? []), each]);
      }
    }
    if (!samples.size) break;
    for (const [k, v] of samples) known.set(k, median(v, FALLBACK_EM));
  }
  // the same letter across every font, for a font that never showed it alone
  const across = new Map<string, number[]>();
  for (const [k, v] of known) {
    const ch = k.slice(k.indexOf('\u0000') + 1);
    across.set(ch, [...(across.get(ch) ?? []), v]);
  }
  for (const [ch, v] of across) known.set(key('*', ch), median(v, FALLBACK_EM));
  known.set(key('*', '*'), median([...known.values()], FALLBACK_EM));
  return known;
}

/** Where a run really ends. A run that reports its width ends where it says. A Thai run of zero width (a consonant
 *  with a mark on it) ends after the letters it holds. */
function runEnd(run: Run, widths: Map<string, number>): number {
  const size = run.size ?? 12;
  const em = (letters: string[]) =>
    letters.reduce((n, ch) => n + (widths.get(`${run.font ?? ''}\u0000${ch}`) ?? widths.get(`*\u0000${ch}`) ?? widths.get('*\u0000*') ?? FALLBACK_EM), 0);
  // a run that reports a width ends there, plus the consonants with marks inside it that the PDF gave no width (Chrome)
  if (run.x1 - run.x0 >= size * 0.05) return run.x1 + em(clusterLetters(run.text)) * size;
  return run.x0 + em(widthLetters(run.text)) * size;
}

/** Group runs into physical lines by y band, then rebuild each line's spacing from the gaps.
 *
 *  Banding rather than trusting hasEOL: a line broken into several runs may carry an EOL flag on only the last of
 *  them, and an OCR text layer has jittery baselines where no flag is reliable at all. 45% of the line height keeps a
 *  jittering run with its neighbors without welding two adjacent lines together. */
function assembleLines(runs: Run[], pageNo: number, thai: Map<string, number> | null = null, hiding = false): PhysLine[] {
  if (!runs.length) return [];

  const lineHeight = median(
    runs.map((r) => r.height).filter((h) => h > 0),
    12.0,
  );
  const tol = Math.max(2.0, lineHeight * 0.45);

  const sorted = [...runs].sort((p, q) => p.y - q.y || p.x0 - q.x0);
  const groups: Run[][] = [[sorted[0]]];
  for (const r of sorted.slice(1)) {
    const ref = groups[groups.length - 1][groups[groups.length - 1].length - 1].y;
    if (Math.abs(r.y - ref) <= tol) groups[groups.length - 1].push(r);
    else groups.push([r]);
  }

  const lines: PhysLine[] = [];
  for (const group of groups) {
    group.sort((p, q) => p.x0 - q.x0);
    const joined = joinRuns(group, thai);
    const text = hiding ? dropInWordSpaces(joined) : joined;
    if (!text.trim()) continue;
    lines.push(
      physLine({
        text,
        x0: (hiding ? group.find((r) => r.text.trim()) ?? group[0] : group[0]).x0,
        x1: Math.max(...group.map((r) => r.x1)),
        y: median(
          group.map((r) => r.y),
          group[0].y,
        ),
        page: pageNo,
      }),
    );
  }
  return lines;
}

/** Rebuild one line's text from its runs, putting back the spaces the gaps stand for.
 *
 *  A screenplay is monospaced, so a run's own width divided by its length IS the character width, and the number of
 *  spaces between two runs is the gap over that width. Two spaces after a full stop are what the writer typed, and
 *  are kept. Runs that are nothing but whitespace are dropped first, because a PDF emits them with a width that does
 *  not match what they occupy and the gap rule reads the page better than they do. */
function joinRuns(group: Run[], thai: Map<string, number> | null = null): string {
  const parts: string[] = [];
  let prevEnd: number | null = null;
  let prevStart: number | null = null;
  let prevText = '';
  let prevPitch = 7.2;
  let prevRun: Run | null = null;

  for (const run of group) {
    let body = run.text;
    if (!body.trim()) continue;
    // THAI ON EITHER SIDE OF THE GAP: the letters' own widths decide, not the typewriter pitch. See thaiLetterWidths.
    if (thai && prevRun && (THAI.test(body) || THAI.test(prevText))) {
      if (body === prevText && prevStart !== null && Math.abs(run.x0 - prevStart) < 1.0) continue;
      const size = run.size ?? prevRun.size ?? 12;
      const gap = run.x0 - runEnd(prevRun, thai);
      const last = parts[parts.length - 1];
      const typed = /^\s/.test(body) || /\s$/.test(last);
      body = body.replace(/^\s+/, '');
      // a mark belongs to the letter before it, whatever the gap says
      if (!THAI_MARK.test(body[0] ?? '') && (typed || gap >= size * SPACE_EM)) {
        if (!/\s$/.test(last)) parts.push(' '.repeat(Math.max(1, Math.min(8, Math.round(gap / (size * 0.5))))));
      }
      parts.push(body);
      prevEnd = Math.max(run.x1, runEnd(run, thai));
      prevStart = run.x0;
      prevText = run.text;
      prevRun = run;
      continue;
    }
    // THE SAME WORDS PRINTED TWICE IN THE SAME PLACE. Final Draft's PDF export writes the page foot's "(MORE)" and the
    // continuation cue over themselves, so extraction returns each run twice at identical coordinates. Joined naively
    // that is "(MORE)(MORE)", which no longer matches the page-break mark, and "JERRY (CONT'D)JERRY (CONT'D)", which is
    // a person who does not exist arriving in the list of characters. Real text never repeats itself at the identical x.
    if (body === prevText && prevStart !== null && Math.abs(run.x0 - prevStart) < 1.0) continue;
    const pitch = body.length > 1 ? (run.x1 - run.x0) / body.length : prevPitch;
    if (prevEnd !== null) {
      const gap = run.x0 - prevEnd;
      const width = pitch > 0.5 ? pitch : prevPitch;
      // Round to whole characters, and never claim a negative gap: a scan's boxes overlap.
      const spaces = Math.max(0, Math.round(gap / width));
      if (spaces > 0 && !parts[parts.length - 1].endsWith(' ') && !body.startsWith(' ')) {
        parts.push(' '.repeat(Math.min(spaces, 8)));
      }
    }
    parts.push(body);
    prevEnd = run.x1;
    prevStart = run.x0;
    prevText = body;
    prevRun = run;
    if (pitch > 0.5) prevPitch = pitch;
  }
  return parts.join('');
}

/** WHETHER THE FILE HAS WORDS IN IT AT ALL, sampled across the document.
 *
 *  Returns the median tokens per page and a wordiness ratio: the share of multi-character tokens that look like real
 *  words. A junk OCR layer, or no layer at all, scores near zero. This is what separates "a PDF this reader cannot
 *  read" from "a PDF this reader read badly", and only the first of those has an honest sentence to give the writer. */
export function textLayerQuality(pages: string[][]): {
  tokens: number;
  wordiness: number;
  /** the alphabet most of the sampled letters are in, and its share of them; null when there are no letters */
  alphabet: { alphabet: Alphabet; share: number } | null;
} {
  const wordy = /^[A-Za-z][A-Za-z'\-.,;:!?]*$/;
  const vowel = /[aeiouyAEIOUY]/;
  const counts: number[] = [];
  const ratios: number[] = [];
  for (const toks of pages) {
    counts.push(toks.length);
    const multi = toks.filter((t) => t.length >= 2);
    if (multi.length) {
      const good = multi.filter((t) => (wordy.test(t) && vowel.test(t)) || wordInAnotherAlphabet(t)).length;
      ratios.push(good / multi.length);
    }
  }
  return { tokens: median(counts, 0), wordiness: median(ratios, 0), alphabet: dominantAlphabet(pages.map((t) => t.join(' ')).join(' ')) };
}

/** A WORD IN AN ALPHABET THAT IS NOT THE LATIN ONE. The test above knows a word by its Latin letters and an English
 *  vowel, which scores a Thai screenplay near zero and would refuse it as a scan whose OCR went wrong. A token counts
 *  here when it has no Latin letter, at least two letters, every letter in ONE alphabet, and nothing else but marks,
 *  digits and ordinary punctuation. A junk OCR layer is Latin debris and still fails the test above. */
const OTHER_WORD = /^[\p{L}\p{M}\p{N}'"\u2018\u2019\u201C\u201D\-.,;:!?()\u2026/]+$/u;
function wordInAnotherAlphabet(token: string): boolean {
  if (!OTHER_WORD.test(token)) return false;
  const counts = alphabetCounts(token);
  if (counts.has('latin') || counts.size !== 1) return false;
  const [n] = [...counts.values()];
  return n >= 2;
}

/** TAKE OUT THE SPACES THE PAGE NEVER HAD, before any line is assembled. It has to be here, on the runs: a run's width
 *  is the only evidence, and it is gone once runs become lines. And it has to see the whole document, because which
 *  space is false is read off the words the rest of the screenplay uses. See ./spacing.ts. */
function rejoinSplitWords(pages: Array<{ runs: Run[]; widths: SpacedRun[] }>): {
  joined: number;
  unresolved: number;
} {
  const all = pages.flatMap((p) => p.widths);
  const mono = monospacePitch(all);
  if (!mono) return { joined: 0, unresolved: 0 };
  const perPoint = mono.pitch / mono.size;
  const short = all.map((w) => missingWidth(w, perPoint));
  const vocab = vocabulary(all.filter((_, k) => short[k] === 0).map((w) => w.text));
  let joined = 0;
  let unresolved = 0;
  let k = 0;
  for (const page of pages) {
    for (let j = 0; j < page.runs.length; j++, k++) {
      if (!short[k]) continue;
      const fixed = repairRun(page.runs[j].text, short[k], vocab);
      page.runs[j] = { ...page.runs[j], text: fixed.text };
      joined += fixed.joined;
      unresolved += fixed.unresolved;
    }
  }
  return { joined, unresolved };
}

/** ONE PAGE'S RUNS AS LINES, with the Thai letter widths measured off those same runs. What extractPdf does for a
 *  whole document, for one page: the entry the tests use, since a test cannot hold a real script's PDF. */
export function linesOfRuns(runs: Run[], pageNo = 0): PhysLine[] {
  const thai = thaiLetterWidths(runs);
  const hiding = Boolean(thai) && hidesClusterWidths(runs);
  const lines = assembleLines(runs, pageNo, thai, hiding);
  return hiding ? reattachClusters(lines, thai, median(runs.map((r) => r.size ?? 12), 12)) : lines;
}

/** Every physical line in the document, in reading order. */
export async function extractPdf(bytes: Uint8Array, maxPages?: number): Promise<ExtractedPages> {
  const doc = await getDocumentProxy(bytes);
  const pageCount = doc.numPages;
  const limit = maxPages == null ? pageCount : Math.min(pageCount, maxPages);

  const lines: PhysLine[] = [];
  const notes: string[] = [];
  const rotations = new Set<number>();
  let pageWidth = 612.0;
  const sampledTokens: string[][] = [];
  const pages: Array<{ runs: Run[]; widths: SpacedRun[] }> = [];
  const proxies: Array<{ page: Awaited<ReturnType<typeof doc.getPage>>; view: number[] }> = [];
  const sampleAt = new Set(
    [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((f) => Math.floor(limit * f)).filter((i) => i < limit),
  );

  for (let i = 0; i < limit; i++) {
    const page = await doc.getPage(i + 1);
    const viewport = page.getViewport({ scale: 1 });
    rotations.add(page.rotate ?? 0);
    if (i === 0) pageWidth = viewport.width;

    const content = await page.getTextContent();
    const runs: Run[] = [];
    const widths: SpacedRun[] = [];
    const tokens: string[] = [];
    for (const raw of content.items as TextItem[]) {
      if (typeof raw?.str !== 'string') continue; // a marked-content item, not text
      if (!raw.str.trim()) continue;
      const box = runBox(raw, viewport.transform as number[]);
      if (!box) continue;
      const size = Math.hypot(raw.transform[0], raw.transform[1]);
      runs.push({ text: raw.str, x0: box.x0, x1: box.x1, y: box.y, height: box.height, size, font: (raw as { fontName?: string }).fontName });
      widths.push({ text: raw.str, width: raw.width, size });
      for (const t of raw.str.split(/\s+/)) if (t) tokens.push(t);
    }
    if (sampleAt.has(i)) sampledTokens.push(tokens);
    pages.push({ runs, widths });
    proxies.push({ page, view: viewport.transform as number[] });
  }

  const split = rejoinSplitWords(pages);
  if (split.joined) {
    notes.push(`rejoined ${split.joined} words the PDF had split with a space that is not on the page`);
  }
  const allRuns = pages.flatMap((p) => p.runs);
  const thai = thaiLetterWidths(allRuns);
  // A PDF THAT HIDES CONSONANT WIDTHS INSIDE LONGER RUNS (Chrome) has two more repairs; see reattachClusters
  const hiding = Boolean(thai) && hidesClusterWidths(allRuns);
  // Such a PDF is read again from its drawing commands, which place every glyph exactly (./glyph-runs.ts). Kept only
  // when every page has the same Thai letters both ways; otherwise pdf.js's reading is repaired as well as it can be.
  let exact: Run[][] | null = null;
  if (hiding) {
    try {
      const again = await Promise.all(proxies.map((p) => glyphRuns(p.page, p.view)));
      const agree = again.every((r, i) => {
        const a = thaiLetterCount(r);
        const b = thaiLetterCount(pages[i].runs);
        return Math.abs(a - b) <= Math.max(2, b * 0.02);
      });
      if (agree) exact = again;
      notes.push(agree ? 'Thai read glyph by glyph from the drawing commands' : 'Thai glyph reading disagreed with pdf.js; pdf.js reading repaired');
    } catch (err) {
      notes.push(`Thai glyph reading failed (${err instanceof Error ? err.message : String(err)}); pdf.js reading repaired`);
    }
  }
  if (exact) {
    lines.push(...exact.flatMap((runs, i) => assembleLines(runs, i, null)));
  } else {
    const assembled = pages.flatMap((p, i) => assembleLines(p.runs, i, thai, hiding));
    lines.push(...(hiding ? reattachClusters(assembled, thai, median(allRuns.map((r) => r.size ?? 12), 12)) : assembled));
  }
  const sampledLines: string[][] = [...sampleAt].sort((p, q) => p - q).map((i) =>
    lines.filter((l) => l.page === i).flatMap((l) => l.text.split(/\s+/).filter(Boolean)),
  );

  const turned = [...rotations].filter((r) => r !== 0);
  if (turned.length) notes.push(`page rotation present: ${turned.join(', ')} (normalized)`);

  // WITH THAI ON THE PAGE, THE WORDS ARE READ OFF THE REBUILT LINES. pdf.js hands a Thai line over a letter or two at a
  // time, so its raw pieces are not words in any language; the lines are. A document with no Thai is sampled from the
  // raw pieces.
  const sampled = thai ? sampledLines : sampledTokens;
  const quality = textLayerQuality(sampled.length ? sampled : [[]]);
  return { lines, pageCount, pageWidth, quality, split, notes };
}
