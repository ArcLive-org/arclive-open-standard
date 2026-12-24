// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// ONE VERSION OF AN ATLAS, IN TWO STEPS.
//
// prepare() reads the pages and gives the reading's prompt as text, or null when a parent is given and no scene
// changed. finish() takes the reading's answer back and gives the Atlas, the writer's key file and a report.
//
// Whatever turns the prompt into an answer sits between the two steps, and this kit does not name it. It may be a
// program, a model the issuer chooses, or a person who writes the answer by hand in the form the prompt sets out.
// The same pages, parent, key and answer always give the same Atlas, apart from the identifiers of new records,
// which are random.

import { FINGERPRINT_RECIPE, documentPrint } from './hash.ts';
import { exportAtlas, guardAtlas, newMapState, countQuotes, type Atlas, type GuardFinding, type Issuer, type MadeBy, type MapState, type QuoteCount } from './atlas.ts';
import type { PagesState, ScriptBlock } from './blocks.ts';
import { planReading, stateFor } from './lineage.ts';
import { mergeReadings } from './merge.ts';
import { carryLabeled } from './carry.ts';
import { withoutQuotes, withQuotes } from './quotes.ts';
import { buildAtlasPassPrompt, kindNow, readPages, readPassLines, type CharacterSeed, type PassLine } from './pass.ts';
import { keyFile, readKeyFile, type AtlasKey } from './salt-file.ts';

export type { Atlas, Issuer, MapState } from './atlas.ts';
export type { ScriptBlock } from './blocks.ts';

/** A script, read into paragraphs (fountain.ts reads a Fountain file into this shape). */
export interface Script {
  title: string;
  kind: 'feature' | 'short' | 'series' | 'micro-series' | 'episode' | 'other';
  /** a BCP 47 language tag, such as en */
  language: string;
  /** the draft's label, when the writer gives one: 2, or "Blue revision" */
  draft?: number | string | null;
  blocks: readonly ScriptBlock[];
  /** the state of the pages, only as the source file states it (5.12): Final Draft's revision sets and locks */
  pagesState?: PagesState | null;
}

export interface IssueInput {
  script: Script;
  issuer: Issuer;
  /** the Atlas this one starts from (ARCLIVE 0.2.0 draft, 3.6). Absent for the first Atlas of a script. */
  parent?: Atlas | null;
  /** the writer's key file that came with the parent, as text. Without it the salt is new and every scene is read
   *  again (3.6). */
  key?: string | null;
  /** optional: the writer's own list of characters, by name, each with the cues that are that person */
  people?: readonly CharacterSeed[];
  /** optional: records and elements of the parent that the writer rejects, by id (3.7) */
  rejections?: readonly string[];
  /** optional: names the writer adds to the list. Each is found on the pages in every scene, whether or not the scene is
   *  read again, and its element says `by: writer` (5.1). A name that is not on the pages is left out, and the report
   *  says so. A name the Atlas already has adds nothing. */
  added?: readonly AddedName[];
  /** optional: earlier names that the writer or the production confirmed are the same element (5.1). The report lists what
   *  to ask about under `unsure.renamed`. */
  renamed?: readonly ConfirmedName[];
  /** false for an Atlas without quotes (5.2): each citation carries the span of its words, and the Atlas says
   *  citations: by-block. Default true. */
  quotes?: boolean;
  /** how far this reading goes, and what made it (3.5). By default a model's reading that goes as far as conditions and
   *  uses. `essential` is given only when somebody or something went through the whole list for it (5.1). */
  made?: { depth: 'inventory' | 'states'; elements: MadeBy; essential?: MadeBy };
}

/** A name the writer adds: a person, a thing, a piece of clothing or a group. */
export interface AddedName {
  name: string;
  kind: 'character' | 'thing' | 'clothing' | 'group';
}

/** An earlier name somebody confirmed: which element, the name it had, and the role of who says so. */
export interface ConfirmedName {
  element: string;
  from: string;
  confirmed_by: 'writer' | 'production';
  /** the version in which the name changed, when that is an earlier one than this */
  at?: { atlas: string; atlas_version: string };
}

export interface Prepared {
  /** the prompt for the reading, or null when no scene changed */
  prompt: string | null;
  /** the scenes the reading covers, 0-based in told order */
  toRead: number[];
  scenes: number;
  /** for each scene, the parent's scene it is, or null when the parent has none */
  from: Array<string | null>;
}

interface Start {
  state: MapState;
  saltKept: boolean;
  sameIssuer: boolean;
  /** the parent to work from: with its quotes put back from the pages and the salt, when it came without them */
  parent: Atlas | null;
  /** the parent's fingerprint as it was handed over */
  parentPrint?: string;
}

/** A parent without quotes gets them back from the new pages and the salt (5.2). Without the salt nothing can be found,
 *  and every scene is read again anyway. */
function quotedParent(given: Atlas | null, blocks: Script['blocks'], salt: string, saltKept: boolean): Pick<Start, 'parent' | 'parentPrint'> {
  if (!given) return { parent: given };
  const parentPrint = documentPrint(given);
  const parent = renamed(given);
  if (parent.citations !== 'by-block') return parent === given ? { parent } : { parent, parentPrint };
  return { parent: saltKept ? withQuotes(parent, blocks, salt).atlas : parent, parentPrint };
}

/** A parent from before the kinds had the story's own words: its prop is a thing and its wardrobe is clothing. */
function renamed(atlas: Atlas): Atlas {
  if (!atlas.world.elements.some((e) => kindNow(e.kind) !== e.kind)) return atlas;
  return { ...atlas, world: { ...atlas.world, elements: atlas.world.elements.map((e) => ({ ...e, kind: kindNow(e.kind) as typeof e.kind })) } };
}

/** What made this version: the same as its parent where nothing was read again, and a mix where the two differ. */
function madeOf(input: IssueInput, parent: Atlas | null, read: boolean, byWriter: boolean): Pick<Atlas['work'], 'depth' | 'made'> {
  const now = input.made ?? { depth: 'states' as const, elements: 'model' as const };
  const was = parent?.work;
  const both = (a: MadeBy | undefined, b: MadeBy): MadeBy => (a && a !== b ? 'mix' : b);
  // names the writer added make the list of elements a person's work too (3.5)
  const elements = (by: MadeBy): MadeBy => (byWriter ? both(by, 'person') : by);
  if (was?.depth && was.made && !read) return { depth: was.depth, made: { ...was.made, ...(byWriter ? { elements: both(was.made.elements, 'person') } : {}) } };
  const states = now.depth === 'states' || was?.depth === 'states';
  return {
    depth: states ? 'states' : 'inventory',
    made: {
      scenes: 'rules',
      elements: elements(both(was?.made?.elements, now.elements)),
      // the scenes an element is in come from its names, found on the pages by rules, and from what the reading corrected
      appearances: both(was?.made?.appearances, now.elements === 'rules' ? 'rules' : 'mix'),
      ...(states ? { states: both(was?.made?.states, now.elements) } : {}),
      ...(now.essential ? { essential: both(was?.made?.essential, now.essential) } : {}),
    },
  };
}

/** The working state for this version: the parent's own, when this issuer made the parent and the writer brought
 *  its key; the parent's salt alone, when another issuer made it; or a new one. */
/** Said when a script has no scene heading: an Atlas is divided into scenes by its headings (kit/issuer/README.md, R1). */
export const NO_HEADINGS =
  'No scene heading was found (a line that begins INT., EXT., INT./EXT., I/E and so on). An Atlas is divided into scenes by ' +
  'its headings, so this script cannot be read. A script written in shots, or a file whose headings were turned into ' +
  'action when it was converted (in Fountain, a line that begins with "!"), does this. Mark the headings and try again.';

function start(input: IssueInput): Start {
  if (!readPages(input.script.blocks).starts.length) throw new Error(NO_HEADINGS);
  const parent = input.parent ?? null;
  // a parent's fingerprints made by another recipe would make every scene look changed (3.4)
  if (parent && parent.work?.script?.recipe !== FINGERPRINT_RECIPE)
    throw new Error(`The parent's fingerprints were made by ${parent.work?.script?.recipe === undefined ? 'an earlier recipe, before recipes were numbered' : `recipe ${parent.work.script.recipe}`}, and this issuer uses recipe ${FINGERPRINT_RECIPE}. Every scene would look changed. Issue the parent again from its pages and its key file, then start from that.`);
  const key: AtlasKey | null = parent && input.key ? readKeyFile(input.key, parent) : null;
  if (parent && key?.issuer === input.issuer.id && key.table) {
    const state: MapState = { atlas: parent.id, salt: key.salt, version: Number(parent.version), scenes: { ...key.table.scenes }, elements: {}, variants: structuredClone(key.table.variants) };
    return { state, saltKept: true, sameIssuer: true, ...quotedParent(parent, input.script.blocks, state.salt, true) };
  }
  const { state, saltKept } = stateFor(parent, null, newMapState, key?.salt ?? null);
  return { state, saltKept, sameIssuer: false, ...quotedParent(parent, input.script.blocks, state.salt, saltKept) };
}

/** STEP ONE: the prompt. */
export function prepare(input: IssueInput): Prepared {
  const { state, saltKept, parent } = start(input);
  const plan = planReading(input.script.blocks, parent, state.salt, state.scenes, saltKept);
  const scenes = plan.sceneIds.length;
  const from = plan.parentScene.map((s) => s?.id ?? null);
  if (parent && !plan.toRead.length) return { prompt: null, toRead: [], scenes, from };
  const some = parent && plan.toRead.length < scenes;
  const prompt = buildAtlasPassPrompt(input.script.blocks, {
    title: input.script.title,
    prior: parent,
    people: input.people,
    ...(some ? { scenes: plan.toRead, headsOnRecord: new Set(plan.headsOnRecord.keys()) } : {}),
  });
  return { prompt, toRead: plan.toRead, scenes, from };
}

export interface Report {
  /** what was read */
  read: { title: string; scenes: number; scenesRead: number; scenesCarried: number; paragraphs: number; readings: number; joined?: 'union' | 'agreed' };
  /** elements by kind, and records by part */
  counts: {
    elements: Record<string, number>;
    retired: number;
    facts: number;
    changes: number;
    variants: number;
    scenesWithStoryOrder: number;
  };
  /** what a writer should look at: readings the issuer marked unconfirmed, conditions the attribute list has no word
   *  for, and the lines of the answer that were left out, with why */
  unsure: {
    unconfirmed: Array<{ id: string; element?: string; what: string; quote?: string }>;
    /** conditions for the writer to confirm: every one when there was one reading, and those only one of two readings
     *  found when there were two. Each variant built on one of them is listed too. */
    conditions: Array<{ id: string; element: string; quote?: string }>;
    variants: Array<{ id: string; element: string; from: string }>;
    /** records kept from the version before in a scene read again, which the new reading did not find again */
    carried: Array<{ id: string; element: string; quote?: string }>;
    /** elements of the parent that the pages now call something else, and that the reading tied to their old record. A
     *  consent names a character by its identifier, so a person says whether each is the same one (3.6). */
    renamed: Array<{ id: string; kind: string; was: string; now: string }>;
    /** characters whose age the pages state in different words in different places. This issuer makes no variant for an
     *  age (5.11, rule 8), so a person looks at whether one is needed. */
    ages: Array<{ element: string; ages: Array<{ value: string; scene?: string }> }>;
    unlisted: Array<{ element: string; scene: number; quote: string }>;
    leftOut: Array<{ what: string; why: string }>;
    /** people and things the count reached in three scenes or more that the Atlas lists under no name, for a person to
     *  look at. Filled in only where the count add-on (kit/count) is installed. */
    possiblyMissed?: Array<{ name: string; also: string[]; kind: string; scenes: number[] }>;
  };
  /** findings of the issuer's own check of every string against the pages; an Atlas with any is not handed out */
  guard: GuardFinding[];
  /** how much of the script the Atlas quotes */
  quoting: QuoteCount;
  notes: string[];
}

export interface Issued {
  atlas: Atlas;
  /** the writer's private key file: the salt and this issuer's table. Never shown with the Atlas. */
  key: string;
  report: Report;
}

/** The writer's added names, each as the line of a reading that names an element. */
const addedLines = (added: readonly AddedName[]): PassLine[] => readPassLines(added.map((a, i) => `E ${a.kind} added${i + 1} ${JSON.stringify(a.name.replace(/\s+/g, ' ').trim())}`).join('\n'));

/** Earlier names that somebody confirmed: the parent's entries as they were, and then the new ones (5.1; 3.6, rule 5). */
function confirmNames(parent: Atlas | null, atlas: Atlas, confirmed: readonly ConfirmedName[], notes: string[]): void {
  const here = new Map(atlas.world.elements.map((e) => [e.id, e] as const));
  const was = new Map((parent?.world.elements ?? []).map((e) => [e.id, e] as const));
  for (const e of was.values()) {
    const now = here.get(e.id);
    if (e.renamed && now) now.renamed = e.renamed.map((x) => ({ ...x }));
  }
  for (const c of confirmed) {
    const e = here.get(c.element);
    const leave = (why: string) => notes.push(`The confirmed earlier name ${JSON.stringify(c.from)} was left out: ${why}.`);
    if (!e || e.status === 'retired') leave('no element of this version has that identifier');
    else if (!c.at && !was.get(c.element)?.names.includes(c.from)) leave('the version before does not call the element that, so say in which version the name changed');
    else {
      const entry = { from: c.from, atlas: c.at?.atlas ?? atlas.id, atlas_version: c.at?.atlas_version ?? atlas.version, confirmed_by: c.confirmed_by };
      if (!e.renamed?.some((x) => x.from === entry.from && x.atlas === entry.atlas && x.atlas_version === entry.atlas_version)) e.renamed = [...(e.renamed ?? []), entry];
    }
  }
}

/** STEP TWO: the Atlas, from one answer or from two answers to the same prompt. Two are joined first: `union` keeps
 *  what either found, `agreed` keeps what both found. An empty answer is right when prepare() gave null. */
export function finish(input: IssueInput, answers: readonly string[], join: 'union' | 'agreed' = 'union'): Issued {
  const { state, saltKept, sameIssuer, parent, parentPrint } = start(input);
  const merged = answers.length > 1 ? mergeReadings(input.script.blocks, answers, join, parent) : null;
  const answer = merged ? merged.answer : (answers[0] ?? '');
  const made = exportAtlas({
    title: input.script.title,
    kind: input.script.kind,
    language: input.script.language,
    draft: input.script.draft ?? null,
    blocks: input.script.blocks,
    answer,
    issuer: input.issuer,
    state,
    prior: parent,
    ...(parentPrint ? { priorPrint: parentPrint } : {}),
    saltKept,
    people: input.people,
    rejections: input.rejections,
    ...(input.added?.length ? { additions: addedLines(input.added) } : {}),
    pagesState: input.script.pagesState ?? null,
  });
  const atlas = made.atlas;
  const known = new Set(parent?.world.elements.map((e) => e.id));
  Object.assign(atlas.work, madeOf(input, parent, !parent || !!answer.trim(), atlas.world.elements.some((e) => e.by === 'writer' && !known.has(e.id))));
  confirmNames(parent, atlas, input.renamed ?? [], made.notes);
  const labeled = carryLabeled(parent, atlas);
  if (labeled.carried) made.notes.push(`Carried, unchanged: ${labeled.carried} block${labeled.carried === 1 ? '' : 's'} another implementer added under its own label.`);
  if (labeled.detached) made.notes.push(`Moved to detached: ${labeled.detached} block${labeled.detached === 1 ? '' : 's'} whose record left this version.`);
  const guard = guardAtlas(atlas, input.script.blocks, input.script.title, input.issuer, parent, parentPrint);
  const elements: Record<string, number> = {};
  let retired = 0;
  let facts = 0;
  let variants = 0;
  const unconfirmed: Report['unsure']['unconfirmed'] = [];
  for (const e of atlas.world.elements) {
    if (e.status === 'retired') {
      retired++;
      continue;
    }
    const kind = e.subtype ?? e.kind;
    elements[kind] = (elements[kind] ?? 0) + 1;
    facts += e.facts.length;
    variants += e.variants?.length ?? 0;
    for (const f of e.facts) if (f.confirmed === false) unconfirmed.push({ id: f.id, element: e.id, what: f.attribute, ...(f.cite.quote ? { quote: f.cite.quote } : {}) });
  }
  const toConfirm = new Set(made.conditionRecords.filter((r) => !merged || merged.single.has(r.line)).map((r) => r.id));
  const quoteOf = new Map<string, string | undefined>([
    ...atlas.world.elements.flatMap((e) => e.facts.map((f) => [f.id, f.cite.quote] as [string, string | undefined])),
    ...atlas.world.changes.map((c) => [c.id, c.evidence.quote] as [string, string | undefined]),
  ]);
  const conditions = made.conditionRecords.filter((r) => toConfirm.has(r.id) && quoteOf.has(r.id)).map((r) => ({ id: r.id, element: r.element, ...(quoteOf.get(r.id) ? { quote: quoteOf.get(r.id) } : {}) }));
  const variantsToConfirm = atlas.world.elements.flatMap((e) => (e.variants ?? []).filter((v) => v.from && toConfirm.has(v.from)).map((v) => ({ id: v.id, element: e.id, from: v.from as string })));
  for (const s of atlas.world.scenes) if (s.when?.confirmed === false) unconfirmed.push({ id: s.id, what: 'when', ...(s.when.cite.quote ? { quote: s.when.cite.quote } : {}) });
  const plain = (n: string): string => n.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  const nowNamed = new Map(atlas.world.elements.filter((e) => e.status !== 'retired').map((e) => [e.id, e] as const));
  const renamed = (parent?.world.elements ?? []).flatMap((was) => {
    const e = was.status === 'retired' ? undefined : nowNamed.get(was.id);
    return !e || !was.names.length || e.names.some((n) => was.names.some((w) => plain(w) === plain(n))) || e.renamed?.some((x) => x.atlas === atlas.id && x.atlas_version === atlas.version) ? [] : [{ id: e.id, kind: e.kind, was: was.names[0], now: e.names[0] }];
  });
  const ages = atlas.world.elements.flatMap((e) => {
    const said = e.facts.filter((f) => f.attribute === 'age' && typeof f.value === 'string');
    return new Set(said.map((f) => plain(f.value as string))).size < 2 ? [] : [{ element: e.id, ages: said.map((f) => ({ value: f.value as string, scene: f.cite.scene })) }];
  });
  const paragraphs = input.script.blocks.filter((b) => b.text.trim()).length;
  const report: Report = {
    read: {
      title: input.script.title,
      scenes: atlas.world.scenes.length,
      scenesRead: atlas.world.scenes.length - made.tally.scenesUnchanged,
      scenesCarried: made.tally.scenesUnchanged,
      paragraphs,
      readings: answers.length,
      ...(answers.length > 1 ? { joined: join } : {}),
    },
    counts: { elements, retired, facts, changes: atlas.world.changes.length, variants, scenesWithStoryOrder: atlas.world.scenes.filter((s) => s.when).length },
    unsure: { unconfirmed, conditions, variants: variantsToConfirm, carried: [...atlas.world.elements.flatMap((e) => e.facts.filter((f) => f.carried).map((f) => ({ id: f.id, element: e.id, ...(f.cite.quote ? { quote: f.cite.quote } : {}) }))), ...atlas.world.changes.filter((c) => c.carried).map((c) => ({ id: c.id, element: c.element, ...(c.evidence.quote ? { quote: c.evidence.quote } : {}) }))], renamed, ages, unlisted: made.unlisted, leftOut: made.dropped },
    guard,
    quoting: countQuotes(atlas, input.script.blocks),
    notes: [...made.notes, ...(parent && !sameIssuer ? ['The parent came from another issuer, so this Atlas has a new id (3.6).'] : []), ...(parent && !saltKept ? ['No key came with the parent, so the salt is new and every scene was read again (3.6).'] : [])],
  };
  if (input.quotes === false) {
    const bare = withoutQuotes(atlas, input.script.blocks, made.state.salt);
    report.notes.push(`Without quotes: ${bare.spans} citation${bare.spans === 1 ? '' : 's'} carry the span of their words instead (5.2).${bare.unplaced ? ` ${bare.unplaced} quote${bare.unplaced === 1 ? ' was' : 's were'} not found in its block and carries no span.` : ''}`);
    return { atlas: bare.atlas, key: keyFile(bare.atlas, made.state, input.issuer.id), report };
  }
  return { atlas, key: keyFile(atlas, made.state, input.issuer.id), report };
}

/** BOTH STEPS, with the reading in between. `read` is handed the prompt and gives back the answer. */
export async function issue(input: IssueInput, read: (prompt: string, n: number) => Promise<string>, opts: { readings?: 1 | 2; join?: 'union' | 'agreed' } = {}): Promise<Issued & { prepared: Prepared }> {
  const prepared = prepare(input);
  const n = prepared.prompt === null ? 0 : (opts.readings ?? 2);
  const answers: string[] = [];
  for (let i = 0; i < n; i++) answers.push(await read(prepared.prompt as string, i + 1));
  return { ...finish(input, answers, opts.join ?? 'union'), prepared };
}
