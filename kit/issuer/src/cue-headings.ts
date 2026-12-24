// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Lines in capitals that are headings of a page (ACT ONE, COLD OPEN) and not people.

import { END_OF_SECTION, TAG_LINE, isStructureHeading } from './title-cards.ts';
export interface LineLike {
    kind: string;
    text: string;
}
export interface HeadingReading {
    headings: Set<number>;
    bodies: Set<number>;
}
export const PROSE_WORDS = 25;
const EXCHANGE_SPAN = 3;
const SPEAKING = /\b(?:i|i'm|i'll|i've|i'd|me|my|mine|myself|we|we're|we'll|we've|we'd|us|our|ours|ourselves|you|you're|you'll|you've|you'd|your|yours|yourself|yourselves)\b/i;
const wordsIn = (t: string): number => (t.trim() ? t.trim().split(/\s+/).length : 0);
export function soundsSpoken(text: string): boolean {
    const plain = (text ?? '').replace(/[‘’]/g, "'").replace(/"[^"]*"|“[^”]*”/g, ' ');
    return SPEAKING.test(plain);
}
export const readsAsProse = (text: string): boolean => wordsIn(text) >= PROSE_WORDS && !soundsSpoken(text);
const EXTENSION = /\s*\(([^()]*)\)\s*$/;
const CARET = /\s*\^\s*$/;
const nameOf = (text: string): string => (text ?? '').trim().replace(CARET, '').replace(EXTENSION, '').replace(/\s+/g, ' ').trim().toUpperCase();
const hasExtension = (text: string): boolean => EXTENSION.test((text ?? '').trim().replace(CARET, ''));
type Verdict = 'structure' | 'prose' | 'spoken' | 'quiet';
interface Unit {
    name: string;
    verdict: Verdict;
    surelyCue: boolean;
    after: LineLike | undefined;
    end: number;
}
function unitAt(lines: readonly LineLike[], i: number): Unit {
    const name = nameOf(lines[i].text);
    let j = i + 1;
    const said: string[] = [];
    let paren = false;
    while (j < lines.length && (lines[j].kind === 'dialogue' || lines[j].kind === 'parenthetical')) {
        if (lines[j].kind === 'dialogue')
            said.push(lines[j].text);
        else if (lines[j].text.replace(/[()\s]/g, ''))
            paren = true;
        j++;
    }
    let k = j;
    while (k < lines.length && !lines[k].text.trim())
        k++;
    const spoken = said.join(' ').trim();
    const verdict: Verdict = isStructureHeading(lines[i].text) ? 'structure' : !spoken ? 'quiet' : readsAsProse(spoken) ? 'prose' : 'spoken';
    return { name, verdict, surelyCue: hasExtension(lines[i].text) || paren, after: lines[k], end: j - 1 };
}
type Stretch = 'open' | 'scene' | 'prose';
function walk(lines: readonly LineLike[], upTo = lines.length): {
    reading: HeadingReading;
    stretch: Stretch;
    closed: boolean;
} {
    const headings = new Set<number>();
    const bodies = new Set<number>();
    const units = new Map<number, Unit>();
    const unit = (i: number): Unit => {
        let u = units.get(i);
        if (!u)
            units.set(i, (u = unitAt(lines, i)));
        return u;
    };
    const speakers = new Set<string>();
    for (let i = 0; i < lines.length; i++)
        if (lines[i].kind === 'character' && unit(i).verdict === 'spoken')
            speakers.add(unit(i).name);
    let stretch: Stretch = 'open';
    let closed = false;
    const exchange = (i: number): boolean => {
        const name = unit(i).name;
        let seen = 0;
        for (let k = i + 1; k < lines.length && seen < EXCHANGE_SPAN; k++) {
            if (lines[k].kind === 'scene')
                return false;
            if (lines[k].kind !== 'character')
                continue;
            const u = unit(k);
            if (u.verdict === 'structure' || u.verdict === 'prose')
                return false;
            if (u.name === name)
                return true;
            seen++;
        }
        return false;
    };
    const heading = (i: number) => {
        headings.add(i);
        for (let k = i + 1; k <= unit(i).end; k++)
            bodies.add(k);
        stretch = 'prose';
    };
    for (let i = 0; i < upTo; i++) {
        const line = lines[i];
        if (line.kind === 'scene') {
            stretch = 'scene';
            closed = false;
            continue;
        }
        if (line.kind !== 'character') {
            const text = line.text.trim();
            if (!text)
                continue;
            if (isStructureHeading(text)) {
                stretch = 'prose';
                closed = END_OF_SECTION.test(text);
            }
            else if (line.kind === 'action' && stretch === 'open' && readsAsProse(text))
                stretch = 'prose';
            continue;
        }
        const u = unit(i);
        if (u.verdict === 'structure') {
            closed = END_OF_SECTION.test(u.name);
            heading(i);
            continue;
        }
        if (TAG_LINE.test(u.name) && !u.surelyCue) {
            if (closed || (u.verdict === 'quiet' && u.after && (u.after.kind === 'scene' || u.after.kind === 'action'))) {
                heading(i);
                continue;
            }
        }
        if (u.surelyCue) {
            stretch = 'scene';
            continue;
        }
        if (stretch === 'scene') {
            const above = (() => {
                for (let k = i - 1; k >= 0; k--)
                    if (lines[k].text.trim())
                        return lines[k];
                return undefined;
            })();
            const midExchange = above?.kind === 'dialogue' || above?.kind === 'parenthetical';
            if (u.verdict === 'prose' && !midExchange && !speakers.has(u.name))
                heading(i);
            continue;
        }
        if (stretch === 'open') {
            if (u.verdict === 'prose' || (u.verdict === 'quiet' && u.after?.kind === 'action' && readsAsProse(u.after.text)))
                heading(i);
            else if (u.verdict === 'quiet' && u.after?.kind === 'scene')
                heading(i);
            else
                stretch = 'scene';
            continue;
        }
        if (u.verdict === 'spoken' && exchange(i))
            stretch = 'scene';
        else
            heading(i);
    }
    return { reading: { headings, bodies }, stretch, closed };
}
export function readHeadings(lines: readonly LineLike[]): HeadingReading {
    return walk(lines).reading;
}
export function cueStandsAt(lines: readonly LineLike[], at: number): boolean {
    const text = lines[at]?.text ?? '';
    if (isStructureHeading(text))
        return false;
    const { stretch, closed } = walk(lines, at);
    if (TAG_LINE.test(nameOf(text)) && closed)
        return false;
    return stretch !== 'prose';
}
