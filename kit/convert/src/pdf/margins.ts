// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// WHERE THIS DOCUMENT'S MARGINS SIT.
//
// FITTING, NOT CLUSTERING, and the difference is the whole module. Free clustering of left-edge positions does not
// work on real screenplays. Two things break it: single-linkage clustering CHAINS, so on a scan whose x values smear,
// action, dialogue, parenthetical and character merge into one blob; and a shooting script prints scene numbers in
// both margins, which adds spurious clusters at the far left and far right.
//
// What does work is fitting a SCALED TEMPLATE. Screenplay layout is a fixed grid, and measured across a few dozen
// feature PDFs the offsets from the action margin land on +72 / +108 / +158 points with striking consistency. So:
//
//   1. anchor the action margin on the x of the INT/EXT TOKEN ITSELF, not the start of the line, which would pick up
//      a scene number;
//   2. find the dominant peak about an inch to its right, and the ratio of that offset to 72pt is this document's
//      scale;
//   3. derive parenthetical and character from the template, then snap each onto a nearby observed peak where one
//      exists.
//
// Every step falls back to the previous one's default, so a document with no usable anchors still gets a plausible
// model and a low confidence score, and the low score is what the quality check reads.

import { marginModel, median, OFF_DIALOGUE } from './model.ts';
import type { MarginModel, PhysLine } from './model.ts';

const SLUG_TOKEN = /^(INT|EXT|INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E|E\/I)[.:]?$/i;
const PAREN_ONLY = /^\(.{1,60}\)?$/;

interface Peak {
  x: number;
  share: number;
}

/** Histogram peak finding with a minimum separation.
 *
 *  Unlike agglomerative clustering this CANNOT chain: enforcing a minimum separation between accepted peaks keeps
 *  neighboring margins distinct even where their tails overlap. */
function peaks(
  xs: readonly number[],
  lo: number,
  hi: number,
  sep = 18.0,
  binw = 2.0,
  minFrac = 0.03,
): Peak[] {
  const subset = xs.filter((x) => x >= lo && x <= hi);
  if (!subset.length) return [];

  const hist = new Map<number, number>();
  for (const x of subset) {
    const bin = Math.floor(x / binw);
    hist.set(bin, (hist.get(bin) ?? 0) + 1);
  }
  const bins = [...hist.keys()];
  const first = Math.min(...bins);
  const last = Math.max(...bins);
  const raw: number[] = [];
  for (let i = first; i <= last; i++) raw.push(hist.get(i) ?? 0);
  const smooth = raw.map((_, i) => raw.slice(Math.max(0, i - 1), i + 2).reduce((a, b) => a + b, 0));

  const accepted: number[] = [];
  const order = smooth.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]);
  for (const [value, i] of order) {
    if (value <= 0) break;
    const x = (first + i) * binw + binw / 2;
    if (accepted.every((p) => Math.abs(x - p) >= sep)) accepted.push(x);
  }
  accepted.sort((a, b) => a - b);
  if (!accepted.length) return [];

  const counts = new Map<number, number>(accepted.map((p) => [p, 0]));
  for (const x of subset) {
    const nearestPeak = accepted.reduce((best, p) =>
      Math.abs(p - x) < Math.abs(best - x) ? p : best,
    );
    counts.set(nearestPeak, (counts.get(nearestPeak) ?? 0) + 1);
  }

  const total = xs.length;
  return accepted
    .map((p) => ({ x: p, share: (counts.get(p) ?? 0) / total }))
    .filter((p) => p.share >= minFrac);
}

/** The center of the heaviest cluster in a one-dimensional sample. */
function dominant(values: readonly number[]): number {
  if (!values.length) return 0;
  const found = peaks(values, Math.min(...values), Math.max(...values), 24.0, 2.0, 0.0);
  if (!found.length) return median(values);
  const best = found.reduce((a, b) => (b.share > a.share ? b : a)).x;
  // Report the median of that cluster's members, which is more precise than the bin center.
  const members = values.filter((v) => Math.abs(v - best) <= 12.0);
  return members.length ? median(members) : best;
}

/** Left edges of lines whose first tokens are "<number> INT./EXT.". */
function slugLineLefts(lines: readonly PhysLine[]): number[] {
  const out: number[] = [];
  for (const line of lines) {
    const tokens = line.text.trim().split(/\s+/).slice(0, 3);
    for (let pos = 0; pos < tokens.length; pos++) {
      if (SLUG_TOKEN.test(tokens[pos])) {
        if (pos > 0) out.push(line.x0);
        break;
      }
    }
  }
  return out;
}

/** Median x of the INT/EXT token, which sits exactly ON the action margin.
 *
 *  A line where the slug is the FIRST token is exact: its left edge IS the action margin. A line with a leading scene
 *  number ("1 INT. DRAWING ROOM - DAY") can only be estimated by advancing a guessed character width, and mixing those
 *  estimates into the median drags the anchor off (90 where the body sits at 72, on one script). So the exact
 *  measurements are used alone wherever there are enough of them. */
function actionAnchor(lines: readonly PhysLine[]): number | null {
  const exact: number[] = [];
  const estimated: number[] = [];
  for (const line of lines) {
    // Only the first few tokens: "INT" deep in a sentence is prose.
    const tokens = line.text.trim().split(/\s+/).slice(0, 3);
    if (!tokens.length) continue;
    for (let pos = 0; pos < tokens.length; pos++) {
      if (!SLUG_TOKEN.test(tokens[pos])) continue;
      if (pos === 0) exact.push(line.x0);
      else {
        const lead = tokens.slice(0, pos).reduce((n, t) => n + t.length + 1, 0);
        estimated.push(line.x0 + lead * 6.0);
      }
      break;
    }
  }

  if (exact.length >= 4) {
    // The dominant cluster, not the median. A scan drifts page to page (one carries scene headings at both x=26 and
    // x=68) and a median over two clusters lands between them.
    return dominant(exact);
  }
  if (exact.length + estimated.length < 4) return null;

  // Every slug carries a leading scene number. The character-width estimate is systematically too far right, so
  // prefer the left edge of those same lines: the number sits ON the action margin, which is what is wanted.
  const lefts = slugLineLefts(lines);
  return dominant(lefts.length ? lefts : estimated);
}

/** Fit a margin model to a document's physical lines. */
export function fitMargins(lines: readonly PhysLine[]): MarginModel {
  const body = lines.filter((l) => l.text.trim());
  if (!body.length) return marginModel({ action: 108.0, confidence: 0, fittedFrom: 'empty' });

  const xs = body.map((l) => l.x0);
  let confidence = 0;
  let source = 'template';

  let action = actionAnchor(body);
  if (action !== null) {
    confidence += 0.4;
    source = 'int/ext anchor';
  } else {
    // The leftmost peak carrying real mass. Requiring a 12% share skips a scene-number column, which is sparse by
    // nature.
    const heavy = peaks(xs, Math.min(...xs), Math.max(...xs), 30.0, 2.0, 0.12);
    action = heavy.length ? heavy[0].x : median(xs);
    source = 'leftmost dominant peak';
    confidence += 0.15;
  }

  const right = peaks(xs, action + 22.0, action + 260.0, 18.0, 2.0, 0.03);

  // Prefer the geometry the document SHOWS over the template. Most scripts sit on the standard +72/+108/+158 grid, but
  // not all: an older draft can indent dialogue only +36 while pushing character out to +200, and no single scale
  // factor fits both. Assigning the observed peaks by their order handles that; the template fills what is missing.
  let scale = 1.0;
  let dialoguePeak: number | null = null;
  let characterPeak: number | null = null;
  if (right.length >= 2) {
    const near = right.filter((p) => p.x - action! >= 25.0 && p.x - action! <= 150.0);
    if (near.length) {
      dialoguePeak = near.reduce((a, b) => (b.share > a.share ? b : a)).x;
      const far = right.filter((p) => p.x > dialoguePeak! + 30.0 && p.share >= 0.04);
      if (far.length) characterPeak = far[far.length - 1].x;
    }
  }

  if (dialoguePeak !== null) {
    scale = (dialoguePeak - action) / OFF_DIALOGUE;
    if (scale >= 0.4 && scale <= 1.8) confidence += 0.3;
    else {
      scale = 1.0;
      dialoguePeak = null;
      characterPeak = null;
    }
  }

  const model = marginModel({ action, scale, confidence, fittedFrom: source });
  if (dialoguePeak !== null) model.dialogue = dialoguePeak;
  if (characterPeak !== null) {
    model.character = characterPeak;
    model.confidence = Math.min(1.0, model.confidence + 0.2);
    // Parenthetical sits between the two; default to the usual proportion.
    model.parenthetical = model.dialogue + 0.5 * (model.character - model.dialogue);
  }

  // Snap parenthetical and character onto an observed peak where one sits close to where the template predicts.
  const snap = (predicted: number, tol: number): number | null => {
    const near = right.filter((p) => Math.abs(p.x - predicted) <= tol);
    if (!near.length) return null;
    return near.reduce((a, b) => (Math.abs(b.x - predicted) < Math.abs(a.x - predicted) ? b : a)).x;
  };

  const gotChar = snap(model.character, 26.0 * scale);
  if (gotChar !== null) {
    model.character = gotChar;
    model.confidence = Math.min(1.0, model.confidence + 0.2);
  }

  const gotParen = snap(model.parenthetical, 20.0 * scale);
  if (gotParen !== null) {
    model.parenthetical = gotParen;
    model.confidence = Math.min(1.0, model.confidence + 0.1);
  } else {
    // Parentheticals are sparse, so a missing peak is normal. Prefer the observed parenthetical lines themselves where
    // there are enough of them.
    const pxs = body
      .filter((l) => {
        const t = l.text.trim();
        return PAREN_ONLY.test(t) && t.length > 3 && t.length < 60;
      })
      .map((l) => l.x0);
    if (pxs.length >= 6) {
      const candidate = median(pxs);
      if (candidate > model.dialogue && candidate < model.character + 20) {
        model.parenthetical = candidate;
        model.confidence = Math.min(1.0, model.confidence + 0.1);
      }
    }
  }

  // The buckets must stay strictly ordered, or the fit is not usable and the template stands.
  if (!(model.action < model.dialogue && model.dialogue < model.parenthetical && model.parenthetical < model.character)) {
    return marginModel({
      action,
      scale,
      confidence: Math.min(model.confidence, 0.35),
      fittedFrom: `${source} (template fallback: buckets unordered)`,
    });
  }

  return model;
}
