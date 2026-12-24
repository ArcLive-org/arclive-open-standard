// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Fountain's emphasis marks, read off a line.

import type { ScriptRun } from './blocks.ts';
export interface EmphasisedLine {
    text: string;
    runs?: ScriptRun[];
}
type Flags = {
    bold?: true;
    italic?: true;
    underline?: true;
};
const same = (a: Flags, b: Flags) => Boolean(a.bold) === Boolean(b.bold) &&
    Boolean(a.italic) === Boolean(b.italic) &&
    Boolean(a.underline) === Boolean(b.underline);
const plain = (f: Flags) => !f.bold && !f.italic && !f.underline;
const WORD = /[A-Za-z0-9]/;
const boundary = (c: string | undefined) => c === undefined || !WORD.test(c);
export function readEmphasis(src: string): EmphasisedLine {
    const out: ScriptRun[] = [];
    let buf = '';
    const flags: Flags = {};
    const flush = () => {
        if (!buf)
            return;
        const run: ScriptRun = { text: buf };
        if (flags.bold)
            run.bold = true;
        if (flags.italic)
            run.italic = true;
        if (flags.underline)
            run.underline = true;
        const last = out[out.length - 1];
        if (last && same(last, run))
            last.text += run.text;
        else
            out.push(run);
        buf = '';
    };
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (c === '\\' && i + 1 < src.length && '*_\\'.includes(src[i + 1])) {
            buf += src[i + 1];
            i++;
            continue;
        }
        if (c !== '*' && c !== '_') {
            buf += c;
            continue;
        }
        let run = 1;
        while (run < 3 && src[i + run] === c)
            run++;
        const kinds: Array<keyof Flags> = c === '_' ? ['underline'] : run === 1 ? ['italic'] : run === 2 ? ['bold'] : ['bold', 'italic'];
        const open = kinds.every((k) => !flags[k]);
        if (open) {
            const after = src[i + run];
            if (after === undefined ||
                after === ' ' ||
                after === '\t' ||
                !boundary(src[i - 1]) ||
                !closerAhead(src, i + run, c, run)) {
                buf += c;
                continue;
            }
            flush();
            for (const k of kinds)
                flags[k] = true;
            i += run - 1;
            continue;
        }
        const before = src[i - 1];
        if (before === undefined || before === ' ' || before === '\t' || !boundary(src[i + run])) {
            buf += c;
            continue;
        }
        flush();
        for (const k of kinds)
            delete flags[k];
        i += run - 1;
    }
    if (!plain(flags))
        return { text: stripEscapes(src) };
    flush();
    if (!out.some((r) => r.bold || r.italic || r.underline)) {
        return { text: out.map((r) => r.text).join('') };
    }
    return { text: out.map((r) => r.text).join(''), runs: out };
}
function closerAhead(src: string, from: number, c: string, run: number): boolean {
    for (let i = from; i < src.length; i++) {
        if (src[i] === '\\') {
            i++;
            continue;
        }
        if (src[i] !== c)
            continue;
        let n = 1;
        while (n < 3 && src[i + n] === c)
            n++;
        if (n !== run)
            continue;
        const before = src[i - 1];
        if (before === undefined || before === ' ' || before === '\t')
            continue;
        if (!boundary(src[i + n]))
            continue;
        return true;
    }
    return false;
}
const stripEscapes = (s: string) => s.replace(/\\([*_\\])/g, '$1');
const OPEN: Array<[
    keyof Flags,
    string
]> = [
    ['bold', '**'],
    ['italic', '*'],
];
export function writeEmphasis(text: string, runs?: readonly ScriptRun[]): string {
    if (!runs?.length)
        return escapeEmphasis(text);
    let out = '';
    for (const r of runs) {
        const body = escapeEmphasis(r.text);
        if (!body)
            continue;
        const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(body)!;
        const [, lead, core, trail] = m;
        if (!core) {
            out += body;
            continue;
        }
        let wrapped = core;
        for (const [flag, d] of OPEN)
            if (r[flag])
                wrapped = d + wrapped + d;
        if (r.underline)
            wrapped = '_' + wrapped + '_';
        out += lead + wrapped + trail;
    }
    return out;
}
const escapeEmphasis = (s: string) => s.replace(/([*_\\])/g, '\\$1');
