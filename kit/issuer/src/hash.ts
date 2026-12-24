// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The fingerprints of ARCLIVE 0.2.0 draft section 3.4: the words of a block, block, scene, document and pages.

import { createHash, createHmac } from 'node:crypto';
import type { ScriptBlock } from './blocks.ts';
/** The fingerprint recipe (draft 3.4): the words rule below, the seven kinds of block, and the page rules R1 to R10
 *  (src/source.ts). An Atlas names the recipe it used in work.script.recipe, so a Reader never compares fingerprints
 *  made two ways. Any change to those rules is a new number. */
export const FINGERPRINT_RECIPE = 1;
export function wordsOf(text: string): string {
    return text.normalize('NFKC').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}
export type BlockKind = 'heading' | 'action' | 'character' | 'parenthetical' | 'dialogue' | 'transition' | 'other';
const KIND_OF: Record<string, BlockKind> = {
    scene: 'heading',
    action: 'action',
    character: 'character',
    parenthetical: 'parenthetical',
    dialogue: 'dialogue',
    transition: 'transition',
};
export const blockKindOf = (b: Pick<ScriptBlock, 'kind'>): BlockKind => KIND_OF[b.kind] ?? 'other';
/** The salt's bytes, from its hex. Done here rather than with Node's Buffer so the kit runs in a browser as it is. */
const bytesOf = (hex: string): Uint8Array => Uint8Array.from(hex.match(/[0-9a-f]{2}/gi) ?? [], (h) => parseInt(h, 16));
export function blockPrint(kind: BlockKind, text: string, saltHex: string): string {
    return 'hmac-sha256:' + createHmac('sha256', bytesOf(saltHex)).update(`${kind}\n${wordsOf(text)}`, 'utf8').digest('hex');
}
export function scenePrint(blockPrints: readonly string[]): string {
    return 'sha256:' + createHash('sha256').update(blockPrints.join('\n'), 'utf8').digest('hex');
}
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
export function canonicalJson(value: unknown): string {
    if (value === null || typeof value === 'boolean')
        return JSON.stringify(value);
    if (typeof value === 'number') {
        if (!Number.isFinite(value))
            throw new Error('a number that is not finite has no RFC 8785 form');
        return JSON.stringify(value);
    }
    if (typeof value === 'string') {
        if (LONE_SURROGATE.test(value))
            throw new Error('the text holds half of a character (a lone surrogate)');
        return JSON.stringify(value);
    }
    if (Array.isArray(value))
        return `[${value.map(canonicalJson).join(',')}]`;
    if (typeof value === 'object') {
        const o = value as Record<string, unknown>;
        const names = Object.keys(o).filter((k) => o[k] !== undefined).sort();
        return `{${names.map((k) => `${canonicalJson(k)}:${canonicalJson(o[k])}`).join(',')}}`;
    }
    throw new Error(`a ${typeof value} has no RFC 8785 form`);
}
const sha256 = (text: string): string => 'sha256:' + createHash('sha256').update(text, 'utf8').digest('hex');
/** The document as its fingerprint reads it (3.4 of the 0.2.0 draft): no `seal`, `structures` or `detached` at the top,
 *  and no `extensions` member anywhere. What is added under a label never changes the fingerprint. */
const LEFT_OUT_AT_TOP = new Set(['seal', 'structures', 'detached']);
export function withoutLabels(value: unknown, top = true): unknown {
    if (Array.isArray(value)) return value.map((v) => withoutLabels(v, false));
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            if (k !== 'extensions' && !(top && LEFT_OUT_AT_TOP.has(k))) out[k] = withoutLabels(v, false);
        }
        return out;
    }
    return value;
}
export function documentPrint(doc: unknown): string {
    return sha256(canonicalJson(withoutLabels(doc)));
}
export interface PagesScene {
    scene: string;
    blocks: Array<{
        kind: string;
        text: string;
    }>;
}
export function pagesHash(scenes: readonly PagesScene[]): string {
    return sha256(canonicalJson(scenes.map((s) => ({ scene: s.scene, blocks: s.blocks.map((b) => ({ kind: b.kind, text: b.text.replace(/\r\n?/g, '\n').normalize('NFC') })) }))));
}
