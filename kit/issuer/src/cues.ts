// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Every cue on the pages, with its extension and whether anyone speaks under it.

import { readHeadings } from './cue-headings.ts';
import { TITLE_CARD } from './title-cards.ts';
import type { ScriptBlock } from './blocks.ts';
const EXTENSION = /\s*\(([^)]*)\)\s*$/;
const CARET = /\s*\^\s*$/;
export interface CueOccurrence {
    anchor: number;
    cue: string;
    name: string;
    extension: string;
    dual: boolean;
    speaks: boolean;
}
export function readCue(raw: string): {
    name: string;
    extension: string;
    dual: boolean;
} {
    const whole = (raw ?? '').trim();
    const dual = CARET.test(whole);
    const noCaret = whole.replace(CARET, '');
    const ext = noCaret.match(EXTENSION);
    return {
        name: (ext ? noCaret.slice(0, ext.index) : noCaret).replace(/\s+/g, ' ').trim(),
        extension: ext ? ext[1].trim() : '',
        dual,
    };
}
export const nameKey = (name: string): string => name.toUpperCase().replace(/\s+/g, ' ').trim();
function speaksAt(blocks: readonly ScriptBlock[], at: number): boolean {
    const next = blocks[at + 1]?.kind;
    return next === 'dialogue' || next === 'parenthetical';
}
export function cueOccurrences(blocks: readonly ScriptBlock[]): CueOccurrence[] {
    const out: CueOccurrence[] = [];
    const { headings } = readHeadings(blocks);
    blocks.forEach((b, anchor) => {
        if (b.kind !== 'character' || headings.has(anchor))
            return;
        if (TITLE_CARD.test(b.text))
            return;
        const { name, extension, dual } = readCue(b.text);
        if (!name)
            return;
        out.push({
            anchor,
            cue: b.text.trim(),
            name,
            extension,
            dual,
            speaks: speaksAt(blocks, anchor),
        });
    });
    return out;
}
