// Reading a script in sections: a few scenes a reading, the elements found so far carried forward.
//
// A whole feature in one reading is a long answer, and a long answer can be cut off at the model's length limit. Read
// in sections, each reading sees about twenty to thirty scenes and the elements already listed from the sections
// before, under k handles, as the reading of a later version does (buildAtlasPassPrompt). The answers are then joined
// into one answer for the whole script, which finish reads as it reads any answer. Paragraph numbers, scene numbers and
// the c and h handles are the whole script's in every section, so they need no change. Only the handles a reading
// makes up, and the k handles, are rewritten, to one handle a thing for the whole script (e1, e2, ...).

import type { ScriptBlock } from './blocks.ts';
import { NONE, buildAtlasPassPrompt, readPages, readPassLines, writePassLine, type AtlasPassMeta, type PassLine, type PriorWorld } from './pass.ts';

/** The scene numbers (from 0) of each section, in order. Paragraphs before the first scene go with the first section. */
export function sectionsOf(blocks: readonly ScriptBlock[], size = 25): number[][] {
    const count = readPages(blocks).starts.length;
    const parts = Math.max(1, Math.round(count / size));
    const out: number[][] = [];
    for (let p = 0; p < parts; p++) {
        const from = Math.round((p * count) / parts), to = Math.round(((p + 1) * count) / parts);
        out.push([...(p === 0 ? [-1] : []), ...Array.from({ length: to - from }, (_, k) => from + k)]);
    }
    return out;
}

interface Thing {
    kind: string;
    name?: string;
    also: string[];
    heads: string[];
    same: string[];
    in?: string;
    was?: string;
    count?: number;
}

const SPEAKER = /^c\d+$/, KNOWN = /^k\d+$/, HEAD = /^h\d+$/;
const USES = new Set(['worn_by', 'held_by', 'location']);

/** Carries what the sections found from one section to the next, and joins their answers. */
export class SectionReading {
    private things: Thing[] = [];
    private speakers = new Map<string, Thing>();
    private lines: PassLine[] = [];
    private headsUsed = new Set<string>();
    readonly sections: number[][];
    private blocks: readonly ScriptBlock[];
    private meta: Omit<AtlasPassMeta, 'scenes' | 'prior' | 'section' | 'headsOnRecord'>;

    constructor(blocks: readonly ScriptBlock[], meta: Omit<AtlasPassMeta, 'scenes' | 'prior' | 'section' | 'headsOnRecord'>, size = 25) {
        this.blocks = blocks;
        this.meta = meta;
        this.sections = sectionsOf(blocks, size);
    }

    /** The prompt for section `part` (from 0). Call after the answers of every section before it are added. */
    prompt(part: number): string {
        const prior: PriorWorld = { world: { elements: this.things.map((t, i) => ({ id: `e${i + 1}`, kind: t.kind, names: [t.name ?? '', ...t.also].filter(Boolean) })) } };
        return buildAtlasPassPrompt(this.blocks, { ...this.meta, scenes: this.sections[part], prior, section: { part: part + 1, of: this.sections.length }, headsOnRecord: this.headsUsed });
    }

    /** Adds one section's answer. Lines that do not parse are kept as they are, for finish to report. */
    add(answer: string): void {
        const read = readPassLines(answer);
        const local = new Map<string, string>(); // a handle this reading made up, or a k handle -> e handle
        for (let i = 1; i <= this.things.length; i++) local.set(`k${i}`, `e${i}`); // every element on record, used with or without an E line
        const handleOf = (h: string | undefined): string | undefined => (h === undefined ? h : local.get(h) ?? h);
        for (const l of read) {
            if (l.type !== 'E' || l.malformed || !l.handle) continue;
            if (SPEAKER.test(l.handle)) continue;
            if (!local.has(l.handle)) {
                this.things.push({ kind: l.word ?? '', also: [], heads: [], same: [] });
                local.set(l.handle, `e${this.things.length}`);
            }
        }
        for (const l of read) {
            if (l.malformed) {
                this.lines.push(l);
                continue;
            }
            if (l.type === 'E') {
                const t = l.handle && SPEAKER.test(l.handle) ? this.speaker(l.handle) : this.things[Number(handleOf(l.handle)!.slice(1)) - 1];
                if (!t) continue;
                if (l.name !== undefined && t.name === undefined) t.name = l.name;
                for (const a of l.also) if (!t.also.includes(a) && a !== t.name) t.also.push(a);
                for (const h of l.heads) if (HEAD.test(h) && !this.headsUsed.has(h)) (t.heads.push(h), this.headsUsed.add(h));
                for (const c of l.same) if (!t.same.includes(c)) t.same.push(c);
                if (l.in !== undefined && t.in === undefined) t.in = handleOf(l.in);
                if (l.count !== undefined && t.count === undefined) t.count = l.count;
                if (l.was !== undefined && t.was === undefined && !KNOWN.test(l.was)) t.was = l.was;
                continue;
            }
            const out: PassLine = { ...l, also: [...l.also], heads: [...l.heads], same: [...l.same] };
            if (l.type !== 'T') out.handle = handleOf(l.handle);
            if (l.of !== undefined) out.of = handleOf(l.of);
            if (l.to !== undefined && l.to !== NONE && l.word && USES.has(l.word)) out.to = handleOf(l.to);
            this.lines.push(out);
        }
    }

    private speaker(c: string): Thing {
        let t = this.speakers.get(c);
        if (!t) this.speakers.set(c, (t = { kind: 'character', also: [], heads: [], same: [] }));
        return t;
    }

    /** The joined answer for the whole script: every E line first, then the other lines in page order. */
    answer(): string {
        const e = (kind: string, handle: string, t: Thing): string =>
            writePassLine({ n: 0, type: 'E', raw: '', word: kind, handle, ...(t.name !== undefined ? { name: t.name } : {}), also: t.also, heads: t.heads, same: t.same, ...(t.in !== undefined ? { in: t.in } : {}), ...(t.was !== undefined ? { was: t.was } : {}), ...(t.count !== undefined ? { count: t.count } : {}) });
        const out = [
            ...[...this.speakers].filter(([, t]) => t.also.length || t.same.length || t.was !== undefined).map(([c, t]) => e('character', c, t)),
            ...this.things.map((t, i) => e(t.kind, `e${i + 1}`, t)),
            ...this.lines.map((l) => (l.malformed ? l.raw : writePassLine(l))),
        ];
        return out.join('\n') + '\n';
    }
}
