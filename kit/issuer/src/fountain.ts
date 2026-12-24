// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A Fountain file, read into paragraphs.

import { readEmphasis } from './emphasis.ts';
import { TITLE_CARD } from './title-cards.ts';
import type { ScriptBlock, ScriptBlockKind } from './blocks.ts';
import { SHOT, INTERCUT, tidyBlocks } from './source.ts';
export type AsideKind = 'note' | 'section' | 'synopsis' | 'boneyard';
export interface FountainAside {
    kind: AsideKind;
    text: string;
    at: number;
    depth?: number;
}
export interface FountainFile {
    meta: Record<string, string>;
    blocks: ScriptBlock[];
    asides: FountainAside[];
}
export interface Conformance {
    kind: ScriptBlockKind;
    declared: number;
    parsed: number;
}
const COUNT_KEY: Record<ScriptBlockKind, string> = {
    scene: 'count_scene_heading',
    action: 'count_action',
    character: 'count_character',
    parenthetical: 'count_parenthetical',
    dialogue: 'count_dialogue',
    transition: 'count_transition',
};
const SCENE = /^(int|ext|est|int\.?\/ext|i\/e)[.\s]/i;
const TRANSITION = /^[A-Z0-9\s'&.,()-]*\bTO:$/;
const blank = (l: string) => l.replace(/[\s ​]+/g, '') === '';
function isCue(line: string): boolean {
    const t = line.trim().replace(/\s*\^$/, '');
    if (!t || t.length > 60)
        return false;
    if (!/[A-Za-z]/.test(t))
        return false;
    const bare = t.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (!bare)
        return false;
    return bare === bare.toUpperCase() && !SCENE.test(bare) && !TRANSITION.test(t) && !SHOT.test(bare) && !INTERCUT.test(bare);
}
const TITLE_KEYS = new Set([
    'title',
    'credit',
    'author',
    'authors',
    'source',
    'draft date',
    'date',
    'contact',
    'copyright',
    'notes',
    'revision',
]);
function splitMeta(src: string): {
    meta: Record<string, string>;
    body: string;
} {
    const meta: Record<string, string> = {};
    const text = src.replace(/^\ufeff/, '');
    if (text.startsWith('---')) {
        const end = text.indexOf('\n---', 3);
        if (end < 0)
            return { meta, body: text };
        for (const line of text.slice(3, end).split('\n')) {
            const m = /^([A-Za-z_][\w -]*)\s*:\s*(.*)$/.exec(line.trim());
            if (m)
                meta[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, '');
        }
        return { meta, body: text.slice(end + 4) };
    }
    const lines = text.split(/\r?\n/);
    const first = /^([A-Za-z][\w -]*)\s*:\s*(.*)$/.exec(lines[0] ?? '');
    if (!first || !TITLE_KEYS.has(first[1].trim().toLowerCase()))
        return { meta, body: text };
    let i = 0;
    let key = '';
    for (; i < lines.length; i++) {
        const line = lines[i];
        if (line.trim() === '')
            break;
        const m = /^([A-Za-z][\w -]*)\s*:\s*(.*)$/.exec(line);
        if (m && TITLE_KEYS.has(m[1].trim().toLowerCase())) {
            key = m[1].trim().toLowerCase();
            meta[key] = m[2].trim();
            continue;
        }
        if (key && /^\s+\S/.test(line)) {
            meta[key] = (meta[key] ? meta[key] + ' ' : '') + line.trim();
            continue;
        }
        return { meta: {}, body: text };
    }
    return { meta, body: lines.slice(i + 1).join('\n') };
}
export function parseFountain(src: string): FountainFile {
    const { meta, body } = splitMeta(src);
    const lines = body.split(/\r?\n/);
    const blocks: ScriptBlock[] = [];
    const asides: FountainAside[] = [];
    const aside = (kind: AsideKind, text: string, depth?: number) => {
        const t = text.trim();
        if (t)
            asides.push({ kind, text: t, at: blocks.length, ...(depth ? { depth } : {}) });
    };
    const EMPHASIS_KINDS = new Set<ScriptBlockKind>(['action', 'dialogue', 'parenthetical']);
    const push = (kind: ScriptBlockKind, text: string) => {
        const t = text.trim();
        if (!t)
            return;
        if (!EMPHASIS_KINDS.has(kind)) {
            blocks.push({ kind, text: t });
            return;
        }
        const { text: words, runs } = readEmphasis(t);
        void runs;
        blocks.push({ kind, text: words });
    };
    let speaking = false;
    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        const line = raw.trim();
        if (blank(raw)) {
            speaking = false;
            continue;
        }
        const section = line.match(/^(#{1,6})\s+(.*)$/);
        if (section) {
            aside('section', section[2], section[1].length);
            continue;
        }
        if (line.startsWith('=') && !line.startsWith('==')) {
            aside('synopsis', line.slice(1).trim());
            continue;
        }
        if (line.startsWith('[[') && line.endsWith(']]')) {
            aside('note', line.slice(2, -2).trim());
            continue;
        }
        if (line.startsWith('/*')) {
            const held: string[] = [line.replace(/^\/\*/, '')];
            while (i < lines.length && !lines[i].includes('*/')) {
                i++;
                if (i < lines.length)
                    held.push(lines[i]);
            }
            aside('boneyard', held.join('\n').replace(/\*\/\s*$/, '').trim());
            continue;
        }
        if (line.startsWith('.') && !line.startsWith('..')) {
            push('scene', line.slice(1));
            speaking = false;
            continue;
        }
        if (line.startsWith('>')) {
            const centred = line.endsWith('<');
            push(centred ? 'action' : 'transition', line.replace(/^>\s*/, '').replace(/\s*<$/, ''));
            speaking = false;
            continue;
        }
        if (line.startsWith('@')) {
            push('character', line.slice(1));
            speaking = true;
            continue;
        }
        if (line.startsWith('!')) {
            push('action', line.slice(1));
            speaking = false;
            continue;
        }
        if (SCENE.test(line)) {
            push('scene', line);
            speaking = false;
            continue;
        }
        if (speaking && /^\(.*\)$/.test(line)) {
            push('parenthetical', line);
            continue;
        }
        if (speaking) {
            push('dialogue', line);
            continue;
        }
        if (TRANSITION.test(line) && line === line.toUpperCase()) {
            push('transition', line);
            continue;
        }
        if (isCue(line) && !TITLE_CARD.test(line) && i + 1 < lines.length && !blank(lines[i + 1])) {
            push('character', line);
            speaking = true;
            continue;
        }
        push('action', line);
    }
    return { meta, blocks: tidyBlocks(blocks), asides };
}
export function conformance(file: FountainFile): Conformance[] {
    const out: Conformance[] = [];
    const parsed = new Map<ScriptBlockKind, number>();
    for (const b of file.blocks)
        parsed.set(b.kind, (parsed.get(b.kind) ?? 0) + 1);
    for (const kind of Object.keys(COUNT_KEY) as ScriptBlockKind[]) {
        const declared = Number(file.meta[COUNT_KEY[kind]]);
        if (!Number.isFinite(declared))
            continue;
        out.push({ kind, declared, parsed: parsed.get(kind) ?? 0 });
    }
    return out;
}
export function drift(file: FountainFile): number {
    const rows = conformance(file);
    const declared = rows.reduce((n, r) => n + r.declared, 0);
    if (!declared)
        return 0;
    const off = rows.reduce((n, r) => n + Math.abs(r.declared - r.parsed), 0);
    return off / declared;
}
