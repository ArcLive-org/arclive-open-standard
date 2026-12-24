// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Title cards and structure headings, which are never people.

export const TITLE_CARD = /^(FADE IN|FADE OUT|FADE TO BLACK|THE END|MAIN TITLES?|END CREDITS|MAIN ON END|TITLE CARD)\s*[:.]?$/i;
const ACT_NUMBER = String.raw `(?:ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|10|[1-9]|I{1,3}|IV|VI{0,3}|IX|X)`;
export const STRUCTURE_HEADING = new RegExp(String.raw `^(?:(?:ACT|PART|SEQUENCE)\s+${ACT_NUMBER}(?:\s*[-–—:.]\s*.*)?|END\s+(?:OF\s+)?(?:ACT\s+${ACT_NUMBER}|TEASER|COLD\s+OPEN|PROLOGUE|EPISODE|SHOW|PILOT)|COLD\s+OPEN|TEASER|PROLOGUE|EPILOGUE|INTERMISSION)\s*[:.]?$`, 'i');
export const TAG_LINE = /^TAG\s*[:.]?$/i;
export const END_OF_SECTION = /^END\s+(?:OF\s+)?/i;
export const isStructureHeading = (text: string): boolean => STRUCTURE_HEADING.test((text ?? '')
    .trim()
    .replace(/\s*\^\s*$/, '')
    .replace(/\s*\([^()]*\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim());
