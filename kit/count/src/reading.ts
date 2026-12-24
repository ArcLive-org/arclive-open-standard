// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A READING MADE BY THE COUNT AND THE RULES ALONE. The count (count.ts) finds every name on the pages; the watch
// (watch.ts) decides which are the same; this file turns what the watch found into a list of items a person can
// correct (itemsOf), and writes a list of items as E lines in the reading form the baseline issuer's prompt sets out
// (answerOf, ../../issuer/src/pass.ts). The issuer's own finish() then makes the Atlas from it, exactly as it would from
// a model's answer: the same identifiers, fingerprints, presence and checks.
//
// What such a reading has: the people who speak, with the other names the action gives them; people who never speak;
// places, one for each set of headings with the same words, with the phrases that name them; and the things, clothing
// and vehicles the rules keep. The rules offer the tag `essential` from signs on the pages (essentials, below). An action or
// a sound they came across is left out, for a person to list when it is essential. What the reading does not have:
// descriptions, conditions, uses, story order, and any P or X line. Those need a reading of what the words mean, and a person or a model makes them later.
//
// The same pages give the same reading, line for line.

import type { ScriptBlock } from '../../issuer/src/blocks.ts';
import { cueOccurrences } from '../../issuer/src/cues.ts';
import { readPages, type PagesRead } from '../../issuer/src/pass.ts';
import { count, happens, type Mention } from './count.ts';
import { norm, watch, type Group, type Question, type Watched } from './watch.ts';
import { on, type Switches } from './assumptions.ts';
export { applied } from './assumptions.ts';

/** unsorted: the rules could not tell what kind of thing it is, so a person sorts it; it is not in the Atlas until then */
export type ItemKind = 'character' | 'place' | 'thing' | 'clothing' | 'vehicle' | 'furnishing' | 'greenery' | 'group' | 'action' | 'sound' | 'event' | 'unsorted';

/** One person, place or thing, as the rules found it and as a person may correct it. */
export interface Item {
  /** the watch's group number: stays the same whatever is corrected */
  id: number;
  kind: ItemKind;
  /** a person who speaks: the issuer's c handle */
  speaker?: string;
  /** a place: the issuer's h handles of the headings that name it */
  heads: string[];
  /** the name the Atlas gives it */
  name: string;
  /** the other names the pages use for it */
  also: string[];
  /** scenes, from 1 */
  scenes: number[];
  /** in the Atlas or not */
  keep: boolean;
  /** why the rules kept it or left it out, in words */
  why: string;
  /** the count's mentions of it, in page order */
  mentions: string[];
  /** a place inside another place: that place's id */
  in?: number;
  /** a speaker who is another speaker under a second cue (TOMAS'S VOICE): that speaker's id */
  same?: number;
  /** the issuer's k handle of the element it is in the earlier Atlas (later.ts) */
  known?: string;
  /** it stands for a kind: a person said two of these are two of the same sort, or that the name is a sort of person */
  kindOf?: boolean;
  /** a different person in each scene */
  perScene?: boolean;
  /** tagged essential, by the rules' signs or by a person; `no` when a person took the tag off */
  essential?: 'rules' | 'person' | 'no';
  /** an action the earlier Atlas has as a kind: the k handle of the performance in each scene, and null for
   *  a scene that did not change and has none of it there (later.ts) */
  takes?: Record<number, string | null>;
}

/** A kind with its members, as a person's answers make it: two wine glasses are two members of the kind "wine glass". */
export interface KindSet {
  name: string;
  /** the entries that are of this kind */
  members: number[];
  /** the entry that stands for the kind, when one does; without it, the kind is an element of its own, in no scene */
  of?: number;
  /** the issuer's k handle, when the earlier Atlas has the kind */
  known?: string;
}

export interface Items {
  items: Item[];
  /** pairs the rules could not settle: is this the same thing? */
  questions: Question[];
  mentions: Mention[];
  watched: Watched;
  read: PagesRead;
}

export interface CountReading {
  /** the reading: E lines, one per element */
  answer: string;
  /** the speakers with more than one cue, for the issuer's list of people */
  people: Array<{ name: string; cues: string[] }>;
  mentions: Mention[];
  watched: Watched;
}

/** the issuer's own key for a cue's or a heading's words (pass.ts) */
const words = (t: string): string => t.normalize('NFKC').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

const quote = (s: string): string => `"${s.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim().replace(/"/g, '\\"')}"`;

export const KIND_OF_GROUP: Record<Group['kind'], ItemKind> = {
  character: 'character',
  person: 'character',
  animal: 'character',
  group: 'group',
  place: 'place',
  spot: 'place',
  worn: 'clothing',
  vehicle: 'vehicle',
  held: 'thing',
  object: 'thing',
  thing: 'unsorted',
};
/** handles of our own never start with c, h or k and a digit (the prompt keeps those for the issuer) */
const PREFIX: Record<ItemKind, string> = { character: 'x', place: 'p', thing: 't', clothing: 'w', vehicle: 'v', furnishing: 'f', greenery: 'n', group: 'g', action: 'a', sound: 's', event: 'e', unsorted: 'u' };

/** AN ACT OR A SOUND, when most of what names it is one: not a thing, and in the Atlas only when a person says it is essential */
const happeningOf = (g: Group, byId: ReadonlyMap<string, Mention>): 'action' | 'sound' | null => {
  if (!g.abstract || KIND_OF_GROUP[g.kind] === 'character' || KIND_OF_GROUP[g.kind] === 'group' || KIND_OF_GROUP[g.kind] === 'place') return null;
  const all = g.members.map((id) => byId.get(id)).filter((m): m is Mention => m?.src === 'phrase').map((m) => happens(m.text, m.head));
  for (const k of ['sound', 'action'] as const) if (all.filter((x) => x === k).length * 2 > all.length) return k;
  return null;
};

const why = (g: Group, happening: 'action' | 'sound' | null = null): string =>
  g.kind === 'character'
    ? 'speaks'
    : g.kind === 'place'
      ? 'a scene heading names it'
      : g.kind === 'spot'
        ? `a place the action names${g.scenes.length > 1 ? `, in ${g.scenes.length} scenes` : ' once'}`
      : g.kind === 'person'
        ? 'a person the action names'
        : g.kind === 'group'
          ? 'a group of people the action names'
          : g.abstract
            ? happening ? (happening === 'sound' ? 'a sound: listed only when it is essential' : 'an action: listed only when it is essential') : 'a feeling, a quantity or something that happens, not a thing'
            : [g.held ? 'held' : '', g.worn ? 'worn' : '', g.cap ? 'named in capitals' : '', g.scenes.length > 1 ? `in ${g.scenes.length} scenes` : ''].filter(Boolean).join(', ') || (g.kind === 'vehicle' ? 'a vehicle' : 'named once, and nobody holds or wears it');

/** EVERYTHING THE RULES FOUND, kept or not, as items a person can correct. */
export function itemsOf(blocks: readonly ScriptBlock[], sw?: Switches): Items {
  const read = readPages(blocks);
  const mentions = count(blocks, read, sw);
  const watched = watch(mentions, sw);
  const byId = new Map(mentions.map((m) => [m.id, m] as const));
  const speaker = new Map(read.speakers.filter((p) => !p.printed).map((p) => [words(p.name), p.handle] as const));
  const heading = new Map(read.headingPlaces.map((p) => [words(p.text), p.handle] as const));
  /** the names a group's phrases give, most used first, then in page order */
  const phraseNames = (g: Group): string[] => {
    const seen = new Map<string, { said: string; times: number; first: number }>();
    g.members.forEach((id, at) => {
      const m = byId.get(id);
      if (!m || m.src !== 'phrase') return;
      const k = norm(m.text);
      if (!k) return;
      const x = seen.get(k);
      if (x) x.times++;
      else seen.set(k, { said: m.text, times: 1, first: at });
    });
    return [...seen.values()].sort((a, b) => b.times - a.times || a.first - b.first).map((x) => x.said);
  };
  const items: Item[] = [];
  for (const g of watched.groups) {
    const happening = happeningOf(g, byId);
    const kind = happening ?? (g.kind === 'thing' && !on(sw, 'unknown-unsorted') ? 'thing' : KIND_OF_GROUP[g.kind]);
    const base = { id: g.g, kind, scenes: g.scenes, keep: g.keep, why: why(g, happening), mentions: g.members };
    if (g.kind === 'character') {
      const c = speaker.get(words(g.label));
      if (!c) continue;
      items.push({ ...base, ...(watched.same[g.g] !== undefined ? { same: watched.same[g.g] } : {}), speaker: c, heads: [], name: g.label, also: phraseNames(g).filter((s) => norm(s) !== norm(g.label)) });
    } else if (g.kind === 'place') {
      const heads = [...new Set(g.members.map((id) => byId.get(id)).filter((m): m is Mention => m?.src === 'heading').map((m) => heading.get(words(m.text))).filter((h): h is string => !!h))];
      if (!heads.length) continue;
      // a phrase that only begins with the place's name ("AMBULANCE 12 swings") is not another name for it
      const also = phraseNames(g).filter((s) => norm(s) !== norm(g.label) && !norm(s).startsWith(norm(g.label) + ' '));
      items.push({ ...base, heads, name: g.label, also });
    } else {
      const names = phraseNames(g);
      if (!names.length) continue;
      items.push({ ...base, heads: [], name: names[0], also: names.slice(1) });
    }
  }
  return { items: essentials(items, mentions, blocks, sw), questions: watched.questions, mentions, watched, read };
}

const OFTEN = 8;
const RETURNS = 3;

/** THE TAG `essential`, OFFERED FROM SIGNS. The test is whether an element turns the story, defines a lead or supporting
 *  character, or defines the world they are in, and no rule can judge that. These are signs that often go with it. */
export function essentials(items: readonly Item[], mentions: readonly Mention[], blocks: readonly ScriptBlock[], sw?: Switches): Item[] {
  const byId = new Map(mentions.map((m) => [m.id, m] as const));
  const speeches = new Map<string, number>();
  for (const c of cueOccurrences(blocks)) speeches.set(norm(c.name), (speeches.get(norm(c.name)) ?? 0) + 1);
  // a speaker of a line or two is not somebody whose things matter
  const speaking = new Set([...speeches].filter(([, n]) => n >= 3).flatMap(([name]) => name.split(' ')).filter((w) => w.length > 2 && w !== 'the'));
  const speaks = (who: string | null): boolean => !!who && norm(who).split(' ').some((w) => speaking.has(w));
  const said = (x: Item): number => (speeches.get(norm(x.name)) ?? 0) + items.filter((y) => y.same === x.id).reduce((n, y) => n + (speeches.get(norm(y.name)) ?? 0), 0);
  const signs = (x: Item): boolean => {
    if (x.speaker) return on(sw, 'essential-speaks') && x.same === undefined && said(x) >= OFTEN;
    if (x.scenes.length < RETURNS) return false;
    if (x.kind === 'character' || x.kind === 'group' || x.kind === 'place') return on(sw, 'essential-returns');
    if (!['thing', 'clothing', 'vehicle', 'furnishing', 'greenery'].includes(x.kind)) return false;
    const ms = x.mentions.map((id) => byId.get(id)).filter((m): m is Mention => m?.src === 'phrase');
    return on(sw, 'essential-marked') && ms.some((m) => m.cap || speaks(m.owner) || ((m.kind === 'held' || m.kind === 'worn') && speaks(m.by)));
  };
  return items.map((x) => (x.keep && signs(x) ? { ...x, essential: 'rules' as const } : x));
}

/** HOW NEAR AN ENTRY CAME TO BEING LISTED, for the order of what the rules left out: a known kind first (a vehicle or
 *  clothes most of all), then a thing named more than once, with "the", or by two words (a map case); an act, a
 *  feeling or a quantity last. */
export function nearness(x: Item, mentions: ReadonlyMap<string, Mention>): number {
  const ms = x.mentions.map((id) => mentions.get(id)).filter((m): m is Mention => !!m);
  const yes = (b: boolean): number => (b ? 1 : 0);
  return (
    2 * yes(x.kind === 'vehicle' || x.kind === 'clothing') +
    2 * yes(x.kind !== 'unsorted' && x.kind !== 'action' && x.kind !== 'sound' && x.kind !== 'event') +
    yes(ms.some((m) => m.compound)) +
    2 * yes(ms.length > 1) +
    yes(ms.some((m) => m.det === 'the')) -
    2 * yes(ms.length > 0 && ms.every((m) => m.abstract))
  );
}

/** THE KEPT ITEMS AS E LINES. One name, one element: in the reading form a name means one thing wherever it stands, so
 *  items of one kind that share a name are written as one element, and a name an element already has is never given
 *  to another. The people who speak and the places of the headings claim their names first.
 *
 *  Two entries a person told apart stay two, even under one name (two rope bags): `apart` has the pairs, and the second
 *  one's scenes are written as P and X lines, since the name alone finds the first. */
export interface Told {
  /** pairs of entries a person said are two */
  apart?: ReadonlyArray<readonly [number, number]>;
  mentions?: ReadonlyMap<string, Mention>;
  /** kinds with members, from a person's answers */
  kinds?: readonly KindSet[];
}

/** "high kick" for "a high kick" and for "Ada's high kick": the name of a sort of action */
const bare = (said: string): string => norm(norm(said.replace(/^\s*\S+['\u2019]s?\s+/u, '')));

/** A NAMED ACTION IS A KIND, AND EACH TIME IT IS DONE IS ONE OF THAT KIND, with its scene. An action the pages name in one
 *  scene only is one action. */
function performances(items: readonly Item[], told: Told): { items: readonly Item[]; told: Told } {
  const { mentions } = told;
  if (!mentions || !items.some((x) => x.keep && x.kind === 'action')) return { items, told };
  let next = Math.max(0, ...items.map((x) => x.id)) + 1;
  const out: Item[] = [];
  /** the entries an action's own entry became */
  const split = new Map<number, number[]>();
  const kinds = new Map<string, KindSet>();
  for (const x of items) {
    if (!x.keep || x.kind !== 'action') {
      out.push(x);
      continue;
    }
    const { known: _k, takes: _t, kindOf: _o, ...rest } = x;
    const each = x.scenes.filter((scene) => x.takes?.[scene] !== null).map((scene, i): Item => {
      const known = x.takes?.[scene] ?? (i === 0 && !x.kindOf && !x.takes ? x.known : undefined);
      const here = x.mentions.filter((id) => mentions.get(id)?.scene === scene);
      // the names this scene uses for it, the entry's own name first when the scene uses that one
      const said = [...new Set(here.map((id) => mentions.get(id)).filter((m) => m?.src === 'phrase').map((m) => m?.text as string))];
      const names = said.some((n) => norm(n) === norm(x.name)) || !said.length || x.scenes.length === 1 ? [x.name, ...said] : said;
      return { ...rest, id: next++, scenes: [scene], mentions: here, name: names[0], also: names.slice(1).filter((n) => norm(n) !== norm(names[0])), ...(known ? { known } : {}) };
    });
    out.push(...each);
    split.set(x.id, each.map((e) => e.id));
    const name = bare(x.name) || x.name;
    const k = kinds.get(name) ?? { name, members: [] };
    k.members.push(...each.map((e) => e.id));
    if (x.kindOf && x.known) k.known ??= x.known;
    kinds.set(name, k);
  }
  // what a person said of the action holds for each time it is done
  const now = (id: number): number[] => split.get(id) ?? [id];
  const apart = (told.apart ?? []).flatMap(([a, b]) => now(a).flatMap((i) => now(b).map((j) => [i, j] as const)));
  const said: KindSet[] = [];
  for (const k of told.kinds ?? []) {
    const members = k.members.flatMap(now);
    const own = k.of === undefined ? kinds.get(bare(k.name)) : undefined;
    if (!own) said.push({ ...k, members });
    else {
      own.members = [...new Set([...own.members, ...members])];
      if (k.known) own.known ??= k.known;
    }
  }
  return { items: out, told: { ...told, apart, kinds: [...said, ...[...kinds.values()].filter((k) => k.members.length > 1 || k.known)] } };
}

export function answerOf(given: readonly Item[], said: Told = {}): string {
  const { items, told } = performances(given, said);
  interface Element {
    kind: ItemKind;
    handle: string;
    speaker: boolean;
    name: string;
    heads: string[];
    also: string[];
    in?: number;
    of: number[];
    /** the element listed first under this one's name */
    twin?: Element;
    /** an action: its scene comes from its own lines, never from its name, which every other one of its kind has too */
    placed?: true;
    memberOf: string[];
  }
  const two = new Set((told.apart ?? []).flatMap(([a, b]) => [`${a} ${b}`, `${b} ${a}`]));
  const parted = (x: Item, e: Element): boolean => e.of.some((id) => two.has(`${id} ${x.id}`)) || (!!x.known && /^k\d/.test(e.handle) && x.known !== e.handle);
  const elements: Element[] = [];
  const owner = new Map<string, Element>();
  const own = (e: Element, said: string): boolean => {
    const k = norm(said);
    if (!k || owner.has(k)) return false;
    owner.set(k, e);
    return true;
  };
  const n: Record<string, number> = {};
  // an unsorted entry has no kind the Atlas can carry until a person gives it one
  const kept = items.filter((x) => x.keep && x.kind !== 'unsorted');
  const first = [...kept.filter((x) => x.speaker), ...kept.filter((x) => !x.speaker && x.kind === 'place' && x.heads.length)];
  for (const x of first) {
    const e: Element = x.speaker
      ? { kind: 'character', handle: x.speaker, speaker: true, name: x.name, heads: [], also: [], of: [x.id], memberOf: [] }
      : { kind: 'place', handle: x.known ?? `p${(n.p = (n.p ?? 0) + 1)}`, speaker: false, name: x.name, heads: [...x.heads], also: [], ...(x.in !== undefined ? { in: x.in } : {}), of: [x.id], memberOf: [] };
    elements.push(e);
    own(e, x.name);
  }
  for (const x of first) {
    const e = elements.find((y) => y.of.includes(x.id)) as Element;
    for (const said of x.also) if (own(e, said)) e.also.push(said);
  }
  for (const x of kept) {
    if (first.includes(x)) continue;
    const names = [x.name, ...x.also];
    if (x.kind === 'action' && told.mentions) {
      const said = new Set(names.map(norm));
      const same = elements.find((e) => e.placed && [e.name, ...e.also].some((n) => said.has(norm(n))) && e.of.some((id) => items.find((y) => y.id === id)?.scenes.some((s) => x.scenes.includes(s))) && !parted(x, e));
      if (same) {
        for (const n of names) if (![same.name, ...same.also].some((o) => norm(o) === norm(n))) same.also.push(n);
        same.of.push(x.id);
      } else elements.push({ kind: x.kind, handle: x.known ?? `a${(n.a = (n.a ?? 0) + 1)}`, speaker: false, name: names[0], heads: [], also: names.slice(1), of: [x.id], memberOf: [], placed: true });
      continue;
    }
    // an item that shares a name with an element of the same kind is that element
    const claimed = names.map((said) => owner.get(norm(said))).filter((e): e is Element => !!e && !e.speaker && e.kind === x.kind);
    // the element of that name, or another one under the name that this entry was not told apart from
    const all = [...new Set(claimed.flatMap((e) => [e, ...elements.filter((y) => y.twin === e)]))];
    const same = all.find((e) => !parted(x, e));
    if (same) {
      for (const said of names) if (own(same, said)) same.also.push(said);
      same.heads.push(...x.heads.filter((h) => !same.heads.includes(h)));
      same.of.push(x.id);
      continue;
    }
    const free = names.filter((said) => !owner.has(norm(said)));
    const twin = !free.length && x.kind !== 'place' && told.mentions ? all[0]?.twin ?? all[0] : undefined;
    if (twin) free.push(x.name);
    if (!free.length) continue;
    const e: Element = { kind: x.kind, handle: x.known ?? `${PREFIX[x.kind]}${(n[PREFIX[x.kind]] = (n[PREFIX[x.kind]] ?? 0) + 1)}`, speaker: false, name: free[0], heads: [...x.heads], also: [], ...(x.in !== undefined ? { in: x.in } : {}), of: [x.id], memberOf: [], ...(twin ? { twin } : {}) };
    elements.push(e);
    for (const said of free) if (own(e, said) && said !== e.name) e.also.push(said);
  }
  const handleOf = new Map(elements.flatMap((e) => e.of.map((id) => [id, e.handle] as const)));
  const byId = new Map(items.map((x) => [x.id, x] as const));
  const lines: string[] = [];
  // the kinds first: one that stands for itself is in no scene, and the entries of its sort say which kind they are of
  for (const k of told.kinds ?? []) {
    const members = [...new Set(k.members.flatMap((id) => elements.filter((e) => e.of.includes(id))))];
    if (!members.length) continue;
    let handle = k.of === undefined ? undefined : handleOf.get(k.of);
    if (!handle) {
      handle = k.known ?? `y${(n.y = (n.y ?? 0) + 1)}`;
      const tag = tagOf(members.flatMap((e) => e.of));
      lines.push(`E ${members[0].kind} ${handle} ${quote(k.name)} apart=yes is_kind=yes${tag && tag !== 'no' ? ` essential=${tag}` : ''}`);
    }
    for (const e of members) if (e.handle !== handle) e.memberOf.push(handle);
  }
  /** what is said of an element beside its kind, from the entries that make it */
  const marks = (e: Element): string => {
    const of = e.of.map((id) => byId.get(id)).filter((x): x is Item => !!x);
    const tag = tagOf(e.of);
    return [
      of.some((x) => x.kindOf) || told.kinds?.some((k) => k.of !== undefined && e.of.includes(k.of)) ? ' is_kind=yes' : '',
      of.some((x) => x.perScene) ? ' one_per_scene=yes' : '',
      e.memberOf.length ? ` member_of=${[...new Set(e.memberOf)].join(',')}` : '',
      tag ? ` essential=${tag}` : '',
    ].join('');
  };
  function tagOf(ids: readonly number[]): Item['essential'] {
    const all = ids.map((id) => byId.get(id)?.essential);
    return (['person', 'no', 'rules'] as const).find((t) => all.includes(t));
  }
  for (const e of elements) {
    const also = e.also.map((said) => `also=${quote(said)}`);
    const inside = e.in !== undefined && handleOf.get(e.in) && handleOf.get(e.in) !== e.handle ? ` in=${handleOf.get(e.in)}` : '';
    if (e.speaker) {
      const said = marks(e).trim();
      if (also.length || said) lines.push([`E character ${e.handle}`, said, ...also].filter(Boolean).join(' '));
    } else lines.push([`E ${e.kind} ${e.handle} ${quote(e.name)}${e.heads.length ? ` heads=${e.heads.join(',')}` : ''}${inside}${e.twin || e.placed ? ' apart=yes' : ''}${marks(e)}`, ...also].join(' '));
  }
  // where a second thing of the same name is: its own lines say so, and take the first one out of them
  const parasOf = (e: Element): Set<number> => new Set(e.of.flatMap((id) => byId.get(id)?.mentions ?? []).map((id) => told.mentions?.get(id)?.para).filter((p): p is number => p !== undefined));
  for (const e of elements) {
    if (!e.twin && !e.placed) continue;
    const mine = [...parasOf(e)].sort((a, b) => a - b);
    const others = elements.filter((y) => y === e.twin).map(parasOf);
    for (const p of mine) {
      lines.push(`P ${e.handle} at=${p + 1}`);
      if (e.twin && !others.some((o) => o.has(p))) lines.push(`X ${e.twin.handle} at=${p + 1}`);
    }
  }
  // a place named only inside a longer heading is in that heading's scene: the issuer looks for names in the action, so a
  // line of its own says so
  for (const e of elements) {
    if (e.twin || e.placed || e.heads.length) continue;
    for (const id of e.of.flatMap((x) => byId.get(x)?.mentions ?? [])) {
      const m = told.mentions?.get(id);
      if (m?.within) lines.push(`P ${e.handle} at=${m.para + 1}`);
    }
  }
  return lines.join('\n') + '\n';
}

/** THE READING AS THE RULES LEAVE IT, with no person's corrections: what `arclive-issue count` hands to finish(). */
export function countReading(blocks: readonly ScriptBlock[]): CountReading {
  const { items, mentions, watched } = itemsOf(blocks);
  return { answer: answerOf(items, { mentions: new Map(mentions.map((m) => [m.id, m] as const)) }), people: peopleOf(items), mentions, watched };
}

/** THE SPEAKERS WHO HAVE MORE THAN ONE CUE, one entry for each: what the issuer takes as the list of people, so the Atlas
 *  lists each of them once. */
export function peopleOf(items: readonly Item[]): Array<{ name: string; cues: string[] }> {
  const byId = new Map(items.filter((x) => x.speaker).map((x) => [x.id, x] as const));
  const sets = new Map<number, { name: string; cues: string[] }>();
  for (const x of byId.values()) {
    let top = x;
    for (const seen = new Set<number>(); top.same !== undefined && byId.has(top.same) && !seen.has(top.id); ) {
      seen.add(top.id);
      top = byId.get(top.same) as Item;
    }
    const set = sets.get(top.id) ?? { name: top.name, cues: [] };
    set.cues.push(x.name);
    sets.set(top.id, set);
  }
  return [...sets.values()].filter((p) => p.cues.length > 1);
}

/** PLACES THAT SHARE A HEADING'S LEADING WORDS ("HARBOR TERMINAL - MAIN HALL", "HARBOR TERMINAL - HALLWAY"):
 *  each set of two or more becomes one question for a person, "Put them inside it?". The place they would sit in is
 *  the place with just those words when there is one (`parent`), or a new place of that name. Nothing is put inside
 *  anything until a person says yes. */
export interface PlaceParent {
  /** the shared words, as the headings most often write them */
  name: string;
  /** the place already named with just those words, if any */
  parent?: number;
  /** the places that would sit inside it */
  members: number[];
}
export function placeParents(items: readonly Item[]): PlaceParent[] {
  const places = items.filter((x) => x.kind === 'place');
  const lead = (name: string): string | null => {
    const m = /^(.+?)\s+[-\u2013\u2014/:]\s+\S/.exec(name);
    return m ? m[1].trim() : null;
  };
  const sets = new Map<string, { said: Map<string, number>; members: number[] }>();
  for (const x of places) {
    const l = lead(x.name);
    if (!l || !norm(l)) continue;
    const k = norm(l);
    const set = sets.get(k) ?? { said: new Map<string, number>(), members: [] as number[] };
    set.said.set(l, (set.said.get(l) ?? 0) + 1);
    set.members.push(x.id);
    sets.set(k, set);
  }
  const out: PlaceParent[] = [];
  for (const [k, set] of sets) {
    const parent = places.find((x) => norm(x.name) === k)?.id;
    if (set.members.length < 2 && parent === undefined) continue;
    const name = [...set.said].sort((a, b) => b[1] - a[1])[0][0];
    out.push({ name, ...(parent !== undefined ? { parent } : {}), members: set.members });
  }
  return out.sort((a, b) => b.members.length - a.members.length);
}
