// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The Atlas, built from the pages and the reading's answer; and the issuer's check of every string in it against
// the pages, by a second route.

import { randomBytes, randomUUID } from 'node:crypto';
import { ATLAS_ATTRIBUTES_VERSION, BLOOD_ON, CONDITIONS, DESCRIPTION_ATTRIBUTES, ELEMENT_ATTRIBUTES, NONE, OUTFIT, PASSING_CONDITIONS, PASS_KINDS, PERSON_CONDITIONS, PRESENCE, REPLACES, UNSTATED, USE_ATTRIBUTES, WORLD_ATTRIBUTES, WORLD_NAME, kindNow, knownElements, namesNobody, readPages, readPassLines, subtypeOf, writePassLine, type CharacterSeed, type Condition, type KnownElement, type PassLine, type PriorWorld, type ThingSubtype, } from './pass.ts';
import type { ScriptBlock, PagesState } from './blocks.ts';
import { FINGERPRINT_RECIPE, blockKindOf, blockPrint, documentPrint, scenePrint, wordsOf } from './hash.ts';
import { countUnits, type UnitKind } from './units.ts';
import { planReading, wholeAtlas } from './lineage.ts';
import { estimateEighths } from './source.ts';
export { blockKindOf, blockPrint, scenePrint, wordsOf, type BlockKind } from './hash.ts';
export interface MapState {
    atlas: string;
    salt: string;
    version: number;
    scenes: Record<string, string>;
    elements: Record<string, string>;
    variants?: Record<string, Record<string, number>>;
}
export function newMapState(): MapState {
    return { atlas: `urn:uuid:${randomUUID()}`, salt: randomBytes(32).toString('hex'), version: 0, scenes: {}, elements: {}, variants: {} };
}
export { readHeading, type HeadingParts } from './pass.ts';
export interface Citation {
    scene: string;
    line: number;
    quote?: string;
    /** in an Atlas without quotes (5.2): the first and the last unit of the quote among the block's words, from 1 */
    words?: [number, number];
    /** what the span counts when it is not words: `letters` or `mixed` (units.ts) */
    unit?: UnitKind;
}
export type Value = string | string[];
export interface Issuer {
    id: string;
    name?: string;
    envoy: string;
    /** false when the Atlas is made without the writer taking part, as an example made from a released film is (3.5) */
    with_writer?: false;
}
export interface AtlasFact {
    id: string;
    attribute: string;
    value: Value;
    of?: string;
    grade: 'stated' | 'implied' | 'declared';
    confirmed?: boolean;
    cite: Citation;
    by: 'script' | 'writer' | (string & {});
    /** kept from the version before in a scene that was read again, where the new reading did not find it again:
     *  its words still stand in the scene, and the writer may confirm it */
    carried?: true;
}
export interface AtlasVariant {
    id: string;
    condition: string[];
    from?: string;
    since?: string;
    scenes: string[];
}
export type MadeBy = 'rules' | 'person' | 'model' | 'mix';
export interface Renamed {
    from: string;
    /** the Atlas version in which the name changed */
    atlas: string;
    atlas_version: string;
    /** a role, and never a person */
    confirmed_by: 'writer' | 'production';
}
export interface AtlasElement {
    id: string;
    kind: 'character' | 'place' | 'thing' | 'clothing' | 'group' | 'action' | 'sound' | 'event' | 'world-rule';
    subtype?: ThingSubtype;
    names: string[];
    /** it turns or affects a main storyline, defines a lead or supporting character, or defines their world (5.1) */
    essential?: true;
    essential_by?: 'rules' | 'person' | 'model';
    /** it stands for a kind, not for one person or thing */
    is_kind?: true;
    /** the group or the kinds it is one of */
    member_of?: string[];
    /** how many are in a group, where the pages give a number */
    count?: number;
    /** a different person in each scene */
    one_per_scene?: true;
    /** who recorded it, where that was the writer and not a reading (5.1) */
    by?: 'writer';
    /** earlier names that the writer or the production confirmed are the same element (5.1) */
    renamed?: Renamed[];
    within?: string;
    facts: AtlasFact[];
    variants?: AtlasVariant[];
    status?: 'retired';
    merged_into?: string;
    split_from?: string;
}
export interface AtlasAppearance {
    element: string;
    presence?: Array<(typeof PRESENCE)[number]>;
    variants?: string[];
    worn_by?: string[];
    held_by?: string[];
    location?: string[];
    carried?: true;
}
export interface AtlasScene {
    id: string;
    told_order: number;
    heading: {
        setting?: 'INT' | 'EXT' | 'INT/EXT';
        place?: string;
        time?: string;
    };
    moment: string;
    when?: {
        relation: 'before' | 'after' | 'same';
        of: string;
        grade: 'stated' | 'implied';
        confirmed?: boolean;
        cite: Citation;
        by: 'script' | (string & {});
    };
    hash: string;
    blocks: string[];
    elements: AtlasAppearance[];
    /** the scene's number as printed (5.12) */
    scene_number?: string;
    /** the file says the scene is omitted; last_live names the last version in which it was live, when one held it */
    omitted?: { last_live?: string };
    /** the revision set in which the scene last changed */
    revision?: string;
    /** the label of the page the scene starts on, and the one it ends on when the file says */
    pages?: { from: string; to?: string };
    length?: { eighths: number; by: 'file' | 'layout' | 'lines' };
    /** `unit` is there when the count is not all words: `letters` or `mixed` (units.ts) */
    word_count?: { action: number; dialogue: number; unit?: UnitKind };
    block_revisions?: Array<string | null>;
}
const NUMBER_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
/** What a heading adds to a vehicle's name to say what it is doing, as wordsOf() writes it. */
const IN_MOTION = /(?<=\S)(?: (?:moving|driving|traveling|travelling|parked|stationary))+$/;
export interface AtlasChange {
    id: string;
    element: string;
    attribute: string;
    prior: Value;
    result: Value;
    at: string;
    origin: string;
    /** the action or event in that scene that causes it (5.7). The issuer records none; it keeps one the parent has. */
    cause?: string;
    evidence: Citation;
    verification: 'script';
    /** the element comes into the scene already in the new state: no earlier line of the scene shows it (5.7, 5.11) */
    enters?: true;
    /** kept from the version before in a scene that was read again; see AtlasFact.carried */
    carried?: true;
}
export interface RejectedRecord {
    element?: string;
    attribute: string;
    value?: Value;
    off?: string[];
}
export interface AtlasCorrection {
    op: 'retire' | 'merge' | 'split' | 'kind' | 'drop' | 'add';
    target: string;
    into?: string;
    new?: string;
    reason: 'not_in_script' | 'same_thing' | 'two_things' | 'wrong_kind' | 'not_stated' | 'missing' | 'rejected';
    cite?: Citation & {
        block?: string;
    };
    by: string;
    record?: RejectedRecord;
}
export interface AtlasParent {
    id: string;
    version: string;
    fingerprint: string;
    salt: 'kept' | 'new';
}
export interface Atlas {
    arclive: '0.2.0';
    document: 'atlas';
    id: string;
    version: string;
    issuer?: {
        id: string;
        name?: string;
        with_writer?: false;
    };
    parent?: AtlasParent;
    corrections?: AtlasCorrection[];
    /** by-block: the Atlas carries no quotes, and each citation carries the span of its words (5.3) */
    citations?: 'by-block';
    proof?: {
        authorship: Array<Record<string, unknown>>;
    };
    work: {
        title: string;
        kind: string;
        language: string;
        /** how far the Atlas goes (3.5) */
        depth?: 'pages' | 'inventory' | 'states';
        /** what made each part, by kind of method; `essential` is there when the whole list was gone through for it (3.5, 5.1) */
        made?: Partial<Record<'scenes' | 'elements' | 'appearances' | 'states' | 'essential', MadeBy>>;
        script: {
            hash: string;
            /** the fingerprint recipe the hashes were made by (3.4) */
            recipe: number;
            draft?: string;
            /** the state of the pages, as the source file states it (5.12) */
            pages_state?: PagesState;
        };
    };
    world: {
        attribute_list: string;
        elements: AtlasElement[];
        scenes: AtlasScene[];
        moments: Array<{
            id: string;
            story_order: number;
        }>;
        changes: AtlasChange[];
    };
}
export interface Dropped {
    what: string;
    why: string;
}
export interface ExportInput {
    title: string;
    kind: 'feature' | 'short' | 'series' | 'micro-series' | 'episode' | 'other';
    language: string;
    /** the draft's label, as the writer gives it: 2, or "Blue revision" */
    draft: number | string | null;
    blocks: readonly ScriptBlock[];
    answer: string;
    issuer: Issuer;
    state: MapState;
    prior?: PriorWorld | Atlas | null;
    saltKept?: boolean;
    /** the parent's document fingerprint as it was handed over, when the copy given here had its quotes put back (5.2) */
    priorPrint?: string;
    rejections?: readonly string[];
    people?: readonly CharacterSeed[];
    additions?: readonly PassLine[];
    /** the state of the pages, as the source file states it (5.12) */
    pagesState?: PagesState | null;
}
export interface ExportResult {
    atlas: Atlas;
    state: MapState;
    dropped: Dropped[];
    notes: string[];
    /** each condition the reading stated, with the line of the reading it came from, for the writer to confirm */
    conditionRecords: Array<{
        id: string;
        element: string;
        line: string;
    }>;
    unlisted: Array<{
        element: string;
        scene: number;
        quote: string;
    }>;
    tally: {
        passLines: number;
        kept: number;
        amended: number;
        movedCitations: number;
        headingPlaces: number;
        headingPlacesMerged: number;
        headingPlacesLeftAlone: number;
        presentByName: number;
        presentByCue: number;
        presentByRecord: number;
        presentByP: number;
        presentByUse: number;
        heardOrPictured: number;
        struckByX: number;
        idsKept: number;
        idsKeptByName: number;
        idsNew: number;
        idsCarried: number;
        knownGone: number;
        scenesUnchanged: number;
        recordsCarried: number;
        rejected: number;
        implied: number;
        storyOrderStated: number;
        storyOrderProposed: number;
        passingEnded: number;
        passingHeldAtContinuous: number;
    };
}
const holds = (paragraphWords: string, quoteWords: string): boolean => !!quoteWords && ` ${paragraphWords} `.includes(` ${quoteWords} `);
const MAX_RUN = 3;
const NEAR = 4;
interface Working {
    el: AtlasElement;
    condition: string[];
    worn_by?: string;
    /** the paragraph that last put it on or took it off */
    wornAt?: number;
    /** the last stretch of story time in which the pages put it on the wearer */
    wornIn?: number;
    held_by?: string;
    location?: string;
    lastCondition?: string;
}
type Use = (typeof USE_ATTRIBUTES)[number];
interface Snapshot {
    condition: string[];
    worn_by?: string;
    held_by?: string;
    location?: string;
    last?: string;
}
const UNCHANGED = 'the scene did not change, so its records are carried from the Atlas before';
const REJECTED = 'the writer took this out, and the line it came from is still in the script';
function searchWords(text: string): {
    w: string[];
    quoted: boolean[];
} {
    const w: string[] = [];
    const quoted: boolean[] = [];
    let inside = false;
    const take = (part: string) => {
        for (const x of wordsOf(part.replace(/(s)['\u2019](?=\s+\p{L})/giu, '$1 s ')).split(' ')) {
            if (!x)
                continue;
            w.push(x);
            quoted.push(inside);
        }
    };
    let from = 0;
    for (const m of text.matchAll(/["\u201C\u201D]/g)) {
        const i = m.index;
        if (!inside && (m[0] === '\u201D' || /[0-9]/.test(text[i - 1] ?? '')))
            continue;
        take(text.slice(from, i));
        from = i + 1;
        inside = m[0] === '\u201C' ? true : !inside;
    }
    take(text.slice(from));
    return { w, quoted };
}
export function exportAtlas(input: ExportInput): ExportResult {
    const { blocks } = input;
    const PASS_ENVOY = input.issuer.envoy;
    const state: MapState = {
        ...input.state,
        scenes: { ...input.state.scenes },
        elements: { ...input.state.elements },
        variants: Object.fromEntries(Object.entries(input.state.variants ?? {}).map(([k, v]) => [k, { ...v }])),
    };
    state.version += 1;
    const dropped: Dropped[] = [];
    const notes: string[] = [];
    const unlisted: ExportResult['unlisted'] = [];
    const conditionRecords: ExportResult['conditionRecords'] = [];
    const tally: ExportResult['tally'] = {
        passLines: 0,
        kept: 0,
        amended: 0,
        movedCitations: 0,
        headingPlaces: 0,
        headingPlacesMerged: 0,
        headingPlacesLeftAlone: 0,
        presentByName: 0,
        presentByCue: 0,
        presentByRecord: 0,
        presentByP: 0,
        presentByUse: 0,
        heardOrPictured: 0,
        struckByX: 0,
        idsKept: 0,
        idsKeptByName: 0,
        idsNew: 0,
        idsCarried: 0,
        knownGone: 0,
        scenesUnchanged: 0,
        recordsCarried: 0,
        rejected: 0,
        implied: 0,
        storyOrderStated: 0,
        storyOrderProposed: 0,
        passingEnded: 0,
        passingHeldAtContinuous: 0,
    };
    const pageWords = blocks.map((b) => wordsOf(b.text));
    const isBlock = pageWords.map((w) => w.length > 0);
    const prints = blocks.map((b, i) => (isBlock[i] ? blockPrint(blockKindOf(b), b.text, state.salt) : ''));
    const read = readPages(blocks);
    const { starts, sceneOfBlock, headings } = read;
    const speakers = read.speakers.filter((p) => !p.printed);
    const printed = new Set(read.speakers.filter((p) => p.printed).map((p) => p.handle));
    tally.headingPlaces = read.headingPlaces.length;
    const lineOfBlock = new Array<number>(blocks.length).fill(0);
    starts.forEach((s, k) => {
        const end = k + 1 < starts.length ? starts[k + 1] : blocks.length;
        let line = 0;
        for (let i = s; i < end; i++)
            if (isBlock[i])
                lineOfBlock[i] = ++line;
    });
    const parent = wholeAtlas(input.prior);
    const saltKept = input.saltKept ?? true;
    const plan = planReading(blocks, parent, state.salt, state.scenes, saltKept);
    state.scenes = plan.scenes;
    const { sceneIds, unchanged: fixed } = plan;
    tally.scenesUnchanged = fixed.filter(Boolean).length;
    const sceneAt = new Map(sceneIds.map((id, k) => [id, k] as const));
    const blockAt = (k: number, line: number): number => {
        const end = k + 1 < starts.length ? starts[k + 1] : blocks.length;
        for (let i = starts[k]; i < end; i++)
            if (lineOfBlock[i] === line)
                return i;
        return -1;
    };
    const corrections: AtlasCorrection[] = [];
    const cite = (at: number, quote?: string): Citation => ({ scene: sceneIds[sceneOfBlock[at]], line: lineOfBlock[at], ...(quote ? { quote } : {}) });
    const onPages = (text: string): boolean => {
        const q = wordsOf(text);
        return !!q && pageWords.some((w, i) => isBlock[i] && sceneOfBlock[i] >= 0 && holds(w, q));
    };
    const known = knownElements(input.prior);
    const retiredBefore = (parent?.world.elements ?? []).filter((e) => e.status === 'retired' && !e.merged_into);
    const everKnown: KnownElement[] = [...known, ...retiredBefore.map((e) => ({ handle: '', id: e.id, kind: subtypeOf(e.subtype) ?? kindNow(e.kind), names: [...e.names] }))];
    const priorOf = new Map((parent?.world.elements ?? []).map((e) => [e.id, e] as const));
    const knownByHandle = new Map(known.map((k) => [k.handle, k] as const));
    const claimed = new Set<string>();
    const takenIds = new Set((input.prior?.world.elements ?? []).map((e) => e.id));
    const baseKind = (kind: string): string => (subtypeOf(kind) ? 'thing' : kindNow(kind));
    /** elements on record that a line told apart names by its handle: no other line takes one by its name */
    const spokenFor = new Set<string>();
    const idFor = (kind: string, names: readonly string[], want?: KnownElement): string => {
        if (want && !claimed.has(want.id)) {
            claimed.add(want.id);
            tally.idsKept++;
            return want.id;
        }
        const keys = new Set(names.map(wordsOf));
        const fits = everKnown.filter((k) => !claimed.has(k.id) && !spokenFor.has(k.id) && baseKind(k.kind) === baseKind(kind) && k.names.some((n) => keys.has(wordsOf(n))));
        if (fits.length === 1) {
            claimed.add(fits[0].id);
            tally.idsKeptByName++;
            return fits[0].id;
        }
        let id = '';
        do
            id = `el:${randomBytes(4).toString('hex')}`;
        while (takenIds.has(id));
        takenIds.add(id);
        tally.idsNew++;
        return id;
    };
    const elements: AtlasElement[] = [];
    const work = new Map<string, Working>();
    const byName = new Map<string, AtlasElement>();
    const placeNames = new Map<string, AtlasElement>();
    const isThing = (kind: string): boolean => kind === 'thing' || kind === 'clothing' || kind === 'action' || kind === 'sound' || kind === 'event';
    const holder = (kind: string, key: string): AtlasElement | undefined => {
        const [other, place] = [byName.get(key), placeNames.get(key)];
        if (kind === 'place')
            return place ?? (other && isThing(other.kind) ? undefined : other);
        return other ?? (isThing(kind) ? undefined : place);
    };
    const giveName = (key: string, el: AtlasElement) => (el.kind === 'place' ? placeNames : byName).set(key, el);
    const byHandle = new Map<string, AtlasElement>();
    const addElement = (kind: AtlasElement['kind'], names: string[], subtype?: ThingSubtype, want?: KnownElement, idNames: readonly string[] = names): AtlasElement => {
        const el: AtlasElement = { id: idFor(kind, idNames, want), kind, ...(subtype ? { subtype } : {}), names: [], facts: [] };
        elements.push(el);
        work.set(el.id, { el, condition: [] });
        for (const n of names)
            addName(el, n);
        return el;
    };
    const addName = (el: AtlasElement, name: string, from?: string): boolean => {
        const key = wordsOf(name);
        if (!key)
            return false;
        const has = holder(el.kind, key);
        if (has === el)
            return true;
        if (has || !onPages(name)) {
            tally.amended++;
            notes.push(`"${name}" was not added as a name of "${el.names[0] ?? name}"${from ? ` (${from})` : ''}: ${has ? `"${has.names[0]}" already has that name` : 'it is not on the pages'}.`);
            return false;
        }
        el.names.push(name);
        giveName(key, el);
        return true;
    };
    const lines = readPassLines(input.answer);
    const added = new Set(input.additions ?? []);
    lines.push(...added);
    tally.passLines = lines.length;
    const inOrder = (set: readonly string[]): string[] => (CONDITIONS as readonly string[]).filter((c) => set.includes(c));
    let world: AtlasElement | null = null;
    const factKeys = new Set<string>();
    const takenRecords = new Set<string>();
    const formerly = new Map<string, Array<{
        id: string;
        kind: 'fact' | 'change';
        element: string;
        attribute: string;
        value: Value;
        quote: string;
    }>>();
    for (const r of [
        ...(parent?.world.elements ?? []).flatMap((e) => e.facts.filter((f) => f.cite).map((f) => ({ id: f.id, kind: 'fact' as const, element: e.id, attribute: f.attribute, value: f.value, quote: f.cite.quote ?? '', scene: f.cite.scene }))),
        ...(parent?.world.changes ?? []).map((c) => ({ id: c.id, kind: 'change' as const, element: c.element, attribute: c.attribute, value: c.result, quote: c.evidence.quote ?? '', scene: c.origin })),
    ]) {
        formerly.set(r.scene, [...(formerly.get(r.scene) ?? []), r]);
        const k = sceneAt.get(r.scene);
        if (k !== undefined && fixed[k])
            takenRecords.add(r.id);
    }
    const drop = (l: PassLine, why: string) => dropped.push({ what: l.raw, why });
    const rejected: Array<{
        c: AtlasCorrection;
        at: number;
    }> = [];
    const rejectedIds = new Set<string>(input.rejections ?? []);
    const standsAt = (c: AtlasCorrection): number => {
        const all = blocks.map((_, i) => i).filter((i) => isBlock[i] && sceneOfBlock[i] >= 0 && (saltKept && c.cite?.block ? prints[i] === c.cite.block : !!c.cite?.quote && holds(pageWords[i], wordsOf(c.cite.quote))));
        const at = all.find((i) => sceneIds[sceneOfBlock[i]] === c.cite?.scene) ?? all[0] ?? -1;
        return at < 0 && c.op === 'retire' ? blocks.findIndex((_, i) => isBlock[i] && sceneOfBlock[i] >= 0 && !!nameAt(c, i)) : at;
    };
    const nameAt = (c: AtlasCorrection, i: number): string | undefined => [...(parent?.world.elements.find((e) => e.id === c.target)?.names ?? []), ...(c.cite?.quote ? [c.cite.quote] : [])].find((n) => wordsOf(n) && holds(pageWords[i], wordsOf(n)));
    const reject = (c: AtlasCorrection) => {
        const at = standsAt(c);
        if (at < 0)
            return;
        const again: AtlasCorrection = { ...c, cite: { ...cite(at, c.op === 'retire' ? (nameAt(c, at) ?? c.cite?.quote) : c.cite?.quote), block: prints[at] } };
        rejected.push({ c: again, at });
        corrections.push(again);
        rejectedIds.add(c.target);
        tally.rejected++;
    };
    for (const c of parent?.corrections ?? [])
        if (c.by === 'writer' && c.reason === 'rejected')
            reject(c);
    for (const target of input.rejections ?? []) {
        if (corrections.some((c) => c.target === target))
            continue;
        const scene = parent?.world.scenes.find((s) => s.id === target);
        const change = parent?.world.changes.find((c) => c.id === target);
        const owner = parent?.world.elements.find((e) => e.id === target || e.facts.some((f) => f.id === target));
        const fact = owner?.facts.find((f) => f.id === target);
        const blockOf = (c: Citation): string | undefined => (saltKept ? parent?.world.scenes.find((s) => s.id === c.scene)?.blocks[c.line - 1] : undefined);
        const base = { target, reason: 'rejected' as const, by: 'writer' };
        if (scene?.when)
            reject({ op: 'drop', ...base, cite: { ...scene.when.cite, block: blockOf(scene.when.cite) }, record: { attribute: 'when', value: scene.when.relation } });
        else if (fact && owner)
            reject({ op: 'drop', ...base, cite: { ...fact.cite, block: blockOf(fact.cite) }, record: { element: owner.id, attribute: fact.attribute, value: fact.value } });
        else if (change) {
            const [was, is] = [change.prior, change.result];
            const gain = Array.isArray(is) && Array.isArray(was) ? is.filter((x) => !was.includes(x)) : is;
            const over = Array.isArray(is) && Array.isArray(was) ? was.filter((x) => !is.includes(x)) : [];
            reject({ op: 'drop', ...base, cite: { ...change.evidence, block: blockOf(change.evidence) }, record: { element: change.element, attribute: change.attribute, value: gain, ...(over.length ? { off: over } : {}) } });
        }
        else if (owner) {
            const at = blocks.findIndex((x, i) => isBlock[i] && sceneOfBlock[i] >= 0 && owner.names.some((n) => holds(pageWords[i], wordsOf(n))));
            if (at >= 0)
                reject({ op: 'retire', ...base, cite: { ...cite(at, owner.names.find((n) => holds(pageWords[at], wordsOf(n)))), block: prints[at] }, record: { element: owner.id, attribute: 'element' } });
        }
        else
            notes.push(`${target} was rejected and is no record of the Atlas before this one.`);
    }
    const cueNames = new Set(speakers.map((p) => wordsOf(p.name)));
    const takenOut = new Set<string>();
    const takenNames = new Set<string>();
    for (const r of [...rejected]) {
        if (r.c.op !== 'retire')
            continue;
        const names = parent?.world.elements.find((e) => e.id === r.c.target)?.names ?? [];
        if (names.some((n) => cueNames.has(wordsOf(n)))) {
            rejected.splice(rejected.indexOf(r), 1);
            corrections.splice(corrections.indexOf(r.c), 1);
            rejectedIds.delete(r.c.target);
            tally.rejected--;
            notes.push(`"${names[0]}" was rejected and has lines on the pages, so the record stands.`);
            continue;
        }
        takenOut.add(r.c.target);
        names.forEach((n) => takenNames.add(wordsOf(n)));
    }
    const eLines = lines.filter((l) => l.type === 'E');
    const alike = new Set(eLines.filter((l) => l.apart && l.name).map((l) => wordsOf(l.name as string)));
    for (const l of eLines) {
        const k = l.handle && l.name && alike.has(wordsOf(l.name)) ? knownByHandle.get(l.handle) : undefined;
        if (k)
            spokenFor.add(k.id);
    }
    const speakerOf = new Map(speakers.map((p) => [p.handle, p] as const));
    const group = new Map<string, string>(speakers.map((p) => [p.handle, p.handle] as const));
    const root = (h: string): string => (group.get(h) === h ? h : root(group.get(h) as string));
    for (const l of eLines) {
        if (l.malformed || !l.handle || !speakerOf.has(l.handle))
            continue;
        for (const other of l.same) {
            if (!speakerOf.has(other)) {
                tally.amended++;
                notes.push(`same=${other} on ${l.handle} was left out: no speaker has that handle.`);
                continue;
            }
            const [a, b] = [root(l.handle), root(other)].sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));
            group.set(b, a);
        }
    }
    const join = (handles: string[]) => {
        const roots = [...new Set(handles.map(root))].sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));
        for (const r of roots.slice(1))
            group.set(r, roots[0]);
    };
    const speakersNamed = (names: readonly string[]): string[] => {
        const keys = new Set(names.map(wordsOf));
        return speakers.filter((p) => keys.has(wordsOf(p.name))).map((p) => p.handle);
    };
    for (const k of known)
        if (k.kind === 'character')
            join(speakersNamed(k.names));
    for (const p of input.people ?? [])
        join(speakersNamed(p.cues));
    const mergedInto = new Map<string, string>();
    for (const r of new Set(speakers.map((p) => root(p.handle)))) {
        const names = speakers.filter((p) => root(p.handle) === r).map((p) => p.name);
        const keys = new Set(names.map(wordsOf));
        const found = known.filter((k) => k.kind === 'character' && k.names.some((n) => keys.has(wordsOf(n))));
        const sure = found.filter((k) => k.names.some((n) => keys.has(wordsOf(n)) && found.every((o) => o === k || !o.names.some((m) => wordsOf(m) === wordsOf(n)))));
        for (const k of parent ? sure.slice(1) : []) {
            mergedInto.set(k.id, sure[0].id);
            claimed.add(k.id);
            corrections.push({ op: 'merge', target: k.id, into: sure[0].id, reason: 'same_thing', by: PASS_ENVOY });
        }
    }
    const lasting = (id: string): string => mergedInto.get(id) ?? id;
    const wasOf = new Map<string, KnownElement>();
    for (const l of eLines) {
        if (l.malformed || !l.handle || !l.was || !speakerOf.has(l.handle))
            continue;
        const k = knownByHandle.get(l.was);
        if (k && baseKind(k.kind) === 'character')
            wasOf.set(root(l.handle), k);
        else {
            tally.amended++;
            notes.push(`was=${l.was} on ${l.handle} was left out: ${k ? 'that record is not a character' : 'no element on record has that handle'}.`);
        }
    }
    for (const p of speakers) {
        const r = root(p.handle);
        const everyName = speakers.filter((q) => root(q.handle) === r).map((q) => q.name);
        const el = byHandle.get(r) ?? addElement('character', [(namesNobody(speakerOf.get(r)!.name) && everyName.find((n) => !namesNobody(n))) || speakerOf.get(r)!.name], undefined, wasOf.get(r), everyName);
        byHandle.set(r, el);
        byHandle.set(p.handle, el);
        addName(el, p.name, 'two cues for one person');
    }
    for (const p of input.people ?? []) {
        const own = speakersNamed(p.cues)[0];
        if (own && !holder('character', wordsOf(p.name)) && onPages(p.name))
            addName(byHandle.get(own) as AtlasElement, p.name, "the writer's list");
    }
    const headTaken = new Map<string, AtlasElement>();
    const headOf = new Map(read.headingPlaces.map((p) => [p.handle, p] as const));
    /** what the reading says of an element beside its name and kind; the handles in it are looked up once every element is there */
    const marked: Array<{ el: AtlasElement; line: PassLine }> = [];
    /** a kind that no scene names, or one time an action is done: its name is not searched for on the pages */
    const unsought = new Set<string>();
    const within: Array<{
        el: AtlasElement;
        handle: string;
        line: PassLine;
    }> = [];
    for (const l of eLines) {
        if (l.malformed) {
            drop(l, `could not be read: ${l.malformed}`);
            continue;
        }
        if (!(PASS_KINDS as readonly string[]).includes(l.word ?? '')) {
            drop(l, `"${l.word}" is not one of the kinds`);
            continue;
        }
        const handle = l.handle as string;
        if (printed.has(handle)) {
            drop(l, 'a c handle for words on a poster, which name nobody');
            continue;
        }
        if (speakerOf.has(handle)) {
            if (l.word !== 'character') {
                drop(l, 'a c handle is a person who speaks');
                continue;
            }
            const el = byHandle.get(handle) as AtlasElement;
            if (l.name)
                addName(el, l.name, 'a name the pass gave a speaker');
            for (const a of l.also)
                addName(el, a, 'also=');
            marked.push({ el, line: l });
            tally.kept++;
            continue;
        }
        if (headOf.has(handle) || byHandle.has(handle)) {
            drop(l, headOf.has(handle) ? 'an h handle is a heading, not an element; a place line needs a handle of its own' : 'that handle is already used');
            continue;
        }
        let want = knownByHandle.get(handle) ?? (l.was ? knownByHandle.get(l.was) : undefined);
        if (l.was && !knownByHandle.has(l.was)) {
            tally.amended++;
            notes.push(`was=${l.was} on ${handle} was left out: no element on record has that handle.`);
        }
        const name = l.name ?? want?.names.find(onPages);
        if (!name || !onPages(name)) {
            drop(l, name ? 'the name is not on the pages' : 'no name');
            continue;
        }
        if ((want && takenOut.has(want.id)) || takenNames.has(wordsOf(name))) {
            drop(l, REJECTED);
            continue;
        }
        let subtype = subtypeOf(l.word);
        let kind = subtype ? 'thing' : (l.word as AtlasElement['kind']);
        const was = want ? priorOf.get(want.id) : undefined;
        if (want && was && (was.kind !== kind || was.subtype !== subtype)) {
            const sort = (x: string): string => (x === 'thing' || x === 'clothing' ? 'thing' : x === 'action' || x === 'sound' || x === 'event' ? 'happening' : x === 'character' || x === 'group' ? 'person' : x);
            if (sort(was.kind) === sort(kind)) {
                kind = was.kind;
                subtype = was.subtype;
            }
            else {
                tally.amended++;
                notes.push(`"${name}" was given the record of "${was.names[0]}" (a ${was.kind}) and called a ${l.word}: it stands as a new element.`);
                want = undefined;
            }
        }
        const same = want && claimed.has(want.id) ? work.get(lasting(want.id))?.el : undefined;
        if (same) {
            byHandle.set(handle, same);
            addName(same, name, 'a second line for one record');
            for (const a of l.also)
                addName(same, a, 'also=');
            tally.kept++;
            continue;
        }
        const already = holder(kind, wordsOf(name));
        if (l.apart && kind !== 'place' && (l.kindOf || kind === 'action' || (already && already.kind === kind))) {
            // two things under one name, because a person said so (two rope bags): the name search finds the first one,
            // and the P and X lines say which scenes are the second one's
            const el = addElement(kind, [], subtype, want, [name]);
            el.names.push(name);
            byHandle.set(handle, el);
            // an action's other names are not searched for either: every other time it is done has them too
            for (const a of l.also)
                if (kind !== 'action')
                    addName(el, a, 'also=');
                else if (onPages(a) && !el.names.some((m) => wordsOf(m) === wordsOf(a)))
                    el.names.push(a);
            marked.push({ el, line: l });
            if (l.kindOf || kind === 'action')
                unsought.add(el.id);
            tally.kept++;
            continue;
        }
        if (already && (already.kind !== kind || kind !== 'place')) {
            drop(l, `"${already.names[0]}" (a ${already.kind}) already has that name`);
            continue;
        }
        const el = already ?? addElement(kind, [name], subtype, want);
        byHandle.set(handle, el);
        for (const a of l.also)
            addName(el, a, 'also=');
        if (kind === 'place') {
            for (const h of l.heads) {
                const head = headOf.get(h);
                const onRecord = plan.headsOnRecord.get(h);
                if (head && onRecord) {
                    if (onRecord !== el.id)
                        notes.push(`heads=${h} on "${name}" was left out: a scene that did not change has that heading on another place.`);
                    continue;
                }
                if (!head || headTaken.has(h)) {
                    tally.amended++;
                    notes.push(`heads=${h} on "${name}" was left out: ${head ? `that heading is already on "${headTaken.get(h)!.names[0]}"` : 'no heading has that handle'}.`);
                    continue;
                }
                headTaken.set(h, el);
                addName(el, head.text, 'a heading');
            }
        }
        else if (l.heads.length) {
            tally.amended++;
            notes.push(`heads= on "${name}" was left out: only a place takes headings.`);
        }
        if (l.in)
            within.push({ el, handle: l.in, line: l });
        marked.push({ el, line: l });
        tally.kept++;
    }
    if (parent) {
        for (const before of parent.world.elements) {
            if (before.kind === 'world-rule' || mergedInto.has(before.id) || takenOut.has(before.id))
                continue;
            if (claimed.has(before.id) || (before.status === 'retired' && (before.merged_into || !before.names.some((n) => onPages(n) && !holder(before.kind, wordsOf(n))))))
                continue;
            claimed.add(before.id);
            const el: AtlasElement = { id: before.id, kind: before.kind, ...(before.subtype ? { subtype: before.subtype } : {}), names: [], facts: [], ...(before.split_from ? { split_from: before.split_from } : {}) };
            elements.push(el);
            work.set(el.id, { el, condition: [] });
            tally.idsCarried++;
        }
        for (const before of parent.world.elements) {
            const el = work.get(lasting(before.id))?.el;
            if (!el || before.kind === 'world-rule')
                continue;
            // a kind that stood in no scene is still in none: its name goes with it and is not searched for
            if (unsought.has(el.id) || (before.kind === 'action' && before.member_of?.length) || (before.is_kind && !parent.world.scenes.some((s) => s.elements.some((x) => x.element === before.id)))) {
                unsought.add(el.id);
                for (const n of before.names)
                    if (!el.names.some((m) => wordsOf(m) === wordsOf(n)) && onPages(n))
                        el.names.push(n);
                continue;
            }
            for (const n of before.names) {
                const key = wordsOf(n);
                if (key && !holder(el.kind, key) && onPages(n)) {
                    el.names.push(n);
                    giveName(key, el);
                }
            }
        }
        for (const k of known) {
            const el = work.get(lasting(k.id))?.el;
            if (el && !byHandle.has(k.handle))
                byHandle.set(k.handle, el);
        }
    }
    // a number is kept only when a paragraph that names the group gives it, in digits or in words
    const saysNumber = (n: number, names: readonly string[]): boolean => {
        const as = [String(n), NUMBER_WORDS[n], ...(n === 12 ? ['dozen'] : n === 2 ? ['pair', 'couple', 'both'] : n === 3 ? ['trio'] : [])].filter(Boolean);
        return blocks.some((b) => {
            const text = ` ${wordsOf(b.text)} `;
            return names.some((x) => text.includes(` ${wordsOf(x)} `)) && as.some((w) => text.includes(` ${w} `));
        });
    };
    // what an element is beside its kind: from this reading, or kept from the version before
    for (const el of elements) {
        const mine = marked.filter((m) => m.el === el).map((m) => m.line);
        const before = priorOf.get(el.id);
        const tag = mine.map((l) => l.essential).find((x) => x !== undefined) ?? (before?.essential ? (before.essential_by ?? 'person') : undefined);
        if (tag && tag !== 'no') {
            el.essential = true;
            el.essential_by = tag;
        }
        if (mine.some((l) => l.kindOf) || before?.is_kind)
            el.is_kind = true;
        const many = el.kind === 'group' ? mine.find((l) => l.count !== undefined) : undefined;
        if (many && saysNumber(many.count as number, el.names))
            el.count = many.count;
        else if (many)
            drop(many, `no paragraph that names "${el.names[0]}" gives the number ${many.count}`);
        else if (before?.count && el.kind === 'group')
            el.count = before.count;
        if (mine.some((l) => l.perScene) || before?.one_per_scene)
            el.one_per_scene = true;
        // a name the writer added is the writer's record, in this version and every later one (3.6, rule 5)
        if (before ? before.by === 'writer' : lines.some((l) => l.type === 'E' && added.has(l) && !!l.handle && byHandle.get(l.handle) === el))
            el.by = 'writer';
        const said = mine.flatMap((l) => l.memberOf ?? []);
        const of = [...said.map((h) => byHandle.get(h)?.id), ...(before?.member_of ?? []).map((id) => work.get(lasting(id))?.el.id)];
        const ids = [...new Set(of)].filter((id): id is string => !!id && id !== el.id);
        if (ids.length)
            el.member_of = ids;
        for (const h of said)
            if (!byHandle.has(h)) {
                tally.amended++;
                notes.push(`member_of=${h} on "${el.names[0]}" was left out: no element has that handle.`);
            }
    }
    // only a group or a kind has members
    for (const el of elements) {
        el.member_of = el.member_of?.filter((id) => {
            const of = work.get(id)?.el;
            return !!of && (of.kind === 'group' || !!of.is_kind);
        });
        if (!el.member_of?.length)
            delete el.member_of;
    }
    if (added.size)
        for (const [key, el] of [...placeNames, ...byName])
            byHandle.set(`@${key}`, el);
    for (const w of within) {
        const outer = byHandle.get(w.handle);
        // a place is inside another place, or inside a thing: the inside of a vehicle
        if (w.el.kind === 'place' && outer && (outer.kind === 'place' || outer.kind === 'thing') && outer !== w.el)
            w.el.within = outer.id;
        else {
            tally.amended++;
            notes.push(`in=${w.handle} on "${w.el.names[0]}" was left out: ${w.el.kind !== 'place' ? 'only a place is inside a place or a thing' : 'no other place or thing has that handle'}.`);
        }
    }
    const placeOfHead = new Map<string, AtlasElement>();
    for (const head of read.headingPlaces) {
        const onRecord = plan.headsOnRecord.get(head.handle);
        let el = (onRecord ? work.get(lasting(onRecord))?.el : undefined) ?? headTaken.get(head.handle);
        if (el && onRecord && !holder('place', wordsOf(head.text)))
            addName(el, head.text, 'a heading');
        if (!el) {
            const found = placeNames.get(wordsOf(head.text)) ?? byName.get(wordsOf(head.text));
            if (found && found.kind !== 'place') {
                notes.push(`The heading "${head.text}" names a ${found.kind} and no place, so its scenes have no place.`);
                continue;
            }
            el = found ?? addElement('place', [head.text]);
            tally.headingPlacesLeftAlone++;
            if (lines.length)
                notes.push(`The pass put the heading "${head.text}" on no place, so it stands as a place of its own.`);
        }
        placeOfHead.set(head.handle, el);
    }
    tally.headingPlacesMerged = placeOfHead.size - new Set([...placeOfHead.values()].map((e) => e.id)).size;
    const placeOfScene = read.headOfScene.map((h) => (h ? (placeOfHead.get(h) ?? null) : null));
    const inPerson = starts.map(() => new Set<string>());
    const remote = starts.map(() => new Map<string, Set<string>>());
    const isIn = (k: number, id: string): boolean => inPerson[k].has(id) || remote[k].has(id);
    const firstAt = new Map<string, number>();
    const cameIn = new Map<string, number>();
    const seenAt = (k: number, id: string, block: number) => {
        const key = `${k}|${id}`;
        if (!firstAt.has(key) || block < (firstAt.get(key) as number))
            firstAt.set(key, block);
    };
    type PresentBy = 'presentByName' | 'presentByCue' | 'presentByRecord' | 'presentByP' | 'presentByUse';
    const there = (k: number, id: string, block: number, by: PresentBy | null) => {
        if (by && held(k, id) && by !== 'presentByUse') {
            if (isIn(k, id))
                seenAt(k, id, block);
            return;
        }
        if (by && !isIn(k, id))
            tally[by]++;
        inPerson[k].add(id);
        seenAt(k, id, block);
    };
    const away = (k: number, id: string, block: number, how: string) => {
        if (held(k, id)) {
            if (isIn(k, id))
                seenAt(k, id, block);
            return;
        }
        if (!isIn(k, id))
            tally.heardOrPictured++;
        if (!remote[k].has(id))
            remote[k].set(id, new Set());
        remote[k].get(id)!.add(how);
        seenAt(k, id, block);
    };
    placeOfScene.forEach((p, k) => {
        if (!p)
            return;
        there(k, p.id, starts[k], null);
        // a scene set inside a thing has the thing in it, by rule: a scene in the back of the ambulance has the ambulance
        const seen = new Set<string>([p.id]);
        for (let at = p.within; at && !seen.has(at); at = work.get(at)?.el.within) {
            seen.add(at);
            const outer = work.get(at)?.el;
            if (outer && outer.kind !== 'place')
                there(k, outer.id, starts[k], null);
        }
    });
    const isOld = (id: string): boolean => priorOf.has(id);
    const held = (k: number, id: string): boolean => fixed[k] && isOld(id);
    fixed.forEach((same, k) => {
        if (!same)
            return;
        for (const x of plan.parentScene[k]!.elements) {
            const el = work.get(lasting(x.element))?.el;
            if (!el || x.carried || (el.kind === 'place' && el !== placeOfScene[k] && x.element === plan.parentScene[k]!.heading.place))
                continue;
            if (x.presence?.length) {
                if (inPerson[k].has(el.id))
                    continue;
                remote[k].set(el.id, new Set([...(remote[k].get(el.id) ?? []), ...x.presence]));
            }
            else {
                remote[k].delete(el.id);
                inPerson[k].add(el.id);
            }
        }
    });
    const struck = new Set<string>();
    const saidAway = new Set<string>();
    const saidThere = new Set<string>();
    const onlyAway = (k: number, id: string): boolean => saidAway.has(`${k}|${id}`) && !saidThere.has(`${k}|${id}`);
    for (const l of lines.filter((x) => x.type === 'X' && !x.malformed)) {
        const el = l.handle ? byHandle.get(l.handle) : undefined;
        if (el && l.at) {
            struck.add(`${el.id}@${l.at - 1}`);
            tally.struckByX++;
        }
    }
    for (const l of lines.filter((x) => x.type === 'P')) {
        if (l.malformed) {
            drop(l, `could not be read: ${l.malformed}`);
            continue;
        }
        const el = l.handle ? byHandle.get(l.handle) : undefined;
        const at = l.at ? l.at - 1 : -1;
        if (!el || at < 0 || at >= blocks.length || sceneOfBlock[at] < 0) {
            drop(l, !el ? `no element has the handle ${l.handle}` : 'no at= paragraph in a scene');
            continue;
        }
        if (held(sceneOfBlock[at], el.id)) {
            drop(l, UNCHANGED);
            continue;
        }
        if (l.how && (!(PRESENCE as readonly string[]).includes(l.how) || (l.how === 'heard' && el.kind !== 'character' && el.kind !== 'group') || el.kind === 'place')) {
            drop(l, (PRESENCE as readonly string[]).includes(l.how) ? 'a place is not heard or pictured, and only a person is heard' : `how=${l.how} is not heard or pictured`);
            continue;
        }
        if (l.how) {
            saidAway.add(`${sceneOfBlock[at]}|${el.id}`);
            away(sceneOfBlock[at], el.id, at, l.how);
        }
        else {
            saidThere.add(`${sceneOfBlock[at]}|${el.id}`);
            there(sceneOfBlock[at], el.id, at, 'presentByP');
        }
        tally.kept++;
    }
    for (const p of speakers) {
        const el = byHandle.get(p.handle) as AtlasElement;
        p.scenes.forEach((k, n) => {
            if (onlyAway(k, el.id))
                seenAt(k, el.id, p.firstCue[n]);
            else if (p.heardOnly[n])
                away(k, el.id, p.firstCue[n], 'heard');
            else
                there(k, el.id, p.firstCue[n], 'presentByCue');
        });
    }
    // a heading says a place is moving (GRAIN TRUCK - MOVING). In an action line "the grain truck, moving" is the truck, so
    // the word is no part of the place's name there, and a thing of the same name comes first
    const nameList = [...byName, ...[...placeNames].map(([key, el]) => [key.replace(IN_MOTION, ''), el] as const)].map(([key, el]) => ({ el, w: key.split(' ') })).sort((a, b) => b.w.length - a.w.length);
    blocks.forEach((b, i) => {
        const k = sceneOfBlock[i];
        if (k < 0 || b.kind !== 'action' || !isBlock[i])
            return;
        const { w, quoted } = searchWords(b.text);
        const taken = new Array<boolean>(w.length).fill(false);
        for (const n of nameList) {
            for (let s = 0; s + n.w.length <= w.length; s++) {
                if (taken[s] || !n.w.every((x, j) => w[s + j] === x && !taken[s + j]))
                    continue;
                for (let j = 0; j < n.w.length; j++)
                    taken[s + j] = true;
                if (n.el.kind === 'place' || n.el.kind === 'world-rule')
                    continue;
                if ((n.el.kind === 'character' || n.el.kind === 'group') && (w[s + n.w.length] === 's' || quoted[s]))
                    continue;
                if (struck.has(`${n.el.id}@${i}`) || onlyAway(k, n.el.id))
                    continue;
                there(k, n.el.id, i, 'presentByName');
            }
        }
    });
    const startsAt = (i: number, q: string): number => {
        if (!isBlock[i])
            return 0;
        if (holds(pageWords[i], q))
            return 1;
        let joined = pageWords[i];
        let taken = 1;
        for (let j = i + 1; j < blocks.length && taken < MAX_RUN; j++) {
            if (!isBlock[j])
                continue;
            joined = `${joined} ${pageWords[j]}`;
            taken++;
            const at = ` ${joined} `.indexOf(` ${q} `);
            if (at >= 0)
                return at < pageWords[i].length ? taken : 0;
        }
        return 0;
    };
    const place = (l: PassLine): number | null => {
        if (!l.at || l.at > blocks.length) {
            drop(l, 'no at= paragraph number on the pages');
            return null;
        }
        const q = wordsOf(l.q ?? '');
        if (!q) {
            drop(l, 'no q= quote');
            return null;
        }
        let at = l.at - 1;
        if (!startsAt(at, q)) {
            const near: number[] = [];
            for (let d = 1; d <= NEAR; d++)
                near.push(at - d, at + d);
            let found = near.find((i) => i >= 0 && i < blocks.length && startsAt(i, q));
            if (found === undefined) {
                const all = blocks.map((_, i) => i).filter((i) => startsAt(i, q));
                if (all.length === 1)
                    found = all[0];
            }
            if (found === undefined) {
                drop(l, 'the q= words are not in the cited paragraph, near it, or in one place on the pages');
                return null;
            }
            tally.movedCitations++;
            at = found;
        }
        if (sceneOfBlock[at] < 0) {
            drop(l, 'the cited paragraph stands before the first scene heading');
            return null;
        }
        return at;
    };
    const whenOf = new Map<number, NonNullable<AtlasScene['when']>>();
    let moments: number[][] = starts.map((_, k) => [k]);
    fixed.forEach((same, k) => {
        const before = plan.parentScene[k]?.when;
        if (!before || (!same && !before.confirmed))
            return;
        const own = same ? blockAt(k, before.cite.line) : findQuote(k, before.cite.quote);
        if (own < 0)
            return;
        if (rejectedWhen(k, before.relation, own))
            return;
        if (!sceneAt.has(before.of)) {
            corrections.push({ op: 'drop', target: sceneIds[k], reason: 'not_in_script', cite: cite(own, before.cite.quote), by: PASS_ENVOY, record: { attribute: 'when', value: before.relation } });
            return;
        }
        whenOf.set(k, { ...before, cite: cite(own, before.cite.quote) });
        tally.recordsCarried++;
    });
    for (const l of lines.filter((x) => x.type === 'T')) {
        if (l.malformed) {
            drop(l, `could not be read: ${l.malformed}`);
            continue;
        }
        const relation = l.before ? 'before' : l.after ? 'after' : l.same.length ? 'same' : null;
        const k = Number(l.handle) - 1;
        const j = Number(l.before ?? l.after ?? l.same[0]) - 1;
        const grade = l.grade ?? 'stated';
        if (!relation || !Number.isInteger(k) || !Number.isInteger(j) || k < 0 || j < 0 || k >= starts.length || j >= starts.length || k === j) {
            drop(l, 'a T line names two different scenes by number, with before=, after= or same=');
            continue;
        }
        if (grade !== 'stated' && grade !== 'implied') {
            drop(l, `grade=${grade} is not stated or implied`);
            continue;
        }
        if (fixed[k]) {
            drop(l, UNCHANGED);
            continue;
        }
        if (whenOf.has(k)) {
            drop(l, 'that scene already has a T line');
            continue;
        }
        const at = place(l);
        if (at === null)
            continue;
        if (sceneOfBlock[at] !== k) {
            drop(l, 'the quote is not in the scene the line is about');
            continue;
        }
        if (rejectedWhen(k, relation, at)) {
            drop(l, REJECTED);
            continue;
        }
        whenOf.set(k, { relation, of: sceneIds[j], grade, ...(grade === 'implied' ? { confirmed: false } : {}), cite: cite(at, l.q as string), by: grade === 'stated' ? 'script' : PASS_ENVOY });
        tally.kept++;
        if (grade === 'implied')
            tally.storyOrderProposed++;
        else
            tally.storyOrderStated++;
    }
    for (const [k, when] of [...whenOf].sort((a, b) => a[0] - b[0])) {
        if (when.grade === 'implied' && !when.confirmed)
            continue;
        const j = sceneAt.get(when.of) as number;
        moments = moments.map((g) => g.filter((x) => x !== k)).filter((g) => g.length);
        const to = moments.findIndex((g) => g.includes(j));
        if (when.relation === 'same')
            moments[to].push(k);
        else
            moments.splice(when.relation === 'before' ? to : to + 1, 0, [k]);
    }
    const storyPos = new Array<number>(starts.length).fill(0);
    moments.forEach((g, n) => g.forEach((k) => (storyPos[k] = n)));
    const momentId = (g: readonly number[]): string => `moment:${Math.min(...g) + 1}`;
    const momentOf = starts.map((_, k) => momentId(moments[storyPos[k]]));
    const walk = starts.map((_, k) => k).sort((a, b) => storyPos[a] - storyPos[b] || a - b);
    type Kept = {
        l: PassLine;
        at: number;
        fact?: AtlasFact;
        change?: AtlasChange;
        /** a parent's record kept in a scene read again: checked as a new line is, and marked carried */
        again?: true;
    };
    const byScene: Kept[][] = starts.map(() => []);
    const keptAgain = new Set<string>();
    carryRecords();
    firstSeenBefore();
    for (const l of lines.filter((x) => x.type === 'F' || x.type === 'C' || x.type === 'I' || x.type === 'U')) {
        if (l.malformed) {
            drop(l, `could not be read: ${l.malformed}`);
            continue;
        }
        const at = place(l);
        if (at === null)
            continue;
        if (fixed[sceneOfBlock[at]] && !added.has(l)) {
            drop(l, UNCHANGED);
            continue;
        }
        byScene[sceneOfBlock[at]].push({ l, at });
    }
    for (const list of byScene) {
        const worn = (x: Kept) => list.filter((y) => y.at === x.at && y.l.handle === x.l.handle && y.l.word === 'worn_by').length;
        // what the pages say comes off comes first, so that it is recorded as theirs
        const rank = new Map(list.map((x) => [x, x.l.word === OUTFIT ? -1 : x.l.word === 'worn_by' && x.l.type === 'C' && x.l.to === NONE && worn(x) === 1 ? 0 : 'FCIU'.indexOf(x.l.type) + 1] as const));
        list.sort((a, b) => a.at - b.at || (rank.get(a) as number) - (rank.get(b) as number) || a.l.n - b.l.n);
    }
    const changes: AtlasChange[] = [];
    const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
    const isPassing = (c: string): boolean => (PASSING_CONDITIONS as readonly string[]).includes(c);
    const CONTINUOUS = /\b(CONTINUOUS|CONTINUING|SAME)\b/i;
    const carriedIn = starts.map(() => new Set<string>());
    const enter = starts.map(() => new Map<string, Snapshot>());
    const conditionsIn = starts.map(() => new Map<string, Array<{
        at: number;
        set: string[];
        record: string;
        isFact: boolean;
    }>>());
    /** clothing a new outfit took the place of, in a scene no line of which shows it: it is not in that scene (5.6) */
    const replaced = starts.map(() => new Set<string>());
    // A stretch of story time runs on while each heading says so: CONTINUOUS, SAME, LATER, MOMENTS LATER (5.6)
    const RUNS_ON = /\b(CONTINUOUS|CONTINUING|SAME)\b|^(?:(?:A\s+)?(?:MOMENTS?|SECONDS?|MINUTES?)\s+)?LATER$/i;
    const stretch: number[] = [];
    walk.forEach((k, i) => (stretch[k] = i > 0 && walk[i - 1] === k - 1 && RUNS_ON.test((headings[k]?.time ?? '').trim()) ? stretch[k - 1] : i));
    const onThePages = starts.map((_, k) => new Set([...inPerson[k].keys(), ...remote[k].keys()]));
    const namedIn = (id: string, s: number): boolean =>
        starts.some((_, k) => stretch[k] === s && (onThePages[k].has(id) || byScene[k].some(({ l }) => l.word === 'worn_by' && l.to !== NONE && !!l.handle && byHandle.get(l.handle)?.id === id)));
    const usesIn = starts.map(() => new Map<string, Array<{
        attr: Use;
        at: number;
        value: string;
    }>>());
    const hasCondition = new Set<string>();
    const push = <T>(map: Map<string, T[]>, id: string, item: T) => {
        if (!map.has(id))
            map.set(id, []);
        map.get(id)!.push(item);
    };
    for (const k of walk) {
        for (const [id, w] of work) {
            if (w.condition.length || w.worn_by || w.held_by || w.location || w.lastCondition)
                enter[k].set(id, { condition: [...w.condition], worn_by: w.worn_by, held_by: w.held_by, location: w.location, last: w.lastCondition });
        }
        for (const { l, at, fact, change, again } of byScene[k]) {
            const carried = !!(fact || change) && !again;
            const attribute = l.word ?? '';
            const quote = l.q as string;
            const ofWorld = l.handle === WORLD_NAME;
            const shown = blocks[at].kind !== 'dialogue' && blocks[at].kind !== 'parenthetical';
            const putIn = (el: AtlasElement) => {
                if (!shown || el.kind === 'place' || el.kind === 'world-rule')
                    return;
                if (added.has(l) && held(k, el.id) && !isIn(k, el.id)) {
                    inPerson[k].add(el.id);
                    seenAt(k, el.id, at);
                    return;
                }
                if (remote[k].has(el.id) && !inPerson[k].has(el.id))
                    return;
                there(k, el.id, at, 'presentByRecord');
            };
            if (l.type === 'U') {
                const el = l.handle ? byHandle.get(l.handle) : undefined;
                if (!el) {
                    drop(l, `no element has the handle ${l.handle}`);
                    continue;
                }
                unlisted.push({ element: el.names[0], scene: k + 1, quote });
                tally.kept++;
                continue;
            }
            if (fact && (fact.grade === 'declared' || fact.by === 'writer' || (!ofWorld && !(ELEMENT_ATTRIBUTES as readonly string[]).includes(attribute)))) {
                const el = ofWorld ? (world ?? (world = addWorld())) : (byHandle.get(l.handle as string) as AtlasElement);
                el.facts.push({ ...fact, cite: { ...fact.cite, scene: sceneIds[k], line: lineOfBlock[at] } });
                continue;
            }
            if (attribute === OUTFIT) {
                const who = l.handle ? byHandle.get(l.handle) : undefined;
                if (l.type !== 'C' || l.to !== 'new' || !who || (who.kind !== 'character' && who.kind !== 'group')) {
                    drop(l, 'a new outfit is a line of the form C <character> outfit to=new');
                    continue;
                }
                // every piece worn until now comes off here, each by a change of its own that cites this line
                const off = [...work].filter(([, x]) => x.el.kind === 'clothing' && x.worn_by === who.id && x.wornAt !== at);
                for (const [id] of off) {
                    byHandle.set(id, work.get(id)!.el);
                    if (!isIn(k, id)) replaced[k].add(id);
                }
                byScene[k].splice(byScene[k].findIndex((x) => x.l === l) + 1, 0, ...off.map(([id]) => ({ l: { ...l, handle: id, word: 'worn_by', to: NONE }, at })));
                putIn(who);
                tally.kept++;
                continue;
            }
            if (ofWorld) {
                if (l.type !== 'F' || !(WORLD_ATTRIBUTES as readonly string[]).includes(attribute)) {
                    drop(l, `"${attribute}" is not an attribute of the world`);
                    continue;
                }
            }
            else if (!(ELEMENT_ATTRIBUTES as readonly string[]).includes(attribute)) {
                drop(l, `"${attribute}" is not an attribute on the list`);
                continue;
            }
            const el = ofWorld ? (world ?? (world = addWorld())) : l.handle ? byHandle.get(l.handle) : undefined;
            if (!el) {
                drop(l, `no element has the handle ${l.handle}`);
                continue;
            }
            const w = work.get(el.id) as Working;
            if (l.type === 'I' && attribute !== 'condition') {
                drop(l, 'only a condition is recorded as implied');
                continue;
            }
            if (ofWorld || (DESCRIPTION_ATTRIBUTES as readonly string[]).includes(attribute)) {
                if (l.type !== 'F') {
                    drop(l, `${attribute} is stated, in the script's words; a change is of a condition or a use`);
                    continue;
                }
                if (attribute === 'mark' && el.kind !== 'character') {
                    drop(l, 'a mark is on the body of a character (5.2)');
                    continue;
                }
                if (!l.val || !wordsOf(l.val) || !holds(wordsOf(quote), wordsOf(l.val))) {
                    drop(l, l.val ? 'the val= words do not stand inside the q= quote' : 'no val= words');
                    continue;
                }
                const key = `${el.id}|${attribute}|${wordsOf(l.val)}`;
                if (!carried && rejectedHere(el.id, attribute, l.val, at)) {
                    drop(l, REJECTED);
                    continue;
                }
                if (!carried && factKeys.has(key)) {
                    drop(l, 'the same fact is already recorded');
                    continue;
                }
                factKeys.add(key);
                let of: string | undefined;
                if (l.of) {
                    const other = byHandle.get(l.of);
                    if (other && other !== el && attribute === 'relation')
                        of = other.id;
                    else {
                        tally.amended++;
                        notes.push(`of=${l.of} on a fact about "${el.names[0]}" was left out: ${attribute === 'relation' ? 'no element has that handle' : 'of= is only for relation'}.`);
                    }
                }
                const id = fact?.id ?? recordId('fact', el.id, attribute, l.val, quote, k);
                el.facts.push({ id, attribute, value: l.val, ...(of ? { of } : {}), grade: 'stated', cite: cite(at, quote), by: 'script' });
                listAdded(l, id, at);
                if (!ofWorld)
                    putIn(el);
                tally.kept++;
                continue;
            }
            if (attribute === 'condition') {
                const onPerson = el.kind === 'character' || el.kind === 'group';
                const blood = (c: string): string => (c === BLOOD_ON.person || c === BLOOD_ON.thing ? (onPerson ? BLOOD_ON.person : BLOOD_ON.thing) : c);
                const parts = (s?: string): string[] => (s ?? '').split('+').map((c) => blood(c.trim())).filter(Boolean);
                const said = parts(l.to);
                const off = parts(l.off).filter((c) => carried || !rejectedHere(el.id, attribute, [], at, c));
                const add = said.filter((c) => carried || !rejectedHere(el.id, attribute, [c], at));
                if (!add.length && !off.length && (said.length || l.off)) {
                    drop(l, REJECTED);
                    continue;
                }
                const bad = [...add, ...off].find((c) => c !== NONE && !(CONDITIONS as readonly string[]).includes(c));
                if (carried ? !!bad : bad || (!add.length && !off.length) || (add.includes(NONE) && add.length > 1) || off.includes(NONE) || (off.length && l.type !== 'C')) {
                    drop(l, bad ? `"${bad}" is not one of the conditions` : off.length && l.type !== 'C' ? 'off= is for a C line' : 'no condition');
                    continue;
                }
                if (el.kind === 'place' && add.some((c) => (PERSON_CONDITIONS as readonly string[]).includes(c))) {
                    drop(l, "that condition is a person's");
                    continue;
                }
                const before = [...w.condition];
                if (l.type === 'I' && fact && !fact.confirmed) {
                    el.facts.push({ ...fact, value: inOrder(add), cite: cite(at, quote) });
                    tally.implied++;
                    continue;
                }
                if (l.type === 'I' && !fact) {
                    const news = inOrder(add.filter((c) => c !== NONE && !before.includes(c)));
                    const key = `${el.id}|implied|${k}|${news.join('+')}`;
                    if (!news.length || factKeys.has(key)) {
                        drop(l, news.length ? 'the same reading is already recorded' : 'the pages already state it');
                        continue;
                    }
                    factKeys.add(key);
                    const id = recordId('fact', el.id, attribute, news, quote, k);
                    el.facts.push({ id, attribute, value: news, grade: 'implied', confirmed: false, cite: cite(at, quote), by: PASS_ENVOY });
                    listAdded(l, id, at);
                    tally.implied++;
                    tally.kept++;
                    continue;
                }
                let next = add.includes(NONE) ? [] : [...before];
                for (const c of add) {
                    if (c === NONE)
                        continue;
                    next = next.filter((x) => !(REPLACES[c as Condition] ?? []).includes(x as Condition));
                    if (!next.includes(c))
                        next.push(c);
                }
                next = inOrder(next.filter((c) => !off.includes(c)));
                if (!carried && sameList(before, next)) {
                    drop(l, l.type === 'F' ? 'the same fact is already recorded' : 'it is already so: nothing changes at this line');
                    continue;
                }
                let record: string;
                if (l.type === 'F' || l.type === 'I') {
                    record = fact?.id ?? recordId('fact', el.id, attribute, inOrder(add), quote, k);
                    el.facts.push(fact ? { ...fact, cite: cite(at, quote) } : { id: record, attribute, value: inOrder(add), grade: 'stated', cite: cite(at, quote), by: 'script' });
                }
                else {
                    record = change?.id ?? recordId('change', el.id, attribute, next, quote, k);
                    changes.push({ id: record, element: el.id, attribute, prior: before, result: next, at: momentOf[k], origin: sceneIds[k], ...causeOf(change), evidence: cite(at, quote), verification: 'script' });
                }
                listAdded(l, record, at);
                if (!carried)
                    conditionRecords.push({ id: record, element: el.id, line: writePassLine(l) });
                if (!carried || !sameList(before, next)) {
                    w.condition = next;
                    w.lastCondition = record;
                    push(conditionsIn[k], el.id, { at, set: next, record, isFact: l.type !== 'C' });
                }
                hasCondition.add(el.id);
                putIn(el);
                tally.kept++;
                continue;
            }
            const attr = attribute as Use;
            if (!l.to) {
                drop(l, l.type === 'F' ? 'no is= value' : 'no to= value');
                continue;
            }
            let value: string;
            let other: AtlasElement | undefined;
            if (l.to === NONE || l.to === UNSTATED) {
                if (l.type === 'F') {
                    drop(l, 'a fact names who or where; "none" is for a change');
                    continue;
                }
                value = NONE;
            }
            else {
                other = byHandle.get(l.to);
                if (!other || other === el) {
                    drop(l, other ? 'an element is not in, on or worn by itself' : `no element has the handle ${l.to}`);
                    continue;
                }
                value = other.id;
            }
            const wrong = attr === 'worn_by'
                ? el.kind !== 'clothing' && el.kind !== 'thing'
                    ? 'worn_by is for something worn'
                    : other && other.kind !== 'character' && other.kind !== 'group'
                        ? 'worn_by names a person'
                        : null
                : attr === 'held_by'
                    ? el.kind !== 'clothing' && el.kind !== 'thing'
                        ? 'held_by is for a thing'
                        : other && other.kind !== 'character' && other.kind !== 'group'
                            ? 'held_by names a person'
                            : null
                    : el.kind === 'place'
                        ? 'a place is inside a place by in=, not by location'
                        : null;
            if (wrong) {
                drop(l, wrong);
                continue;
            }
            // after a break in story time, clothing named on a person starts a new outfit: what the pages do not name again ends (5.6)
            const redress = attr === 'worn_by' && other && el.kind === 'clothing' && !(!carried && rejectedHere(el.id, attribute, value, at));
            if (redress) {
                for (const [id, x] of work) {
                    if (x === w || x.el.kind !== 'clothing' || x.worn_by !== value || x.wornIn === stretch[k]) continue;
                    if (namedIn(id, stretch[k])) x.wornIn = stretch[k];
                    else {
                        x.worn_by = undefined;
                        replaced[k].add(id);
                    }
                }
                w.wornIn = stretch[k];
            }
            const before = w[attr];
            if (!carried && rejectedHere(el.id, attribute, value, at)) {
                drop(l, REJECTED);
                continue;
            }
            if (!carried && before === value) {
                drop(l, l.type === 'F' ? 'the same fact is already recorded' : 'it is already so: nothing changes at this line');
                continue;
            }
            if (l.type === 'F') {
                const id = fact?.id ?? recordId('fact', el.id, attribute, value, quote, k);
                el.facts.push({ id, attribute, value, grade: 'stated', cite: cite(at, quote), by: 'script' });
                listAdded(l, id, at);
                if (before !== undefined && before !== value && !carried)
                    notes.push(`The pages state ${attribute} of "${el.names[0]}" differently in scene ${k + 1} than before, and the pass recorded no change between.`);
            }
            else {
                const id = change?.id ?? recordId('change', el.id, attribute, value, quote, k);
                listAdded(l, id, at);
                changes.push({ id, element: el.id, attribute, prior: before ?? UNSTATED, result: value, at: momentOf[k], origin: sceneIds[k], ...causeOf(change), evidence: cite(at, quote), verification: 'script' });
            }
            w[attr] = value;
            if (attr === 'worn_by') w.wornAt = at;
            // a change kept from the version before: the clothing is in this scene only when that version had it there
            if (carried && attr === 'worn_by' && value === NONE && !plan.parentScene[k]?.elements.some((x) => x.element === el.id)) replaced[k].add(el.id);
            if (attr === 'held_by') {
                if (value !== NONE)
                    w.location = undefined;
            }
            else if (value !== NONE)
                w.held_by = undefined;
            push(usesIn[k], el.id, { attr, at, value });
            if (!replaced[k].has(el.id) || value !== NONE) putIn(el);
            if (other && attr !== 'location')
                putIn(other);
            tally.kept++;
        }
        for (const [id, w] of work) {
            const before = enter[k].get(id)?.worn_by;
            const wearers = new Set([...(before && !replaced[k].has(id) ? [before] : []), ...(usesIn[k].get(id) ?? []).filter((u) => u.attr === 'worn_by').map((u) => u.value)]);
            for (const who of wearers) {
                if (who !== NONE && inPerson[k].has(who) && !isIn(k, id)) {
                    there(k, id, firstAt.get(`${k}|${who}`) ?? starts[k], 'presentByUse');
                    carriedIn[k].add(id);
                }
            }
            const ending = w.condition.filter(isPassing);
            const next = walk[walk.indexOf(k) + 1];
            if (ending.length && next === k + 1 && CONTINUOUS.test(headings[k + 1]?.time ?? ''))
                tally.passingHeldAtContinuous += ending.length;
            else if (ending.length) {
                tally.passingEnded += ending.length;
                w.condition = w.condition.filter((c) => !isPassing(c));
            }
        }
    }
    const variantsIn = starts.map(() => new Map<string, string[]>());
    const enters = new Set<string>();
    const keyOf = (set: readonly string[]): string => set.join('+');
    for (const el of elements) {
        if (!hasCondition.has(el.id))
            continue;
        const made = new Map<string, AtlasVariant>();
        const inScenes: Array<[
            number,
            AtlasVariant[]
        ]> = [];
        const variant = (set: readonly string[], from: string | undefined, k: number): AtlasVariant => {
            let v = made.get(keyOf(set));
            if (!v)
                made.set(keyOf(set), (v = { id: '', condition: [...set], ...(from ? { from, since: sceneIds[k] } : {}), scenes: [] }));
            return v;
        };
        const everySet: Array<{
            set: string[];
            from: string;
            k: number;
        }> = [];
        for (const k of walk) {
            const before = enter[k].get(el.id);
            const steps: Array<{
                set: string[];
                from?: string;
            }> = [{ set: before?.condition ?? [], from: before?.last }];
            const first = cameIn.get(`${k}|${el.id}`) ?? firstAt.get(`${k}|${el.id}`) ?? -1;
            let madeAt = -1;
            let factMade = false;
            let entered = false;
            for (const e of conditionsIn[k].get(el.id) ?? []) {
                everySet.push({ set: e.set, from: e.record, k });
                const step = { set: e.set, from: e.record };
                if (madeAt >= 0 && (e.at === madeAt || (e.isFact && factMade)))
                    steps[steps.length - 1] = step;
                else if (steps.length === 1 && e.at <= first && steps[0].set.every((c) => e.set.includes(c)) && (e.isFact || inScenes.length || cameIn.has(`${k}|${el.id}`))) {
                    // the first time the script shows an element, a change is one it shows happening: both states are seen (5.11, rule 5)
                    steps[0] = step;
                    entered = true;
                }
                else
                    steps.push(step);
                madeAt = e.at;
                factMade = e.isFact;
                if (entered && steps.length === 1 && !e.isFact && isIn(k, el.id))
                    enters.add(e.record);
            }
            if (!isIn(k, el.id))
                continue;
            const seen: AtlasVariant[] = [];
            for (const s of steps) {
                const v = variant(s.set, s.from, k);
                if (seen[seen.length - 1] !== v)
                    seen.push(v);
            }
            inScenes.push([k, seen]);
        }
        if (!inScenes.length)
            for (const s of everySet)
                variant(s.set, s.from, s.k);
        const numbers = (state.variants![el.id] ??= {});
        const before = new Map((priorOf.get(el.id)?.variants ?? []).map((v) => [keyOf(inOrder(v.condition)), v.id] as const));
        for (const [key, id] of before) {
            const n = Number(id.match(/\.(\d+)$/)?.[1]);
            if (n && numbers[key] === undefined && !Object.values(numbers).includes(n))
                numbers[key] = n;
        }
        const short = el.id.replace(/^el:/, '');
        for (const v of made.values()) {
            const key = keyOf(v.condition);
            numbers[key] ??= Math.max(0, ...Object.values(numbers), ...[...before.values()].map((id) => Number(id.match(/\.(\d+)$/)?.[1] ?? 0))) + 1;
            v.id = before.get(key) ?? `variant:${short}.${numbers[key]}`;
        }
        for (const [k, seen] of inScenes.sort((a, b) => a[0] - b[0])) {
            variantsIn[k].set(el.id, seen.map((v) => v.id));
            for (const v of seen)
                if (!v.scenes.includes(sceneIds[k]))
                    v.scenes.push(sceneIds[k]);
        }
        el.variants = [...made.values()];
    }
    const usesOf = (k: number, id: string): Partial<Record<Use, string[]>> => {
        const first = firstAt.get(`${k}|${id}`) ?? -1;
        const now = usesFrom(k, id, first);
        const was = held(k, id) ? plan.parentScene[k]!.elements.find((x) => lasting(x.element) === id) : undefined;
        if (!was)
            return now;
        const same = (u: Partial<Record<Use, string[]>>) => USE_ATTRIBUTES.every((a) => (u[a] ?? []).join() === (was[a] ?? []).map(lasting).join());
        if (same(now))
            return now;
        const other = [starts[k], ...(usesIn[k].get(id) ?? []).map((e) => e.at)].map((at) => usesFrom(k, id, at)).find(same);
        return other ?? now;
    };
    const usesFrom = (k: number, id: string, first: number): Partial<Record<Use, string[]>> => {
        const before = enter[k].get(id);
        const seq: Record<Use, string[]> = { worn_by: [], held_by: [], location: [] };
        for (const a of USE_ATTRIBUTES) {
            const v = a === 'worn_by' && replaced[k].has(id) ? undefined : before?.[a];
            if (v)
                seq[a].push(v);
        }
        const entered: Record<Use, boolean> = { worn_by: seq.worn_by.length > 0, held_by: seq.held_by.length > 0, location: seq.location.length > 0 };
        const touched: Record<Use, boolean> = { worn_by: false, held_by: false, location: false };
        for (const e of usesIn[k].get(id) ?? []) {
            if (!touched[e.attr] && entered[e.attr] && e.at <= first && e.value !== NONE)
                seq[e.attr] = [];
            touched[e.attr] = true;
            seq[e.attr].push(e.value);
            const other: Use | null = e.value === NONE ? null : e.attr === 'held_by' ? 'location' : e.attr === 'location' ? 'held_by' : null;
            if (other && seq[other].length && seq[other][seq[other].length - 1] !== NONE)
                seq[other].push(NONE);
        }
        const out: Partial<Record<Use, string[]>> = {};
        for (const a of USE_ATTRIBUTES) {
            const list = seq[a].filter((v, i) => v !== seq[a][i - 1]);
            while (list[0] === NONE)
                list.shift();
            if (list.length)
                out[a] = list;
        }
        return out;
    };
    // a parent's record kept in a scene read again says so, for the writer's list to confirm
    for (const e of elements)
        for (const f of e.facts)
            if (keptAgain.has(f.id))
                f.carried = true;
    for (const c of changes) {
        if (keptAgain.has(c.id))
            c.carried = true;
        if (enters.has(c.id))
            c.enters = true;
    }
    retire();
    const place0 = new Map((parent?.world.elements ?? []).map((e, i) => [e.id, i] as const));
    const asMade = new Map(elements.map((e, i) => [e.id, i] as const));
    elements.sort((x, y) => (place0.get(x.id) ?? Infinity) - (place0.get(y.id) ?? Infinity) || (asMade.get(x.id) as number) - (asMade.get(y.id) as number) || 0);
    const order = new Map(elements.map((e, i) => [e.id, i] as const));
    const anyRevision = blocks.some((b) => b.revision);
    const revRank = new Map((input.pagesState?.revisions ?? []).map((r, n) => [r.id, n] as const));
    const pagesState = Object.keys(input.pagesState ?? {}).length ? input.pagesState : null;
    const scenes: AtlasScene[] = starts.map((s, k) => {
        const end = k + 1 < starts.length ? starts[k + 1] : blocks.length;
        const own: string[] = [];
        for (let i = s; i < end; i++)
            if (isBlock[i])
                own.push(prints[i]);
        const h = headings[k];
        const here = new Set([...inPerson[k], ...remote[k].keys()]);
        const when = whenOf.get(k);
        const head = blocks[s];
        const mine: number[] = [];
        for (let i = s; i < end; i++)
            if (isBlock[i])
                mine.push(i);
        const marked = anyRevision ? mine.map((i) => blocks[i].revision ?? null) : [];
        const latest = marked.filter((r): r is string => !!r).sort((a, b) => (revRank.get(b) ?? -1) - (revRank.get(a) ?? -1))[0];
        // words, or characters of a script written without spaces (units.ts); the count says which when it is not all words
        const counted = { n: 0, letters: 0 };
        const count = (kind: string) => mine.filter((i) => blocks[i].kind === kind).reduce((n, i) => {
            const c = countUnits(blocks[i].text);
            counted.n += c.n;
            counted.letters += c.letters;
            return n + c.n;
        }, 0);
        const unitOfCount = (): UnitKind | null => (counted.letters === 0 ? null : counted.letters === counted.n ? 'letters' : 'mixed');
        const was = head.omitted ? plan.parentScene[k] : null;
        if (was) {
            const lastLive = was.omitted ? was.omitted.last_live : parent!.version;
            return { ...structuredClone(was), told_order: k + 1, moment: momentOf[k], ...(head.number ? { scene_number: head.number } : {}), ...(latest ? { revision: latest } : {}), omitted: lastLive ? { last_live: lastLive } : {} };
        }
        const printed = {
            ...(head.number ? { scene_number: head.number } : {}),
            ...(head.omitted ? { omitted: {} } : {}),
            ...(latest ? { revision: latest } : {}),
            ...(head.page ? { pages: { from: head.page, ...(head.pageTo ? { to: head.pageTo } : {}) } } : {}),
            ...(head.omitted ? {} : { length: head.length ?? { eighths: estimateEighths(blocks.slice(s, end)), by: 'lines' as const } }),
            ...(head.omitted ? {} : (() => {
                const action = count('action');
                const dialogue = count('dialogue');
                const unit = unitOfCount();
                return { word_count: { action, dialogue, ...(unit ? { unit } : {}) } };
            })()),
            ...(anyRevision ? { block_revisions: marked } : {}),
        };
        return {
            id: sceneIds[k],
            told_order: k + 1,
            heading: { ...(h.setting ? { setting: h.setting } : {}), ...(placeOfScene[k] ? { place: placeOfScene[k]!.id } : {}), ...(h.time ? { time: h.time } : {}) },
            moment: momentOf[k],
            ...(when ? { when } : {}),
            hash: scenePrint(own),
            blocks: own,
            elements: [...here]
                .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
                .map((element) => {
                const v = variantsIn[k].get(element);
                return {
                    element,
                    ...(inPerson[k].has(element) ? {} : { presence: PRESENCE.filter((m) => remote[k].get(element)!.has(m)) }),
                    ...(v && v.length ? { variants: v } : {}),
                    ...usesOf(k, element),
                    ...(carriedIn[k].has(element) ? { carried: true as const } : {}),
                };
            }),
            ...printed,
        };
    });
    const gone = parent ? elements.filter((e) => e.status === 'retired' && priorOf.get(e.id)?.status !== 'retired') : known.filter((x) => !claimed.has(x.id));
    tally.knownGone = gone.length;
    if (gone.length)
        notes.push(`On record before and not in this version: ${gone.map((x) => `"${x.names[0]}"`).join(', ')}.`);
    // 5.12: an omitted scene keeps its records as they were when it was live: the elements it holds stay as they were,
    // and the facts and changes that cite it are carried unchanged
    const omittedIds = new Set(scenes.filter((x) => x.omitted?.last_live && parent?.world.scenes.some((p) => p.id === x.id)).map((x) => x.id));
    if (parent && omittedIds.size) {
        const held = new Set(scenes.filter((x) => omittedIds.has(x.id)).flatMap((x) => x.elements.flatMap((e) => [e.element, ...(e.worn_by ?? []), ...(e.held_by ?? []), ...(e.location ?? [])])));
        const cited = (c?: Citation) => !!c && omittedIds.has(c.scene);
        elements.forEach((e, n) => {
            const before = parent.world.elements.find((b) => b.id === e.id);
            if (!before)
                return;
            if (e.status === 'retired' && held.has(e.id) && !before.status) {
                elements[n] = structuredClone(before);
                return;
            }
            for (const f of before.facts)
                if (cited(f.cite) && !e.facts.some((x) => x.id === f.id))
                    e.facts.push(structuredClone(f));
        });
        for (const c of parent.world.changes)
            if (omittedIds.has(c.origin) && !changes.some((x) => x.id === c.id))
                changes.push(structuredClone(c));
        const was = notes.findIndex((x) => x.startsWith('On record before and not in this version: '));
        if (was >= 0) {
            const still = gone.filter((e) => elements.some((x) => x.id === e.id && x.status === 'retired'));
            tally.knownGone = still.length;
            if (still.length)
                notes[was] = `On record before and not in this version: ${still.map((x) => `"${x.names[0]}"`).join(', ')}.`;
            else
                notes.splice(was, 1);
        }
    }
    // a cause that is no longer in the scene goes, and the change stays
    for (const c of changes)
        if (c.cause && !scenes.find((x) => x.id === c.origin)?.elements.some((x) => x.element === c.cause))
            delete c.cause;
    const atlas: Atlas = {
        arclive: '0.2.0',
        document: 'atlas',
        id: state.atlas,
        version: String(state.version),
        issuer: { id: input.issuer.id, ...(input.issuer.name ? { name: input.issuer.name } : {}), ...(input.issuer.with_writer === false ? { with_writer: false as const } : {}) },
        ...(parent ? { parent: { id: parent.id, version: parent.version, fingerprint: input.priorPrint ?? documentPrint(parent), salt: saltKept ? ('kept' as const) : ('new' as const) } } : {}),
        ...(corrections.length ? { corrections } : {}),
        work: {
            title: input.title,
            kind: input.kind,
            language: input.language,
            script: { hash: scenePrint(prints.filter(Boolean)), recipe: FINGERPRINT_RECIPE, ...(input.draft !== null ? { draft: String(input.draft) } : {}), ...(pagesState ? { pages_state: pagesState } : {}) },
        },
        world: { attribute_list: ATLAS_ATTRIBUTES_VERSION, elements, scenes, moments: moments.map((g, n) => ({ id: momentId(g), story_order: n + 1 })), changes },
    };
    return { atlas, state, dropped, notes, unlisted, tally, conditionRecords };
    function addWorld(): AtlasElement {
        const before = (input.prior?.world.elements ?? []).find((e) => e.kind === 'world-rule');
        const el: AtlasElement = { id: before?.id ?? `el:${randomBytes(4).toString('hex')}`, kind: 'world-rule', names: ['world'], facts: [] };
        elements.push(el);
        work.set(el.id, { el, condition: [] });
        return el;
    }
    function firstSeenBefore(): void {
        if (!parent)
            return;
        const steps = new Map<string, {
            facts: number;
            changes: Set<number>;
            first: number;
        }>();
        const tick = (c: Citation, el: string, attribute: string, isFact: boolean) => {
            if (attribute !== 'condition')
                return;
            const key = `${c.scene}|${el}`;
            const s = steps.get(key) ?? { facts: 0, changes: new Set<number>(), first: Infinity };
            if (isFact)
                s.facts = 1;
            else
                s.changes.add(c.line);
            s.first = Math.min(s.first, c.line);
            steps.set(key, s);
        };
        for (const e of parent.world.elements)
            for (const f of e.facts)
                if (f.cite && (f.grade !== 'implied' || f.confirmed))
                    tick(f.cite, e.id, f.attribute, true);
        for (const c of parent.world.changes)
            tick(c.evidence, c.element, c.attribute, false);
        fixed.forEach((same, k) => {
            if (!same)
                return;
            const before = plan.parentScene[k] as AtlasScene;
            for (const x of before.elements) {
                if (x.carried)
                    continue;
                const s = steps.get(`${before.id}|${x.element}`);
                if (s)
                    cameIn.set(`${k}|${lasting(x.element)}`, (x.variants?.length ?? 0) > s.facts + s.changes.size ? starts[k] : blockAt(k, s.first));
            }
        });
    }
    function findQuote(k: number, quote: string | undefined): number {
        const q = wordsOf(quote ?? '');
        const end = k + 1 < starts.length ? starts[k + 1] : blocks.length;
        for (let i = starts[k]; q && i < end; i++)
            if (startsAt(i, q))
                return i;
        return -1;
    }
    function carryRecords(): void {
        if (!parent)
            return;
        const sceneOfId = new Map(parent.world.scenes.map((s) => [s.id, s] as const));
        const stands = (c: Citation, keep: boolean): number => {
            const k = sceneAt.get(c.scene);
            if (k !== undefined && fixed[k])
                return blockAt(k, c.line);
            if (!keep)
                return -1;
            const print = saltKept ? sceneOfId.get(c.scene)?.blocks[c.line - 1] : undefined;
            const here = prints.map((p, i) => i).filter((i) => isBlock[i] && sceneOfBlock[i] >= 0 && !fixed[sceneOfBlock[i]] && (print ? prints[i] === print : !!c.quote && startsAt(i, wordsOf(c.quote)) > 0));
            return here.find((i) => sceneOfBlock[i] === k) ?? here[0] ?? -1;
        };
        const line = (type: PassLine['type'], el: string, attribute: string, rest: Partial<PassLine>): PassLine => ({ n: 0, type, raw: `${type} ${el} ${attribute} (carried)`, word: attribute, handle: el, also: [], heads: [], same: [], ...rest });
        // KEEP WHAT IS STILL ON THE PAGE: in a scene read again, a parent's record
        // whose quoted words still stand in that scene is kept, unless the new readings contradict it: a new record of
        // the same element's same attribute at the same line. When the new record agrees, it is the one kept (found
        // again); when it differs, the new reading stands. A kept record is then checked as a new line is, so one that
        // would change nothing is dropped.
        const said = new Set<string>();
        for (const l of lines) {
            if (!(l.type === 'F' || l.type === 'C' || l.type === 'I') || !l.at || l.at > blocks.length || !l.word || !l.handle)
                continue;
            const el = l.handle === WORLD_NAME ? 'WORLD' : byHandle.get(l.handle)?.id;
            if (el && sceneOfBlock[l.at - 1] >= 0)
                said.add(`${lasting(el)}|${l.word}|${l.at - 1}`);
        }
        const stillThere = (c: Citation): number => {
            const k = sceneAt.get(c.scene);
            if (k === undefined || fixed[k] || !c.quote)
                return -1;
            const q = wordsOf(c.quote);
            const end = k + 1 < starts.length ? starts[k + 1] : blocks.length;
            for (let i = starts[k]; q && i < end; i++)
                if (startsAt(i, q) > 0)
                    return i;
            return -1;
        };
        const keepAgain = (c: Citation, el: string, attribute: string): number => {
            const at = stillThere(c);
            return at >= 0 && !said.has(`${el}|${attribute}|${at}`) ? at : -1;
        };
        const isUse = (a: string): boolean => (USE_ATTRIBUTES as readonly string[]).includes(a);
        const gone = (v: unknown): boolean => typeof v === 'string' && takenOut.has(v);
        for (const e of parent.world.elements) {
            const id = lasting(e.id);
            const own = work.get(id)?.el;
            if (e.kind !== 'world-rule' && !own)
                continue;
            if (own)
                byHandle.set(id, own);
            const handle = e.kind === 'world-rule' ? WORLD_NAME : id;
            for (const f of e.facts) {
                const keep = f.by === 'writer' || f.grade === 'declared' || f.confirmed === true;
                if (!f.cite) {
                    (e.kind === 'world-rule' ? (world ?? (world = addWorld())) : work.get(id)?.el)?.facts.push({ ...f });
                    continue;
                }
                let at = stands(f.cite, keep);
                const again = at < 0 && !keep && f.grade !== 'declared' ? keepAgain(f.cite, e.kind === 'world-rule' ? 'WORLD' : id, f.attribute) : -1;
                if (again >= 0)
                    at = again;
                if (at < 0)
                    continue;
                if (!keep && (rejectedIds.has(f.id) || rejectedHere(id, f.attribute, f.value, at))) {
                    if (!rejectedIds.has(f.id))
                        corrections.push({ op: 'drop', target: f.id, reason: 'rejected', cite: { ...cite(at, f.cite.quote), block: prints[at] }, by: 'writer', record: { element: id, attribute: f.attribute, value: f.value } });
                    continue;
                }
                const words = typeof f.value === 'string' && !isUse(f.attribute);
                const l = line(f.grade === 'implied' ? 'I' : 'F', handle, f.attribute, {
                    ...(words ? { val: f.value as string } : { to: Array.isArray(f.value) ? f.value.join('+') : lasting(f.value) }),
                    ...(f.of ? { of: lasting(f.of) } : {}),
                    q: f.cite.quote ?? '',
                });
                if (gone(f.value) || gone(f.of))
                    continue;
                byScene[sceneOfBlock[at]].push({ l, at, fact: f, ...(again >= 0 ? { again: true as const } : {}) });
                if (again >= 0)
                    keptAgain.add(f.id);
                else
                    tally.recordsCarried++;
                if (words)
                    factKeys.add(`${id}|${f.attribute}|${wordsOf(f.value as string)}`);
                else if (f.grade === 'implied')
                    factKeys.add(`${id}|implied|${sceneOfBlock[at]}|${inOrder(f.value as string[]).join('+')}`);
            }
        }
        for (const c of parent.world.changes) {
            let at = stands(c.evidence, false);
            const again = at < 0 ? keepAgain(c.evidence, lasting(c.element), c.attribute) : -1;
            if (again >= 0)
                at = again;
            if (at < 0 || rejectedIds.has(c.id) || gone(c.element) || gone(c.result))
                continue;
            const id = lasting(c.element);
            let rest: Partial<PassLine>;
            if (Array.isArray(c.result)) {
                const [was, is] = [c.prior as string[], c.result];
                const gain = is.filter((x) => !was.includes(x));
                const over = was.filter((x) => !is.includes(x));
                rest = gain.length || over.length ? { ...(gain.length ? { to: gain.join('+') } : {}), ...(over.length ? { off: over.join('+') } : {}) } : { to: is.join('+') || NONE };
                const turned = rejectedHere(id, c.attribute, gain, at) && (!over.length || over.every((x) => rejectedHere(id, c.attribute, [], at, x)));
                if (turned) {
                    corrections.push({ op: 'drop', target: c.id, reason: 'rejected', cite: { ...cite(at, c.evidence.quote), block: prints[at] }, by: 'writer', record: { element: id, attribute: c.attribute, value: gain, ...(over.length ? { off: over } : {}) } });
                    continue;
                }
            }
            else {
                if (rejectedHere(id, c.attribute, c.result, at)) {
                    corrections.push({ op: 'drop', target: c.id, reason: 'rejected', cite: { ...cite(at, c.evidence.quote), block: prints[at] }, by: 'writer', record: { element: id, attribute: c.attribute, value: c.result } });
                    continue;
                }
                rest = { to: lasting(c.result) };
            }
            byScene[sceneOfBlock[at]].push({ l: line('C', id, c.attribute, { ...rest, q: c.evidence.quote ?? '' }), at, change: c, ...(again >= 0 ? { again: true as const } : {}) });
            if (again >= 0)
                keptAgain.add(c.id);
            else
                tally.recordsCarried++;
        }
    }
    function causeOf(change?: AtlasChange): { cause?: string } {
        return change?.cause ? { cause: lasting(change.cause) } : {};
    }
    function recordId(kind: 'fact' | 'change', el: string, attribute: string, value: Value, quote: string, k: number): string {
        const same = (v: Value): string => (Array.isArray(v) ? v.join('+') : wordsOf(v));
        const was = fixed[k] ? [] : (formerly.get(sceneIds[k]) ?? []).filter((r) => !takenRecords.has(r.id) && r.kind === kind && lasting(r.element) === el && r.attribute === attribute);
        const found = was.find((r) => same(r.value) === same(value) && wordsOf(r.quote) === wordsOf(quote)) ?? was.find((r) => same(r.value) === same(value)) ?? was.find((r) => wordsOf(r.quote) === wordsOf(quote) && attribute === 'condition' && kind === 'change');
        let id = found?.id ?? '';
        while (!id || takenRecords.has(id))
            id = `${kind}:${randomBytes(4).toString('hex')}`;
        takenRecords.add(id);
        return id;
    }
    function listAdded(l: PassLine, id: string, at: number): void {
        if (added.has(l) && fixed[sceneOfBlock[at]])
            corrections.push({ op: 'add', target: id, reason: 'missing', cite: { ...cite(at, l.q), block: prints[at] }, by: PASS_ENVOY });
    }
    function rejectedHere(el: string, attribute: string, value: Value, at: number, over?: string): boolean {
        return rejected.some((r) => {
            if (r.at < 0 || !r.c.record || r.c.record.element !== el || r.c.record.attribute !== attribute)
                return false;
            if (r.at !== at && sceneOfBlock[r.at] !== sceneOfBlock[at])
                return false;
            const v = r.c.record.value;
            if (over)
                return !!r.c.record.off?.includes(over);
            if (Array.isArray(v))
                return Array.isArray(value) && value.length > 0 && value.every((c) => v.includes(c));
            return typeof value === 'string' && typeof v === 'string' && wordsOf(v) === wordsOf(value);
        });
    }
    function rejectedWhen(k: number, relation: string, at: number): boolean {
        return rejected.some((r) => r.at >= 0 && r.c.record?.attribute === 'when' && r.c.record.value === relation && (r.at === at || sceneOfBlock[r.at] === k));
    }
    function retire(): void {
        if (!parent)
            return;
        const inUse = new Set<string>();
        inPerson.forEach((set) => set.forEach((id) => inUse.add(id)));
        remote.forEach((map) => map.forEach((_, id) => inUse.add(id)));
        for (const c of changes)
            for (const id of [c.element, c.prior, c.result, c.cause])
                if (typeof id === 'string')
                    inUse.add(id);
        for (const e of elements)
            for (const f of e.facts)
                for (const id of [e.id, f.of, f.value])
                    if (typeof id === 'string')
                        inUse.add(id);
        for (const e of elements) {
            const before = priorOf.get(e.id);
            if (!before || e.kind === 'world-rule' || e.names.length || inUse.has(e.id))
                continue;
            e.status = 'retired';
            delete e.variants;
            delete e.within;
        }
        const out = new Set(elements.filter((e) => e.status === 'retired').map((e) => e.id));
        for (const e of elements) {
            if (!e.member_of)
                continue;
            e.member_of = e.member_of.filter((id) => !out.has(id));
            if (!e.member_of.length || e.status)
                delete e.member_of;
        }
        const worldBefore = parent.world.elements.find((e) => e.kind === 'world-rule');
        if (worldBefore && !world)
            addWorld().status = 'retired';
        for (const before of parent.world.elements) {
            const el = work.get(before.id)?.el;
            if (el && !el.names.length)
                el.names.push(...before.names);
            if (el || before.kind === 'world-rule')
                continue;
            const into = mergedInto.get(before.id) ?? before.merged_into;
            elements.push({ id: before.id, kind: before.kind, ...(before.subtype ? { subtype: before.subtype } : {}), names: [...before.names], facts: [], status: 'retired', ...(into ? { merged_into: into } : {}), ...(before.split_from ? { split_from: before.split_from } : {}) });
        }
        for (const e of elements) {
            const outer = priorOf.get(e.id)?.within;
            const to = outer ? work.get(lasting(outer))?.el : undefined;
            if (e.kind === 'place' && !e.status && !e.within && to && !to.status && to !== e)
                e.within = to.id;
            if (e.within && elements.find((x) => x.id === e.within)?.status === 'retired')
                delete e.within;
        }
    }
}
export interface GuardFinding {
    path: string;
    value: string;
    why: string;
}
const ID = /^[a-zA-Z][a-zA-Z0-9+.-]*:.+$/;
const FINGERPRINT = /^(sha256|hmac-sha256):[0-9a-f]{64}$/;
const WHOLE = /^[0-9]+$/;
type Check = (value: string, ctx: {
    pages: string[];
    title: string;
    chain: unknown[];
    parent: Atlas | null;
    /** the parent's fingerprint as it was handed over, when the parent given had its quotes put back (5.2) */
    parentPrint?: string;
    who: Issuer;
}) => string | null;
const label = (v: string): string | null => (/^[A-Za-z0-9][A-Za-z0-9.\-]{0,15}$/.test(v) ? null : 'a label as printed: letters, digits, a full stop or a hyphen, at most 16');
const oneOf = (...allowed: string[]): Check => (v) => (allowed.includes(v) ? null : `not one of ${allowed.join(', ')}`);
const isId: Check = (v) => (ID.test(v) ? null : 'not an id');
const isPrint: Check = (v) => (FINGERPRINT.test(v) ? null : 'not a fingerprint');
const fromPages: Check = (v, { pages }) => {
    const q = wordsOf(v);
    if (!q)
        return 'no words';
    for (let i = 0; i < pages.length; i++) {
        let joined = pages[i];
        if (!joined)
            continue;
        if (holds(joined, q))
            return null;
        let taken = 1;
        for (let j = i + 1; j < pages.length && taken < 5; j++) {
            if (!pages[j])
                continue;
            joined = `${joined} ${pages[j]}`;
            taken++;
            if (holds(joined, q))
                return null;
        }
    }
    return 'these words are not on the pages';
};
const whoRead: Check = (v, { chain, parent, who }) => {
    if (v === 'script' || v === who.envoy)
        return null;
    const id = (chain[chain.length - 1] as {
        id?: string;
    }).id;
    const there = parent && (id ? parent.world.elements.some((e) => e.facts.some((f) => f.id === id && f.by === v)) : parent.world.scenes.some((s) => s.when?.by === v));
    return there ? null : `not script or ${who.envoy}, and no record of the parent has it`;
};
const insideQuote = (quoteOf: (chain: unknown[]) => string | undefined): Check => (v, ctx) => {
    const base = fromPages(v, ctx);
    if (base)
        return base;
    const quote = quoteOf(ctx.chain);
    return quote !== undefined && !holds(wordsOf(quote), wordsOf(v)) ? 'these words are not inside the cited quote' : null;
};
const RULES: Array<[
    RegExp,
    Check
]> = [
    [/^arclive$/, oneOf('0.2.0')],
    [/^document$/, oneOf('atlas')],
    [/^id$/, isId],
    [/^version$/, (v) => (WHOLE.test(v) ? null : 'not a whole number')],
    [/^issuer\.id$/, (v, { who }) => (v === who.id ? null : 'not this issuer')],
    [/^issuer\.name$/, (v, { who }) => (v === who.name ? null : 'not this issuer')],
    [/^parent\.id$/, (v, ctx) => (ctx.parent ? (v === ctx.parent.id ? null : "not the parent's id") : isId(v, ctx))],
    [/^parent\.version$/, (v, { parent }) => (parent ? (v === parent.version ? null : "not the parent's version") : WHOLE.test(v) ? null : 'not a whole number')],
    [/^parent\.fingerprint$/, (v, { parent, parentPrint }) => (parent && v !== (parentPrint ?? documentPrint(parent)) ? "not the parent's fingerprint" : FINGERPRINT.test(v) ? null : 'not a fingerprint')],
    [/^parent\.salt$/, oneOf('kept', 'new')],
    [/^corrections\[\]\.op$/, oneOf('retire', 'merge', 'split', 'kind', 'drop', 'add')],
    [/^corrections\[\]\.(target|into|new)$/, isId],
    [/^corrections\[\]\.reason$/, oneOf('not_in_script', 'same_thing', 'two_things', 'wrong_kind', 'not_stated', 'missing', 'rejected')],
    [/^corrections\[\]\.by$/, (v, { who }) => (v === 'writer' || v === who.envoy ? null : 'not the writer or this issuer')],
    [/^corrections\[\]\.cite\.scene$/, isId],
    [/^corrections\[\]\.cite\.quote$/, fromPages],
    [/^corrections\[\]\.cite\.block$/, isPrint],
    [/^corrections\[\]\.record\.element$/, isId],
    [/^corrections\[\]\.record\.attribute$/, oneOf(...ELEMENT_ATTRIBUTES, ...WORLD_ATTRIBUTES, 'when', 'element')],
    [
        /^corrections\[\]\.record\.value$/,
        (v, ctx) => {
            const a = (ctx.chain[ctx.chain.length - 1] as RejectedRecord).attribute;
            if (a === 'when')
                return oneOf('before', 'after', 'same')(v, ctx);
            if ((USE_ATTRIBUTES as readonly string[]).includes(a))
                return v === NONE ? null : isId(v, ctx);
            return fromPages(v, ctx);
        },
    ],
    [/^corrections\[\]\.record\.(value|off)\[\]$/, oneOf(...CONDITIONS)],
    [/^work\.title$/, (v, { title }) => (wordsOf(v) === wordsOf(title) ? null : 'not the project title')],
    [/^work\.kind$/, oneOf('feature', 'short', 'series', 'micro-series', 'episode', 'other')],
    [/^work\.language$/, (v) => (/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(v) ? null : 'not a language tag')],
    [/^work\.depth$/, oneOf('pages', 'inventory', 'states')],
    [/^work\.made\.(scenes|elements|appearances|states|essential)$/, oneOf('rules', 'person', 'model', 'mix')],
    [/^work\.script\.hash$/, isPrint],
    [/^work\.script\.draft$/, (v) => (v.trim() && v.length <= 60 && !/[\r\n]/.test(v) ? null : 'not a label of one line, 60 characters or fewer')],
    [/^world\.attribute_list$/, (v) => (/^[0-9]+\.[0-9]+$/.test(v) ? null : 'not a version number')],
    [/^world\.elements\[\]\.id$/, isId],
    [/^world\.elements\[\]\.status$/, oneOf('retired')],
    [/^world\.elements\[\]\.(merged_into|split_from)$/, isId],
    [/^world\.elements\[\]\.kind$/, oneOf('character', 'place', 'thing', 'clothing', 'group', 'action', 'sound', 'event', 'world-rule')],
    [/^world\.elements\[\]\.essential_by$/, oneOf('rules', 'person', 'model')],
    [/^world\.elements\[\]\.by$/, oneOf('writer')],
    [/^world\.elements\[\]\.member_of\[\]$/, isId],
    [/^world\.elements\[\]\.renamed\[\]\.from$/, (v) => (v.trim() && v.length <= 200 && !/[\r\n]/.test(v) ? null : 'not a name of one line')],
    [/^world\.elements\[\]\.renamed\[\]\.atlas$/, isId],
    [/^world\.elements\[\]\.renamed\[\]\.atlas_version$/, (v) => (WHOLE.test(v) ? null : 'not a whole number')],
    [/^world\.elements\[\]\.renamed\[\]\.confirmed_by$/, oneOf('writer', 'production')],
    [/^world\.elements\[\]\.subtype$/, oneOf('vehicle', 'furnishing', 'greenery')],
    [
        /^world\.elements\[\]\.names\[\]$/,
        (v, ctx) => {
            const el = ctx.chain[ctx.chain.length - 1] as {
                id?: string;
                kind?: string;
            };
            if (el.kind === 'world-rule')
                return oneOf('world')(v, ctx);
            if (ctx.parent?.world.elements.find((e) => e.id === el.id)?.names.includes(v))
                return null;
            return fromPages(v, ctx);
        },
    ],
    [/^world\.elements\[\]\.facts\[\]\.id$/, isId],
    [/^world\.elements\[\]\.within$/, isId],
    [/^world\.elements\[\]\.facts\[\]\.attribute$/, oneOf(...ELEMENT_ATTRIBUTES, ...WORLD_ATTRIBUTES)],
    [
        /^world\.elements\[\]\.facts\[\]\.value$/,
        (v, ctx) => {
            const fact = ctx.chain[ctx.chain.length - 1] as {
                attribute?: string;
                cite?: Citation;
            };
            if ((USE_ATTRIBUTES as readonly string[]).includes(fact.attribute ?? ''))
                return isId(v, ctx);
            if (fact.attribute === 'condition')
                return 'a condition is a list of fixed choices';
            return insideQuote(() => fact.cite?.quote)(v, ctx);
        },
    ],
    [/^world\.elements\[\]\.facts\[\]\.value\[\]$/, (v, ctx) => ((ctx.chain[ctx.chain.length - 1] as {
            attribute?: string;
        }).attribute === 'condition' ? oneOf(...CONDITIONS)(v, ctx) : 'only a condition is a list')],
    [/^world\.elements\[\]\.variants\[\]\.(id|from|since)$/, isId],
    [/^world\.elements\[\]\.variants\[\]\.scenes\[\]$/, isId],
    [/^world\.elements\[\]\.variants\[\]\.condition\[\]$/, oneOf(...CONDITIONS)],
    [/^world\.elements\[\]\.facts\[\]\.of$/, isId],
    [/^world\.elements\[\]\.facts\[\]\.grade$/, oneOf('stated', 'implied')],
    [/^world\.elements\[\]\.facts\[\]\.by$/, whoRead],
    [/^world\.elements\[\]\.facts\[\]\.cite\.scene$/, isId],
    [/^world\.elements\[\]\.facts\[\]\.cite\.quote$/, fromPages],
    [/^world\.scenes\[\]\.id$/, isId],
    [/^world\.scenes\[\]\.heading\.setting$/, oneOf('INT', 'EXT', 'INT/EXT')],
    [/^world\.scenes\[\]\.heading\.place$/, isId],
    [/^world\.scenes\[\]\.heading\.time$/, fromPages],
    [/^world\.scenes\[\]\.moment$/, isId],
    [/^world\.scenes\[\]\.hash$/, isPrint],
    [/^world\.scenes\[\]\.blocks\[\]$/, isPrint],
    [/^world\.scenes\[\]\.elements\[\]\.element$/, isId],
    [/^world\.scenes\[\]\.elements\[\]\.variants\[\]$/, isId],
    [/^world\.scenes\[\]\.elements\[\]\.presence\[\]$/, oneOf(...PRESENCE)],
    [/^world\.scenes\[\]\.elements\[\]\.(worn_by|held_by|location)\[\]$/, (v, ctx) => (v === NONE ? null : isId(v, ctx))],
    // 5.12: labels and set names as the file prints them, short, and nothing from the pages' words
    [/^world\.scenes\[\]\.(scene_number|pages\.from|pages\.to)$/, label],
    [/^world\.scenes\[\]\.(revision|block_revisions\[\])$/, label],
    [/^world\.scenes\[\]\.omitted\.last_live$/, (v) => (/^\d+$/.test(v) ? null : 'a version number')],
    [/^world\.scenes\[\]\.length\.by$/, oneOf('file', 'layout', 'lines')],
    [/^work\.script\.pages_state\.(current|revisions\[\]\.id|pages\[\]\.label|pages\[\]\.revision)$/, label],
    [/^work\.script\.pages_state\.revisions\[\]\.(label|date)$/, (v) => (v.length <= 40 && !/\n/.test(v) ? null : 'a set name or date of at most 40 characters on one line')],
    [/^citations$/, oneOf('by-block')],
    [/^world\.scenes\[\]\.when\.relation$/, oneOf('before', 'after', 'same')],
    [/^world\.scenes\[\]\.when\.of$/, isId],
    [/^world\.scenes\[\]\.when\.grade$/, oneOf('stated', 'implied')],
    [/^world\.scenes\[\]\.when\.by$/, whoRead],
    [/^world\.scenes\[\]\.when\.cite\.scene$/, isId],
    [/^world\.scenes\[\]\.when\.cite\.quote$/, fromPages],
    [/^world\.moments\[\]\.id$/, isId],
    [/^world\.changes\[\]\.id$/, isId],
    [/^world\.changes\[\]\.element$/, isId],
    [/^world\.changes\[\]\.attribute$/, oneOf(...USE_ATTRIBUTES, 'condition')],
    [
        /^world\.changes\[\]\.(prior|result)$/,
        (v, ctx) => {
            const change = ctx.chain[ctx.chain.length - 1] as {
                attribute?: string;
            };
            if (change.attribute === 'condition')
                return 'a condition is a list of fixed choices';
            return v === NONE || v === UNSTATED ? null : isId(v, ctx);
        },
    ],
    [/^world\.changes\[\]\.(prior|result)\[\]$/, (v, ctx) => ((ctx.chain[ctx.chain.length - 1] as {
            attribute?: string;
        }).attribute === 'condition' ? oneOf(...CONDITIONS)(v, ctx) : 'only a condition is a list')],
    [/^world\.changes\[\]\.(at|origin|cause)$/, isId],
    [/^world\.changes\[\]\.evidence\.scene$/, isId],
    [/^world\.changes\[\]\.evidence\.quote$/, fromPages],
    [/^world\.changes\[\]\.verification$/, oneOf('script')],
];
/** An omitted scene the parent held with the same id, heading, fingerprints and entries. */
function omittedAsBefore(s: AtlasScene, parent: Atlas | null): boolean {
    const was = parent?.world.scenes.find((x) => x.id === s.id);
    if (!was)
        return false;
    const same = (x: AtlasScene) => JSON.stringify([x.heading, x.hash, x.blocks, x.elements]);
    return same(was) === same(s) && /^\d+$/.test(s.omitted?.last_live ?? '');
}
/** A fact or change that cites a scene now omitted, carried exactly as the parent held it. */
function carriedFromOmitted(r: { id: string }, atlas: Atlas, parent: Atlas | null): boolean {
    if (!parent)
        return false;
    const omitted = new Set(atlas.world?.scenes?.filter((s) => s.omitted?.last_live && omittedAsBefore(s, parent)).map((s) => s.id) ?? []);
    const was = [...parent.world.elements.flatMap((e) => e.facts), ...parent.world.changes].find((x) => x.id === r.id) as { cite?: Citation; origin?: string } | undefined;
    const scene = was?.cite?.scene ?? was?.origin;
    return !!was && !!scene && omitted.has(scene) && JSON.stringify(was) === JSON.stringify(r);
}
/** An element held only by omitted scenes, kept exactly as the parent held it. */
function keptForOmitted(e: AtlasElement, atlas: Atlas, parent: Atlas | null): boolean {
    const was = parent?.world.elements.find((x) => x.id === e.id);
    if (!was || JSON.stringify(was) !== JSON.stringify(e))
        return false;
    const live = (atlas.world?.scenes ?? []).filter((s) => !s.omitted);
    return !live.some((s) => s.elements.some((x) => x.element === e.id));
}
export function guardAtlas(atlas: unknown, blocks: readonly Pick<ScriptBlock, 'text'>[], title: string, who: Issuer, prior: PriorWorld | Atlas | null = null, parentPrint?: string): GuardFinding[] {
    const parent = wholeAtlas(prior);
    const declared = new Set((parent?.world.elements ?? []).flatMap((e) => e.facts.filter((f) => f.by === 'writer' || f.grade === 'declared').map((f) => f.id)));
    const pages = blocks.map((b) => wordsOf(b.text));
    const findings: GuardFinding[] = [];
    const walk = (node: unknown, path: string, chain: unknown[]) => {
        if (path === 'world.elements[].facts[]' && declared.has((node as AtlasFact).id))
            return;
        if (path === 'proof')
            return;
        // what an implementer added under its own label is its own, and the issuer neither reads nor checks it (14)
        if (path === 'extensions' || path.endsWith('.extensions') || path === 'structures' || path === 'detached')
            return;
        // 5.12: an omitted scene keeps what it held when it was live; its words were checked then, on those pages
        if (path === 'world.scenes[]' && (node as AtlasScene).omitted?.last_live && omittedAsBefore(node as AtlasScene, parent))
            return;
        if ((path === 'world.elements[].facts[]' || path === 'world.changes[]') && carriedFromOmitted(node as { id: string }, atlas as Atlas, parent))
            return;
        if (path === 'world.elements[]' && keptForOmitted(node as AtlasElement, atlas as Atlas, parent))
            return;
        if (typeof node === 'string') {
            const rule = RULES.find(([re]) => re.test(path));
            const why = rule ? rule[1](node, { pages, title, chain, parent, who, ...(parentPrint ? { parentPrint } : {}) }) : 'no rule allows a string here';
            if (why)
                findings.push({ path, value: node.slice(0, 120), why });
        }
        else if (typeof node === 'number') {
            if (!Number.isInteger(node))
                findings.push({ path, value: String(node), why: 'not a whole number' });
        }
        else if (Array.isArray(node)) {
            node.forEach((child) => walk(child, `${path}[]`, chain));
        }
        else if (node && typeof node === 'object') {
            for (const [k, child] of Object.entries(node))
                walk(child, path ? `${path}.${k}` : k, [...chain, node]);
        }
        else if (node !== null && typeof node !== 'boolean') {
            findings.push({ path, value: String(node), why: 'not a kind of value an Atlas holds' });
        }
    };
    walk(atlas, '', []);
    const a = atlas as Partial<Atlas>;
    const els = a.world?.elements ?? [];
    const known = {
        element: new Set(els.map((e) => e.id)),
        variant: new Map(els.flatMap((e) => (e.variants ?? []).map((v) => [v.id, e.id] as const))),
        scene: new Set((a.world?.scenes ?? []).map((s) => s.id)),
        moment: new Set((a.world?.moments ?? []).map((m) => m.id)),
        record: new Set([...els.flatMap((e) => e.facts.map((f) => f.id)), ...(a.world?.changes ?? []).map((c) => c.id)]),
    };
    const need = (ok: boolean, path: string, value: unknown, why: string) => {
        if (!ok)
            findings.push({ path, value: String(value).slice(0, 120), why });
    };
    const elementOrNone = (v: unknown) => typeof v !== 'string' || v === NONE || v === UNSTATED || known.element.has(v);
    els.forEach((e) => {
        if (e.within)
            need(known.element.has(e.within), 'world.elements[].within', e.within, 'no element has this id');
        need(e.names.length > 0, 'world.elements[].names', e.id, 'an element has a name');
        for (const id of e.member_of ?? [])
            need(id !== e.id && els.some((x) => x.id === id && (x.kind === 'group' || x.is_kind)), 'world.elements[].member_of[]', id, 'an element is one of a group or a kind that is here, and never of itself');
        need(!e.essential === !e.essential_by, 'world.elements[].essential_by', e.essential_by, 'an essential element says who tagged it, and no other does');
        if (e.merged_into)
            need(e.status === 'retired' && els.some((x) => x.id === e.merged_into && !x.status), 'world.elements[].merged_into', e.merged_into, 'a merged element is retired and names one that is not');
        if (e.status)
            need(!e.facts.length && !e.variants?.length, 'world.elements[].status', e.id, 'a retired element has no records');
        for (const f of e.facts) {
            if (declared.has(f.id))
                continue;
            need(known.scene.has(f.cite.scene), 'world.elements[].facts[].cite.scene', f.cite.scene, 'no scene has this id');
            if (f.of)
                need(known.element.has(f.of), 'world.elements[].facts[].of', f.of, 'no element has this id');
            if ((USE_ATTRIBUTES as readonly string[]).includes(f.attribute))
                need(elementOrNone(f.value), 'world.elements[].facts[].value', f.value, 'no element has this id');
            if (f.grade === 'implied')
                need(f.attribute === 'condition' && typeof f.confirmed === 'boolean' && f.by !== 'script', 'world.elements[].facts[].grade', f.grade, 'an implied fact is a condition, says whether it is confirmed, and names who read it');
            else
                need(f.confirmed === undefined && f.by === 'script', 'world.elements[].facts[].grade', f.grade, 'a stated fact is the script\'s and carries no confirmation');
        }
        for (const v of e.variants ?? []) {
            if (v.from)
                need(known.record.has(v.from), 'world.elements[].variants[].from', v.from, 'no fact or change has this id');
            if (v.since)
                need(known.scene.has(v.since), 'world.elements[].variants[].since', v.since, 'no scene has this id');
            for (const s of v.scenes)
                need(known.scene.has(s), 'world.elements[].variants[].scenes[]', s, 'no scene has this id');
        }
        const sets = (e.variants ?? []).map((v) => v.condition.join('+'));
        need(new Set(sets).size === sets.length, 'world.elements[].variants[]', e.id, 'two variants of this element are the same condition');
    });
    for (const s of a.world?.scenes ?? []) {
        if (s.heading.place)
            need(known.element.has(s.heading.place), 'world.scenes[].heading.place', s.heading.place, 'no element has this id');
        need(known.moment.has(s.moment), 'world.scenes[].moment', s.moment, 'no moment has this id');
        if (s.when) {
            need(known.scene.has(s.when.of) && s.when.of !== s.id, 'world.scenes[].when.of', s.when.of, 'no other scene has this id');
            need(s.when.cite.scene === s.id, 'world.scenes[].when.cite.scene', s.when.cite.scene, 'the words that place a scene are in that scene');
            need(s.when.grade === 'implied' ? typeof s.when.confirmed === 'boolean' && s.when.by !== 'script' : s.when.confirmed === undefined && s.when.by === 'script', 'world.scenes[].when.grade', s.when.grade, 'a reading says whether it is confirmed and who read it; a stated place is the script\'s');
        }
        for (const x of s.elements) {
            need(known.element.has(x.element), 'world.scenes[].elements[].element', x.element, 'no element has this id');
            for (const v of x.variants ?? []) {
                need(known.variant.get(v) === x.element, 'world.scenes[].elements[].variants[]', v, 'not a variant of this element');
                const held = els.find((e) => e.id === x.element)?.variants?.find((y) => y.id === v);
                if (held)
                    need(held.scenes.includes(s.id), 'world.scenes[].elements[].variants[]', v, 'the variant does not list this scene');
            }
            for (const a of USE_ATTRIBUTES)
                for (const v of x[a] ?? [])
                    need(v === NONE || known.element.has(v), `world.scenes[].elements[].${a}[]`, v, 'no element has this id');
            if (x.carried !== undefined)
                need(x.carried === true && !!x.worn_by?.length, 'world.scenes[].elements[].carried', String(x.carried), 'a carried thing is in the scene by who wears it, and the mark is true or absent');
        }
    }
    for (const c of a.world?.changes ?? []) {
        need(known.element.has(c.element), 'world.changes[].element', c.element, 'no element has this id');
        need(known.scene.has(c.origin) && known.scene.has(c.evidence.scene), 'world.changes[].origin', c.origin, 'no scene has this id');
        need(known.moment.has(c.at), 'world.changes[].at', c.at, 'no moment has this id');
        if (c.cause)
            need(els.some((e) => e.id === c.cause && (e.kind === 'action' || e.kind === 'event')) && !!a.world?.scenes.find((s) => s.id === c.origin)?.elements.some((x) => x.element === c.cause), 'world.changes[].cause', c.cause, 'a cause is an action or an event in the scene of the change');
        if (c.attribute !== 'condition')
            need(elementOrNone(c.prior) && elementOrNone(c.result), 'world.changes[].result', c.result, 'no element has this id');
    }
    for (const c of a.corrections ?? []) {
        need(c.reason === 'rejected' ? c.by === 'writer' && !!c.record && !!c.cite : c.by !== 'writer', 'corrections[].by', c.by, "a rejection is the writer's, with the line and the record; nothing else here is");
        if (c.op === 'add')
            need(known.record.has(c.target), 'corrections[].target', c.target, 'no fact or change has this id');
        else if (c.reason === 'rejected' && c.op === 'drop')
            need(!known.record.has(c.target), 'corrections[].target', c.target, 'the writer took this record out and it is here');
        else if (c.op !== 'drop')
            need(els.some((e) => e.id === c.target && e.status === 'retired'), 'corrections[].target', c.target, 'no retired element has this id');
        if (c.into)
            need(els.some((e) => e.id === c.into && !e.status), 'corrections[].into', c.into, 'no element has this id');
    }
    if (parent) {
        for (const e of parent.world.elements)
            need(known.element.has(e.id), 'world.elements[].id', e.id, "an element of the parent is missing");
        if (a.parent?.salt === 'kept') {
            const same = new Set(parent.world.scenes.filter((s) => a.world?.scenes.some((x) => x.id === s.id && x.hash === s.hash)).map((s) => s.id));
            const off = new Set((a.corrections ?? []).filter((c) => c.op === 'drop').map((c) => c.target));
            const out = new Set((a.corrections ?? []).filter((c) => c.op === 'retire').map((c) => c.target));
            const isOut = (v: unknown) => typeof v === 'string' && out.has(v);
            const before = new Set<string>();
            for (const e of parent.world.elements) {
                for (const f of e.facts) {
                    before.add(f.id);
                    if (f.cite && same.has(f.cite.scene) && ![e.id, f.value, f.of].some(isOut))
                        need(known.record.has(f.id) || off.has(f.id), 'world.elements[].facts[].id', f.id, 'a fact of a scene that did not change is missing');
                }
            }
            for (const c of parent.world.changes) {
                before.add(c.id);
                if (same.has(c.origin) && ![c.element, c.result].some(isOut))
                    need(known.record.has(c.id) || off.has(c.id), 'world.changes[].id', c.id, 'a change of a scene that did not change is missing');
            }
            const listed = new Set((a.corrections ?? []).filter((c) => c.op === 'add').map((c) => c.target));
            const isNew = (id: string, scene: string | undefined) => need(!scene || !same.has(scene) || before.has(id) || listed.has(id), 'corrections[].target', id, 'a new record in a scene that did not change is not listed as a correction');
            for (const e of els)
                for (const f of e.facts)
                    isNew(f.id, f.cite?.scene);
            for (const c of a.world?.changes ?? [])
                isNew(c.id, c.origin);
        }
    }
    return findings;
}
export interface QuoteCount {
    quotes: number;
    distinctQuotes: number;
    quotedWords: number;
    longestWords: number;
    longest: string;
    scriptWordsCovered: number;
    scriptWords: number;
    share: number;
}
export function countQuotes(atlas: Atlas, blocks: readonly Pick<ScriptBlock, 'text'>[]): QuoteCount {
    const copied: string[] = [];
    for (const el of atlas.world.elements) {
        for (const f of el.facts) {
            if (typeof f.value === 'string' && ((DESCRIPTION_ATTRIBUTES as readonly string[]).includes(f.attribute) || (WORLD_ATTRIBUTES as readonly string[]).includes(f.attribute)))
                copied.push(f.value);
            if (f.cite.quote)
                copied.push(f.cite.quote);
        }
    }
    for (const c of atlas.world.changes)
        if (c.evidence.quote)
            copied.push(c.evidence.quote);
    for (const sc of atlas.world.scenes)
        if (sc.when?.cite.quote)
            copied.push(sc.when.cite.quote);
    const pages = blocks.map((b) => wordsOf(b.text).split(' ').filter(Boolean));
    const covered = pages.map((w) => new Array<boolean>(w.length).fill(false));
    const distinct = new Set(copied.map(wordsOf));
    for (const q of distinct) {
        const qw = q.split(' ').filter(Boolean);
        if (!qw.length)
            continue;
        outer: for (let i = 0; i < pages.length; i++) {
            const flat: Array<[
                number,
                number
            ]> = [];
            for (let j = i, taken = 0; j < pages.length && taken < 5; j++) {
                if (!pages[j].length)
                    continue;
                pages[j].forEach((_, k) => flat.push([j, k]));
                taken++;
            }
            const limit = pages[i].length;
            for (let s = 0; s < limit && s + qw.length <= flat.length; s++) {
                if (qw.every((w, k) => pages[flat[s + k][0]][flat[s + k][1]] === w)) {
                    for (let k = 0; k < qw.length; k++)
                        covered[flat[s + k][0]][flat[s + k][1]] = true;
                    break outer;
                }
            }
        }
    }
    const count = (s: string) => wordsOf(s).split(' ').filter(Boolean).length;
    const longest = copied.reduce((a, b) => (count(b) > count(a) ? b : a), '');
    const scriptWords = pages.reduce((n, w) => n + w.length, 0);
    const scriptWordsCovered = covered.reduce((n, row) => n + row.filter(Boolean).length, 0);
    return {
        quotes: copied.length,
        distinctQuotes: distinct.size,
        quotedWords: copied.reduce((n, q) => n + count(q), 0),
        longestWords: count(longest),
        longest,
        scriptWordsCovered,
        scriptWords,
        share: scriptWords ? scriptWordsCovered / scriptWords : 0,
    };
}
