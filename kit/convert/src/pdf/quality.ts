// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// WHETHER THIS READING OF A PDF IS GOOD ENOUGH TO USE AS A SCREENPLAY.
//
// THE FAILURE THAT MATTERS IS NOT A CRASH. It is a file that converts "successfully" into plausible-looking garbage: a
// PDF read badly produces a screenplay whose scene headings and cues are wrong, and everything that reads the
// screenplay afterward inherits that in silence. Nothing downstream can tell.
//
// So the checks below encode what a real feature screenplay looks like, and a POOR verdict means the screenplay
// reading is not used (pdf.ts and convert.ts say what is done instead).
//
// AND A SCORE THAT ONLY COUNTS ELEMENTS IS NOT A CHECK. This scores structure, and structure can hold steady while the
// WORDS underneath it are wrong: an HTML file laid out on a PDF page and clipped at the right edge would score 1.00
// with zero warnings, because every element count stays plausible and only the ends of lines are shaved off. That is
// why pdf.ts refuses a file whose bytes are not a PDF before it ever gets here, and why the test of this reader is a
// comparison against the same screenplay in another format rather than a number.

import { bucketSeparation } from './model.ts';
import type { Element, MarginModel, PdfKind } from './model.ts';
import { checkBoneyard } from './emit.ts';

export type Verdict = 'good' | 'check' | 'poor';

export interface QualityReport {
  verdict: Verdict;
  /** 1.0 is unblemished; every check below subtracts. */
  score: number;
  counts: Partial<Record<PdfKind, number>>;
  warnings: string[];
  notes: string[];
  /** set when the document is too short (under 12 paragraphs) to judge its layout at all */
  short?: true;
}

const verdictOf = (score: number): Verdict =>
  score >= 0.8 ? 'good' : score >= 0.55 ? 'check' : 'poor';

export function scoreConversion(
  elements: readonly Element[],
  model: MarginModel,
  notes: readonly string[],
  rendered: string,
  /** false when the source uses no INT./EXT. anywhere, so missing headings are the script's own shape rather than a
   *  reading failure */
  slugConvention = true,
): QualityReport {
  const counts: Partial<Record<PdfKind, number>> = {};
  for (const el of elements) counts[el.kind] = (counts[el.kind] ?? 0) + 1;

  const warnings: string[] = [];
  const carried = [...notes];
  let score = 1.0;
  let short = false;
  const penalize = (amount: number, reason: string) => {
    score = Math.max(0, score - amount);
    warnings.push(reason);
  };

  const total = Math.max(1, elements.length);
  const scenes = counts.scene ?? 0;
  const characters = counts.character ?? 0;
  const dialogue = counts.dialogue ?? 0;
  const action = counts.action ?? 0;

  // a scene or two is a real screenplay too, so the threshold is low
  if (elements.length < 12) {
    penalize(0.6, `only ${elements.length} elements parsed, so the file may hold no script text`);
    short = true;
  }

  if (!slugConvention) {
    // The source uses no INT./EXT. anywhere, so the absence of scene headings is how the script is written and not a
    // failure to read it: some scripts are continuous visual prose and never slug a scene. Recorded so it stays
    // visible, but not scored as a defect.
    carried.push(
      'source uses no INT./EXT. convention, so scene headings are absent from the script itself ' +
        'rather than lost in conversion',
    );
  } else if (scenes === 0) {
    penalize(0.35, 'no scene headings found');
  } else if (scenes < 8) {
    penalize(0.15, `only ${scenes} scene headings`);
  }

  if (characters === 0) {
    penalize(0.35, 'no character cues found, so dialogue will read as action');
  } else if (dialogue === 0) {
    penalize(0.35, 'character cues but no dialogue');
  } else {
    // One cue normally introduces one merged dialogue block.
    const ratio = dialogue / characters;
    if (ratio < 0.6 || ratio > 2.2) {
      penalize(0.15, `dialogue to cue ratio ${ratio.toFixed(2)} is outside the usual range`);
    }
  }

  if (action / total > 0.85) {
    penalize(
      0.25,
      `${((100 * action) / total).toFixed(0)}% of elements are action, so the margins are likely misread`,
    );
  }

  const uncertain = elements.filter((el) => el.uncertain).length;
  if (uncertain / total > 0.15) {
    penalize(0.15, `${((100 * uncertain) / total).toFixed(0)}% of elements needed a fallback guess`);
  }

  const separation = bucketSeparation(model);
  if (separation < 28.0) {
    penalize(
      0.2,
      `margin buckets only ${separation.toFixed(0)}pt apart, which is hard to separate reliably`,
    );
  }

  if (model.confidence < 0.5) {
    penalize(0.15, `low margin-fit confidence (${model.confidence.toFixed(2)})`);
  }

  const boneyard = rendered ? checkBoneyard(rendered) : null;
  if (boneyard) penalize(0.5, boneyard);

  return { verdict: verdictOf(score), score, counts, warnings, notes: carried, ...(short ? { short: true as const } : {}) };
}
