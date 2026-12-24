// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The parent rule of section 3.6: which scene of the parent each scene is, which did not change, and which to read.

import { randomBytes } from 'node:crypto';
import type { Atlas, AtlasScene, MapState } from './atlas.ts';
import { blockKindOf, blockPrint, scenePrint, wordsOf } from './hash.ts';
import { readPages, type PriorWorld } from './pass.ts';
import type { ScriptBlock } from './blocks.ts';
export const wholeAtlas = (prior: PriorWorld | Atlas | null | undefined): Atlas | null => (prior && Array.isArray((prior as Atlas).world?.scenes) ? (prior as Atlas) : null);
export interface ReadingPlan {
    sceneIds: string[];
    parentScene: Array<AtlasScene | null>;
    unchanged: boolean[];
    toRead: number[];
    headsOnRecord: Map<string, string>;
    scenes: Record<string, string>;
}
function likeness(a: readonly string[], b: readonly string[]): number {
    const left = new Map<string, number>();
    for (const x of a.slice(1))
        left.set(x, (left.get(x) ?? 0) + 1);
    let shared = 0;
    for (const x of b.slice(1)) {
        const n = left.get(x) ?? 0;
        if (n) {
            shared++;
            left.set(x, n - 1);
        }
    }
    const all = a.length - 1 + (b.length - 1);
    return all ? (2 * shared) / all : 0;
}
const SAME_SCENE = 0.5;
export function planReading(blocks: readonly ScriptBlock[], parent: Atlas | null, salt: string, table: Readonly<Record<string, string>>, saltKept = true): ReadingPlan {
    const read = readPages(blocks);
    const ends = read.starts.map((_, k) => (k + 1 < read.starts.length ? read.starts[k + 1] : blocks.length));
    const words = blocks.map((b) => wordsOf(b.text));
    const own = read.starts.map((s, k) => {
        const list: string[] = [];
        for (let i = s; i < ends[k]; i++)
            if (words[i])
                list.push(blockPrint(blockKindOf(blocks[i]), blocks[i].text, salt));
        return list;
    });
    const keys = read.starts.map((s, k) => {
        const origin = (blocks[s] as ScriptBlock & {
            origin?: {
                id?: string;
            };
        }).origin?.id;
        return origin ? `file:${origin}` : `heading:${words[s]}#${read.starts.slice(0, k).filter((t) => words[t] === words[s]).length + 1}`;
    });
    const parentScene = new Array<AtlasScene | null>(read.starts.length).fill(null);
    const unchanged = new Array<boolean>(read.starts.length).fill(false);
    const left = new Set(parent?.world.scenes ?? []);
    const take = (k: number, s: AtlasScene, same: boolean) => {
        parentScene[k] = s;
        unchanged[k] = same;
        left.delete(s);
    };
    // 5.12: a scene the file says is omitted keeps the identifier of the scene that had its number
    if (parent)
        read.starts.forEach((st, k) => {
            const b = blocks[st];
            if (!b.omitted || !b.number)
                return;
            const s = [...left].find((x) => x.scene_number === b.number);
            if (s) {
                parentScene[k] = s;
                left.delete(s);
            }
        });
    if (parent && saltKept) {
        const prints = own.map(scenePrint);
        for (const byTable of [true, false]) {
            prints.forEach((h, k) => {
                if (parentScene[k])
                    return;
                const s = [...left].find((x) => x.hash === h && (!byTable || x.id === table[keys[k]]));
                if (s)
                    take(k, s, true);
            });
        }
        const pairs: Array<{
            k: number;
            s: AtlasScene;
            n: number;
        }> = [];
        own.forEach((blocksOf, k) => {
            if (parentScene[k])
                return;
            for (const s of left) {
                const n = likeness(blocksOf, s.blocks);
                if (n >= SAME_SCENE)
                    pairs.push({ k, s, n });
            }
        });
        pairs.sort((a, b) => b.n - a.n || Math.abs(a.k + 1 - a.s.told_order) - Math.abs(b.k + 1 - b.s.told_order) || a.k - b.k);
        for (const p of pairs)
            if (!parentScene[p.k] && left.has(p.s))
                take(p.k, p.s, false);
        own.forEach((_, k) => {
            if (parentScene[k])
                return;
            const s = [...left].find((x) => x.id === table[keys[k]]);
            if (s)
                take(k, s, false);
        });
        own.forEach((blocksOf, k) => {
            if (parentScene[k])
                return;
            const before = k ? parentScene[k - 1]?.told_order : 0;
            const s = [...left].find((x) => x.blocks[0] === blocksOf[0] && before !== undefined && x.told_order === before + 1);
            if (s)
                take(k, s, false);
        });
    }
    else if (parent) {
        const nameOf = new Map(parent.world.elements.map((e) => [e.id, e.names.map(wordsOf)] as const));
        read.headings.forEach((h, k) => {
            const s = [...left].find((x) => (x.heading.setting ?? '') === (h.setting ?? '') && wordsOf(x.heading.time ?? '') === wordsOf(h.time ?? '') && (x.heading.place ? (nameOf.get(x.heading.place) ?? []).includes(wordsOf(h.place)) : !wordsOf(h.place)));
            if (s)
                take(k, s, false);
        });
    }
    const used = new Set((parent?.world.scenes ?? []).map((s) => s.id));
    const given = new Set(parentScene.filter((s): s is AtlasScene => !!s).map((s) => s.id));
    const taken = new Set([...Object.values(table), ...used]);
    const sceneIds = keys.map((key, k) => {
        const was = parentScene[k];
        if (was)
            return was.id;
        const own = table[key];
        if (own && !given.has(own) && !used.has(own)) {
            given.add(own);
            return own;
        }
        let id = '';
        do
            id = `scene:${randomBytes(4).toString('hex')}`;
        while (taken.has(id));
        taken.add(id);
        given.add(id);
        return id;
    });
    const now = new Set(sceneIds);
    const scenes = Object.fromEntries(Object.entries(table).filter(([, id]) => !now.has(id)));
    keys.forEach((key, k) => (scenes[key] = sceneIds[k]));
    const headsOnRecord = new Map<string, string>();
    read.headOfScene.forEach((h, k) => {
        const place = unchanged[k] ? parentScene[k]?.heading.place : undefined;
        if (h && place && !headsOnRecord.has(h))
            headsOnRecord.set(h, place);
    });
    return { sceneIds, parentScene, unchanged, toRead: unchanged.map((same, k) => (same || blocks[read.starts[k]].omitted ? -1 : k)).filter((k) => k >= 0), headsOnRecord, scenes };
}
export function stateFor(parent: Atlas | null, own: MapState | null, fresh: () => MapState, parentSalt?: string | null): {
    state: MapState;
    saltKept: boolean;
} {
    if (own && (!parent || parent.id === own.atlas))
        return { state: own, saltKept: true };
    const state = own ?? fresh();
    if (parentSalt)
        return { state: { ...state, salt: parentSalt }, saltKept: true };
    return { state, saltKept: !parent };
}
