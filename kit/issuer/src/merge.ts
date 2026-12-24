// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Two readings of the same prompt, joined: what either found (union) or only what both found (agreed).

import { NONE, SPOKEN_TOGETHER, UNSTATED, knownElements, readPages, readPassLines, subtypeOf, writePassLine, type PassLine, type PriorWorld } from './pass.ts';
import { wordsOf } from './hash.ts';
import type { ScriptBlock } from './blocks.ts';
export interface MergedReadings {
    answer: string;
    /** the lines of the joined answer that only one reading had */
    single: Set<string>;
    counts: {
        elementsInBoth: number;
        elementsInOne: number;
        recordsInBoth: number;
        recordsInOne: number;
    };
}
const RECORD = ['F', 'C', 'I', 'U', 'T', 'P', 'X'];
const thing = (kind: string | undefined): string => (subtypeOf(kind) || kind === 'thing' || kind === 'clothing' ? 'thing' : (kind ?? ''));
/** Words that open a thing's name without saying which thing it is: "his vest" and "the vest" name one vest. */
const OPENERS = new Set(['the', 'a', 'an', 'his', 'her', 'their', 'its', 'my', 'your', 'our', 'some']);
const nameWords = (name: string): string[] => {
    const w = wordsOf(name).split(' ').filter(Boolean);
    while (w.length > 1 && OPENERS.has(w[0]))
        w.shift();
    return w;
};
/** One name ends with the whole of the other: "lamp" and "brass storm lamp", "canvas boot" and "red canvas boot". */
const endsWith = (x: string[], y: string[]): boolean => {
    const [short, long] = x.length <= y.length ? [x, y] : [y, x];
    return short.length > 0 && short.join(' ') === long.slice(long.length - short.length).join(' ');
};
/** The paragraphs each element's own records cite. */
const citedBy = (lines: readonly PassLine[]): Map<string, Set<number>> => {
    const m = new Map<string, Set<number>>();
    for (const l of lines)
        if (RECORD.includes(l.type) && l.handle && l.at !== undefined)
            (m.get(l.handle) ?? m.set(l.handle, new Set()).get(l.handle)!).add(l.at);
    return m;
};
export function mergeReadings(blocks: readonly ScriptBlock[], answers: readonly string[], mode: 'union' | 'agreed' = 'union', prior: PriorWorld | null = null): MergedReadings {
    const counts = { elementsInBoth: 0, elementsInOne: 0, recordsInBoth: 0, recordsInOne: 0 };
    const read = readPages(blocks);
    const given = new Set([...read.speakers, ...read.headingPlaces, ...knownElements(prior)].map((x) => x.handle));
    const cueWords = new Map(read.speakers.map((p) => [wordsOf(p.name), p.handle] as const));
    const good = (text: string) => readPassLines(text).filter((l) => !l.malformed);
    let base = good(answers[0] ?? '');
    const once = new Set<PassLine>();
    for (const text of answers.slice(1)) {
        const next = good(text);
        const eA = base.filter((l) => l.type === 'E');
        const eB = next.filter((l) => l.type === 'E');
        const namesOf = (l: PassLine) => [l.name, ...l.also].filter((n): n is string => !!n).map(wordsOf);
        const to = new Map<string, string>();
        const taken = new Set(eA.map((l) => l.handle as string));
        const matched = new Set<string>();
        const citesA = citedBy(base);
        const citesB = citedBy(next);
        // ONE THING UNDER TWO NAMES: two readings that call one lamp "lamp"
        // and "brass storm lamp" gave it twice. A thing whose name ends with the whole of the other reading's name for a thing,
        // where both readings cite one paragraph for it, is that thing.
        const shareParagraph = (a: PassLine, l: PassLine) => [...(citesB.get(l.handle as string) ?? [])].some((n) => citesA.get(a.handle as string)?.has(n));
        const endsAlike = (a: PassLine, l: PassLine) => thing(l.word) === 'thing' && namesOf(a).some((x) => namesOf(l).some((y) => endsWith(nameWords(x), nameWords(y)))) && shareParagraph(a, l);
        for (const l of eB) {
            const h = l.handle as string;
            if (given.has(h)) {
                to.set(h, h);
                if (taken.has(h))
                    matched.add(h);
                continue;
            }
            const names = new Set(namesOf(l));
            const free = eA.filter((a) => !matched.has(a.handle as string) && thing(a.word) === thing(l.word));
            const same = free.find((a) => l.name && a.name && wordsOf(a.name) === wordsOf(l.name)) ?? free.find((a) => namesOf(a).some((n) => names.has(n))) ?? (l.word === 'place' ? free.find((a) => a.heads.some((x) => l.heads.includes(x))) : undefined) ?? free.find((a) => endsAlike(a, l));
            if (same) {
                to.set(h, same.handle as string);
                matched.add(same.handle as string);
                continue;
            }
            const cue = l.word === 'character' && l.name ? cueWords.get(wordsOf(l.name)) : undefined;
            if (cue && !SPOKEN_TOGETHER.has(wordsOf(l.name as string))) {
                to.set(h, cue);
                continue;
            }
            let fresh = h;
            while (taken.has(fresh) || given.has(fresh))
                fresh = `${fresh}b`;
            taken.add(fresh);
            to.set(h, fresh);
        }
        const map = (h: string | undefined): string | undefined => (h === undefined || h === NONE || h === UNSTATED ? h : (to.get(h) ?? h));
        const moved = next.map((l): PassLine => {
            const use = l.type === 'F' || l.type === 'C' ? ['worn_by', 'held_by', 'location'].includes(l.word ?? '') : false;
            return { ...l, handle: l.type === 'T' ? l.handle : map(l.handle), in: map(l.in), of: map(l.of), same: l.type === 'T' ? l.same : l.same.map((x) => map(x) as string), ...(use ? { to: map(l.to) } : {}) };
        });
        const own = (l: PassLine) => !given.has(l.handle as string);
        // A JOIN NEVER LOSES AN ITEM: say both readings list a rope, and
        // the second gives it the other names "rope sling" and "rope reel", which the first reading lists as things of
        // their own. Joined, the rope would take those names, the sling and the reel would be refused as named twice, and
        // their records would go with them. A name another element of the join holds is never added to an element; and an
        // element that is in one reading keeps only the other names no other element holds.
        const holders = new Map<string, Set<string>>();
        for (const l of [...eA, ...moved.filter((x) => x.type === 'E')]) for (const n of namesOf(l)) holders.set(n, (holders.get(n) ?? new Set()).add(l.handle as string));
        const heldElsewhere = (n: string, handle: string) => [...(holders.get(wordsOf(n)) ?? [])].some((x) => x !== handle);
        const elements: PassLine[] = [];
        const headsTaken = new Set(eA.flatMap((l) => l.heads));
        for (const a of eA) {
            const b = moved.find((l) => l.type === 'E' && l.handle === a.handle);
            if (own(a))
                counts[b ? 'elementsInBoth' : 'elementsInOne']++;
            if (!b && mode === 'agreed' && own(a) && !a.heads.length)
                continue;
            if (!b) {
                elements.push(a);
                continue;
            }
            const have = new Set(namesOf(a));
            const also = [...a.also, ...[b.name, ...b.also].filter((n): n is string => !!n && !have.has(wordsOf(n)) && !heldElsewhere(n, a.handle as string) && (have.add(wordsOf(n)), true))];
            const heads = [...a.heads, ...b.heads.filter((h) => !headsTaken.has(h) && (headsTaken.add(h), true))];
            elements.push({ ...a, name: a.name, also, heads, same: [...new Set([...a.same, ...b.same])], in: a.in ?? b.in, was: a.was ?? b.was, count: a.count ?? b.count });
        }
        for (const b of moved.filter((l) => l.type === 'E' && !eA.some((a) => a.handle === l.handle))) {
            if (own(b))
                counts.elementsInOne++;
            const heads = b.heads.filter((h) => !headsTaken.has(h) && (headsTaken.add(h), true));
            if (mode === 'agreed' && own(b) && !heads.length)
                continue;
            elements.push({ ...b, heads, also: b.also.filter((n) => !heldElsewhere(n, b.handle as string)) });
        }
        const kept = new Set(elements.map((l) => l.handle as string));
        const known = (h: string | undefined) => !h || h === NONE || h === UNSTATED || given.has(h) || h === 'WORLD' || kept.has(h);
        const scene = (l: PassLine): number => (l.at && l.at <= blocks.length ? read.sceneOfBlock[l.at - 1] : -1);
        const same = (a: PassLine, b: PassLine): boolean => {
            if (a.handle !== b.handle)
                return false;
            if (a.type === 'T' || b.type === 'T')
                return a.type === b.type;
            if (a.type === 'X' || a.type === 'U')
                return a.type === b.type && a.at === b.at;
            if (a.type === 'P' || b.type === 'P')
                return a.type === b.type && scene(a) === scene(b) && a.how === b.how;
            if (a.word !== b.word || scene(a) !== scene(b))
                return false;
            if (b.type === 'U' || b.type === 'X')
                return false;
            if (a.val !== undefined && b.val !== undefined) {
                const [x, y] = [` ${wordsOf(a.val)} `, ` ${wordsOf(b.val)} `];
                return x.includes(y) || y.includes(x);
            }
            const set = (s: string | undefined) => (s ?? '').split('+').sort().join('+');
            return set(a.to) === set(b.to) && set(a.off) === set(b.off);
        };
        // CITE FIRST: two condition lines about one element that cite one
        // paragraph are one record, whatever condition words each gave. The record carries every condition either
        // reading added or ended there, a change when either wrote one, and is listed to confirm when they differ.
        const condition = (l: PassLine) => l.word === 'condition' && (l.type === 'F' || l.type === 'C' || l.type === 'I');
        const citeFirst = (a: PassLine, b: PassLine) => condition(a) && condition(b) && a.handle === b.handle && a.at !== undefined && a.at === b.at;
        // ONE CHANGE, TWO PARAGRAPHS: "Tomas becomes dead" and "Tomas becomes
        // dead+injured" in one scene are one change, cited a line apart. Two changes of condition on one element in one
        // scene, where every condition one adds is among the other's, are joined as above.
        const conditions = (l: PassLine) => new Set(words(l.to));
        const within = (x: Set<string>, y: Set<string>) => x.size > 0 && [...x].every((c) => y.has(c));
        const oneChange = (a: PassLine, b: PassLine) => condition(a) && condition(b) && a.type === 'C' && b.type === 'C' && a.handle === b.handle && scene(a) >= 0 && scene(a) === scene(b) && (within(conditions(a), conditions(b)) || within(conditions(b), conditions(a)));
        const words = (s: string | undefined) => (s ?? '').split('+').filter(Boolean);
        const joined = (a: PassLine, b: PassLine): { line: PassLine; differ: boolean } => {
            const to = [...new Set([...words(a.to), ...words(b.to)])];
            const off = [...new Set([...words(a.off), ...words(b.off)])].filter((c) => !to.includes(c));
            const type = a.type === 'C' || b.type === 'C' ? 'C' : a.type === 'F' || b.type === 'F' ? 'F' : 'I';
            const differ = a.type !== b.type || same(a, b) === false;
            const pick = a.type === type ? a : b;
            return { line: { ...pick, type, to: to.length ? to.join('+') : undefined, off: type === 'C' && off.length ? off.join('+') : undefined }, differ };
        };
        const mine = base.filter((l) => RECORD.includes(l.type));
        const theirs = moved.filter((l) => RECORD.includes(l.type));
        const used = new Set<PassLine>();
        const records: PassLine[] = [];
        for (const a of mine) {
            let b = theirs.find((l) => !used.has(l) && same(a, l));
            let line = a;
            if (!b) {
                b = theirs.find((l) => !used.has(l) && citeFirst(a, l)) ?? theirs.find((l) => !used.has(l) && oneChange(a, l));
                if (b) {
                    const j = joined(a, b);
                    line = j.line;
                    if (j.differ) {
                        used.add(b);
                        once.delete(a);
                        once.add(line);
                        counts.recordsInOne++;
                        records.push(line);
                        continue;
                    }
                }
            }
            if (b)
                used.add(b);
            if (b)
                once.delete(a);
            else
                once.add(a);
            counts[b ? 'recordsInBoth' : 'recordsInOne']++;
            if (b || mode === 'union')
                records.push(line);
        }
        for (const b of theirs) {
            if (used.has(b) || mine.some((a) => same(a, b)))
                continue;
            counts.recordsInOne++;
            once.add(b);
            if (mode === 'union')
                records.push(b);
        }
        const fine = records.filter((l) => l.type === 'T' || (known(l.handle) && known(l.of) && (!['worn_by', 'held_by', 'location'].includes(l.word ?? '') || known(l.to))));
        fine.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
        base = [...elements.map((l) => (known(l.in) ? l : { ...l, in: undefined })), ...fine];
    }
    return { answer: base.map(writePassLine).join('\n'), single: new Set(base.filter((l) => once.has(l)).map(writePassLine)), counts };
}
