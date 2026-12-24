// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE WATCH, BY RULES: which of the count's mentions are the same person, place or thing. It walks the pages in order
// and uses no model. Where the rules cannot settle a pair, the pair becomes a question for a person (or for a decision
// model, where one is allowed); until it is answered, the two stay apart.
//
// Rules, in order:
//   characters  a cue's name is a character. A name in capitals, or a person phrase ("the deputy"), joins the character
//               whose cue name it is, or ends with or starts with (HANNA VOSS joins VOSS).
//   places      a heading's place is a place; the same words in another heading are the same place. A phrase in a
//               scene whose head word is the head word of that scene's place joins it ("the office" in SHERIFF'S
//               OFFICE), unless the phrase is held or worn. "the porch" in any scene is the one place whose name ends
//               in porch. A heading's time ("- THREE YEARS LATER"), spelling and spacing make no second place.
//   things      inside a scene, one head word with no clashing describing words is one thing. Across scenes, a thing
//               named with the, his, her, its or their, or with no article, joins the latest earlier thing of that head
//               word. A thing named with a or an in a later scene starts a new thing, and the pair becomes a question.
//               "another" always starts a new thing. Things with two different owners (Tomas's lantern, Ines's
//               lantern) are two things. With a-one-match on, a thing named with a or an is the earlier one when only
//               one earlier thing could be meant.
//   groups      a group of people (the team, COPS) is the same group only when named with the same words.
//   keep        a thing is kept when it is a vehicle, or is held, worn, named in capitals, or comes back in another
//               scene, unless every mention of it names an act, a feeling, a quantity or an event; a person, a group
//               of people or a place is always kept. The rest is the incidental tier.

import { on, type Switches } from './assumptions.ts';
import { nounType, sortOf } from './wordnet.ts';
import type { Mention } from './count.ts';
import { PLACE_WORD, plural } from './count.ts';

export type GroupKind = 'character' | 'place' | 'spot' | 'person' | 'group' | 'worn' | 'held' | 'vehicle' | 'animal' | 'object' | 'thing';

export interface Group {
  g: number;
  kind: GroupKind;
  /** the words of the mention that started it */
  label: string;
  /** mention ids, in page order */
  members: string[];
  /** scenes, from 1, in order */
  scenes: number[];
  held: boolean;
  worn: boolean;
  cap: boolean;
  /** most mentions name an act, a feeling, a quantity, an event or the like: not a thing (Relevance) */
  abstract: boolean;
  keep: boolean;
}

export interface Question {
  /** the earlier group and the new one */
  a: number;
  b: number;
  why: 'another' | 'clash' | 'owner' | 'a later "a"' | 'spelling' | 'short heading' | 'described';
  scene: number;
  mention: string;
}

export interface Watched {
  groups: Group[];
  /** mention id -> group */
  of: Record<string, number>;
  questions: Question[];
  /** a speaker who is another speaker under a second cue (TOMAS'S VOICE, YOUNG TOMAS): group -> the group it is */
  same: Record<number, number>;
}

const DEF = new Set(['the', 'his', 'her', 'its', 'their', 'my', 'your', 'our', 'this', 'that', 'these', 'those']);
/** somebody's, by a word that names nobody */
const HAD = new Set(['his', 'her', 'their', 'my', 'your', 'our']);
const COLOR = new Set('red blue green yellow black white gray grey brown orange purple pink silver gold golden tan dark light'.split(' '));
const SIZE = new Set('big small large little huge tiny tall short long'.split(' '));

/** lower case, letters and digits, without a leading the, a, an, his, her, their or its */
export const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(the|a|an|his|her|their|its) /, '');

/** describing words that cannot be the same thing: two different colors, or two different sizes */
function clash(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  for (const group of [COLOR, SIZE]) {
    const x = [...a].filter((w) => group.has(w));
    const y = [...b].filter((w) => group.has(w));
    if (x.length && y.length && !x.some((w) => y.includes(w))) return true;
  }
  return false;
}

/** A HEADING'S PLACE WITHOUT WHAT IS NOT THE PLACE: a time after a dash or a comma, a first place it only passes through
 *  ("VAN/EXT. MARKET"), spacing and punctuation, and a plural. */
const NUMBER = '(?:\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|few|several|many|some)';
const WHEN = new RegExp(`(?:\\s*[-\u2013\u2014,]\\s*(?:(?:${NUMBER}\\s+)?(?:moments?|minutes?|hours?|days?|weeks?|months?|years?)\\s+(?:later|earlier|before|after)|later|continuous|same|day|night|morning|evening|afternoon|dawn|dusk|sunset|sunrise|(?:just )?before (?:dawn|sunrise)|establishing|\\(establishing\\)|flashback|present|\\d{4}['\u2019]?s?))+\\s*$`, 'i');
export const placeKey = (text: string): string => {
  let t = text.replace(/^.*\/\s*(?:int|ext)\.?\s+/i, '');
  for (let was = ''; was !== t; ) (was = t), (t = t.replace(WHEN, ''));
  const k = norm(t.replace(/\b(\p{L}+)['\u2019]\s?s?(?=\s|$)/giu, '$1s'));
  return (k || norm(text)).split(' ').map(plural).join(' ');
};

/** words that name a spot by a place that is not it ("alley behind the hotel") */
const BESIDE = new Set('of behind in on at near outside inside above below under over beside across by from to front around past beyond'.split(' '));

/** rooms that stand before the building they are in ("LOBBY HARBOR HOTEL") */
const INSIDE = new Set('lobby balcony corridor hallway kitchen bathroom bedroom entrance roof basement stairs'.split(' '));

/** titles and ages that stand before a person's own name; MRS. and MISS are left out, since they name someone else */
const TITLE = new Set('young old older younger little teenage teen adult sheriff deputy officer detective sergeant sgt captain capt lieutenant lt major colonel general private agent inspector chief judge doctor dr professor prof nurse father sister brother reverend rev sensei coach king queen prince princess lord sir senator president mayor mr'.split(' '));
/** words that name a sort of person, not one person */
const sort = (w: string): boolean => TITLE.has(w) || /^\d+$/.test(w) || nounType(w) === 'person' || nounType(w) === 'group';

/** words before a person's cue that say which one of a sort, not a first name */
const WHICH = new Set('first second third fourth other another new giant big fat tall short small thin blond blonde red-haired bearded'.split(' '));

/** the same but for one letter, in names of five letters or more: a slip of the keyboard, or two people */
export function oneLetterApart(a: string, b: string): boolean {
  if (a === b || Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

/** the describing words of a phrase: every word before its head word, less the article */
const mods = (m: Mention): Set<string> => {
  const w = norm(m.text).split(' ');
  return new Set(w.slice(0, -1));
};

export function watch(mentions: readonly Mention[], sw?: Switches): Watched {
  const is = (name: string): boolean => on(sw, name);
  interface Working extends Omit<Group, 'scenes'> {
    scenes: Set<number>;
    mods: Set<string>;
    owners: Set<string>;
    /** the people named as wearing it */
    wearers: Set<string>;
    /** named as somebody's (his robe), and named as several (robes) */
    had: boolean;
    many: boolean;
    heads: Set<string>;
  }
  const groups: Working[] = [];
  const of: Record<string, number> = {};
  const questions: Question[] = [];
  /** how many of a group's mentions name a real thing: a group is no thing when most of them name none */
  const real = new Map<number, number>();
  const head = (m: Mention): string => (m.src === 'phrase' ? m.head : plural(norm(m.text).split(' ').pop() ?? ''));
  const make = (kind: GroupKind, label: string): Working => {
    const g: Working = { g: groups.length, kind, label, members: [], scenes: new Set(), mods: new Set(), owners: new Set(), wearers: new Set(), had: false, many: false, heads: new Set(), held: false, worn: false, cap: false, abstract: true, keep: false };
    groups.push(g);
    return g;
  };
  const put = (g: Working, m: Mention): void => {
    g.members.push(m.id);
    g.scenes.add(m.scene);
    if (m.src === 'phrase') for (const w of mods(m)) g.mods.add(w);
    const whose = ownerOf(m);
    if (whose) g.owners.add(whose);
    g.had ||= !!m.owner || (m.det !== null && HAD.has(m.det));
    g.many ||= m.src === 'phrase' && /[^s]s$/i.test(m.text);
    if (m.kind === 'worn' && m.by) g.wearers.add(norm(m.by));
    g.heads.add(head(m));
    g.held ||= m.kind === 'held';
    g.worn ||= m.kind === 'worn';
    g.cap ||= m.cap;
    if (!(m.src === 'phrase' && m.abstract)) real.set(g.g, (real.get(g.g) ?? 0) + 1);
    g.abstract = (real.get(g.g) ?? 0) * 2 < g.members.length;
    of[m.id] = g.g;
  };

  // characters first, from every cue, so a name in capitals before its first cue still finds it
  const chars = new Map<string, Working>();
  for (const m of mentions) if (m.src === 'cue' && norm(m.text) && !chars.has(norm(m.text))) chars.set(norm(m.text), make('character', m.text));
  // the scenes each speaker speaks in, so a short name two speakers share goes to the one speaking in that scene
  const spoke = new Map<Working, Set<number>>();
  for (const m of mentions) {
    const g = m.src === 'cue' ? chars.get(norm(m.text)) : undefined;
    if (g) spoke.set(g, (spoke.get(g) ?? new Set()).add(m.scene));
  }
  const charFor = (text: string, name = false, scene = 0): Working | null => {
    const t = norm(text);
    if (!t) return null;
    const exact = chars.get(t);
    if (exact) return exact;
    const w = t.split(' ');
    // one word in capitals that ends exactly one cue's name (INES, for YOUNG INES)
    if (w.length === 1) {
      const ends = [...chars].filter(([n]) => n.split(' ').pop() === t);
      if (ends.length === 1) return ends[0][1];
      // a short name only one speaker has, as any word of the cue: Okoro and Sensei for SENSEI OKORO
      if (name && is('short-name')) {
        const any = [...chars].filter(([n]) => n.split(' ').includes(t));
        if (any.length === 1) return any[0][1];
        const here = any.filter(([, g]) => spoke.get(g)?.has(scene));
        if (here.length === 1) return here[0][1];
      }
    }
    for (const [n, g] of chars) {
      const nw = n.split(' ');
      if (nw.length <= w.length && (w.slice(-nw.length).join(' ') === n || w.slice(0, nw.length).join(' ') === n)) return g;
    }
    return null;
  };

  /** who a thing belongs to, when a name says so: the speaker of that name, or the name itself */
  function ownerOf(m: Mention): string | null {
    if (!m.owner || !is('owners-differ')) return null;
    const g = charFor(m.owner, true, m.scene);
    return g ? `#${g.g}` : norm(m.owner);
  }
  const ownersClash = (g: Working | undefined, m: Mention): boolean => {
    const o = ownerOf(m);
    return !!g && !!o && g.owners.size > 0 && !g.owners.has(o);
  };

  // ONE SPEAKER UNDER TWO CUES. Each cue keeps its own entry, and `same` says which other speaker it is, so a person
  // can part them again.
  const same: Record<number, number> = {};
  for (const [n, g] of chars) {
    if (is('voice-cue')) {
      // TOMAS'S VOICE, and a cue with a mark the page printed badly (TOMAS {O.S.)
      const whose = /^(.+?)['\u2019]?s?\s+voice$/i.exec(g.label)?.[1] ?? (/[([{]/.test(g.label) ? g.label.split(/[([{]/)[0] : null);
      const who = whose ? chars.get(norm(whose)) ?? chars.get(norm(whose).replace(/ s$/, '')) : undefined;
      if (who && who !== g) {
        same[g.g] = who.g;
        continue;
      }
    }
    if (!is('title-name')) continue;
    // YOUNG TOMAS and TOMAS, SHERIFF VOSS and VOSS, HANNA VOSS and VOSS: the short name must be nobody else's
    const w = n.split(' ');
    if (w.length !== 1 || w[0].length < 3 || sort(w[0])) continue;
    const longer = [...chars].filter(([o, h]) => h !== g && same[h.g] === undefined && o.split(' ').length > 1 && o.split(' ').includes(w[0]) && !/['\u2019]s\b/i.test(h.label));
    const rest = longer.map(([o]) => o.split(' ').filter((x) => x !== w[0]));
    if (!longer.length || rest.some((r) => /^(mrs|ms|miss|lady|mama|mother|baby)$/.test(r[0]))) continue;
    // with titles and ages only, every one of them is that person; with a first name, only when there is just one
    if (rest.every((r) => r.every((x) => TITLE.has(x)))) for (const [, h] of longer) same[h.g] = g.g;
    else if (longer.length === 1 && longer[0][0].split(' ').pop() === w[0] && !rest[0].some((x) => sort(x) || WHICH.has(x))) same[g.g] = longer[0][1].g;
  }

  // places too, from every heading, so a place named in the action before its own scene still finds it
  const keyOf = (text: string): string => (is('heading-variants') ? placeKey(text) : norm(text));
  const places = new Map<string, Working>();
  for (const m of mentions) if (m.src === 'heading' && norm(m.text) && !places.has(keyOf(m.text))) places.set(keyOf(m.text), make('place', m.text));
  // "HOTEL LOBBY" and "HARBOR HOTEL LOBBY": the one longer heading that ends with those words. "ALLEY BEHIND HOTEL
  // LOBBY" is a spot named by the place, not the place; and one word alone (LOBBY) may be another one, so it is asked
  const shorter: [Working, Working][] = [];
  if (is('short-heading')) {
    const all = [...places.keys()];
    for (const k of all) {
      const longer = all.filter((x) => x.endsWith(' ' + k));
      if (longer.length !== 1 || BESIDE.has(k.split(' ')[0]) || longer[0].slice(0, -k.length).split(' ').some((x) => BESIDE.has(x)) || INSIDE.has(longer[0].split(' ')[0])) continue;
      const g = places.get(longer[0]) as Working;
      if (k.includes(' ')) places.set(k, g);
      else shorter.push([g, places.get(k) as Working]);
    }
  }
  /** the places whose name ends in a word: porch, for TOMAS'S HOUSE, PORCH */
  const placesBy = new Map<string, Working[]>();
  for (const [k, g] of places) {
    const w = k.split(' ').pop() as string;
    placesBy.set(w, [...new Set([...(placesBy.get(w) ?? []), g])]);
  }
  // MARLOW, in "FERRY OFFICE - MARLOW": a place with a name of its own, set off by a dash or a comma, is a place too
  const towns = new Map<string, Working>();
  const latest = new Map<string, Working>();
  const byHead = new Map<string, Working[]>();
  const people = new Map<string, Working>();
  const groupsBy = new Map<string, Working>();
  const byName = new Set<Working>();
  const scenePlaces = new Map<number, Working[]>();
  const ordered = [...mentions].sort((x, y) => x.scene - y.scene || x.para - y.para || x.span[0] - y.span[0]);
  // a name the action shows as a person once ("MIREL turns") is that person wherever it is named ("Mirel")
  const personNames = new Set(mentions.filter((m) => m.src === 'phrase' && m.kind === 'person' && m.name).map((m) => norm(m.text)));
  for (const raw of ordered) {
    const s = raw.scene;
    const m: Mention = raw.src === 'phrase' && raw.name && raw.kind !== 'person' && personNames.has(norm(raw.text)) ? { ...raw, kind: 'person' } : raw;
    if (m.src === 'cue') {
      const g = chars.get(norm(m.text));
      if (g) put(g, m);
      continue;
    }
    if (m.src === 'heading') {
      const g = places.get(keyOf(m.text));
      if (!g) continue;
      put(g, m);
      scenePlaces.set(s, [...(scenePlaces.get(s) ?? []), g]);
      continue;
    }
    if (m.within) {
      const key = keyOf(m.text);
      const g = places.get(key) ?? towns.get(key) ?? make('spot', m.text);
      if (!places.has(key)) towns.set(key, g);
      put(g, m);
      continue;
    }
    const h = head(m);
    // a speaker's name in the action, as the cue gives it ("Mara" for MARA), whatever its case
    const named = is('speaker-name') ? chars.get(norm(m.text)) : undefined;
    if (named) {
      put(named, m);
      continue;
    }
    if (m.kind === 'person' || m.cap || m.name) {
      const said0 = norm(m.text).split(' ');
      // "A RIVER PILOT" is not THE FERRY PILOT, and THE PILOTS are not one: with a word of its own where the cue has
      // another, or with a or an and a word the cue does not have, it is somebody else
      const byWord = charFor(h);
      const its = byWord ? norm(byWord.label).split(' ') : [];
      const own = !!byWord && (m.kind === 'group' || ([...mods(m)].some((w) => !its.includes(w)) && ((m.det !== null && /^(a|an|another)$/.test(m.det)) || its.some((w) => plural(w) !== h && !said0.includes(w)))));
      const g = charFor(m.text, m.name, s) ?? (own ? null : byWord);
      if (g) {
        put(g, m);
        continue;
      }
    }
    const said = norm(m.text);
    // a phrase that begins with a place's whole name is that place ("AMBULANCE 12 swings"), in any scene
    // but "the street kids" are no street, and "coffee" is no coffee shop
    const other = is('place-first') && ['group', 'person', 'animal', 'vehicle', 'worn'].includes(m.kind ?? '');
    const pg =
      (scenePlaces.get(s) ?? []).find((g) => g.heads.has(h) || norm(g.label).endsWith(is('place-first') ? ` ${h}` : h)) ??
      [...places.values()].find((g) => said === norm(g.label) || (!m.owner && !(other && !g.heads.has(h)) && said.startsWith(norm(g.label) + ' ')));
    if (pg && m.kind !== 'held' && m.kind !== 'worn') {
      put(pg, m);
      continue;
    }
    // "the porch", in any scene: the one place whose name ends in that word
    if (is('place-named') && m.kind !== 'held' && m.kind !== 'worn' && m.kind !== 'vehicle' && m.src === 'phrase' && m.det && DEF.has(m.det) && said.split(' ').length === 1 && PLACE_WORD.has(h)) {
      const ends = placesBy.get(h) ?? [];
      if (ends.length === 1) {
        put(ends[0], m);
        continue;
      }
    }
    if (m.kind === 'group' && is('group-words')) {
      // a group is the same group only by the same words: "the team" alone never joins the ferry team to the
      // Olympic team
      const same = groupsBy.get(said);
      const g = same && m.det !== 'another' ? same : make('group', m.text);
      put(g, m);
      groupsBy.set(said, g);
      continue;
    }
    if (m.kind === 'person') {
      // a person named again with the same words, and not with a or an, is the person named last with them; a name
      // that shares a word with exactly one other name, and has all its words or all of the other's, is that person
      // ("Voss" and "Hanna Voss")
      let same = is('same-words-person') ? people.get(said) : undefined;
      // the pattern: a sort of person with no name is a different person in each scene
      if (same && !m.name && is('role-per-scene') && !same.scenes.has(s)) same = undefined;
      if (!same && m.name) {
        const w = said.split(' ');
        const near = new Set([...people].filter(([n, g]) => byName.has(g) && n.split(' ').some((x) => w.includes(x))).map(([, g]) => g));
        const [only] = near;
        if (near.size === 1) {
          const ow = [...people].filter(([, g]) => g === only).map(([n]) => n.split(' '));
          if (ow.some((o) => o.every((x) => w.includes(x)) || w.every((x) => o.includes(x)))) same = only;
        }
      }
      const g = same && m.det !== 'another' && (m.det === null || DEF.has(m.det) || same.scenes.has(s)) ? same : make('person', m.text);
      put(g, m);
      people.set(said, g);
      if (m.name) byName.add(g);
      continue;
    }
    const mine = mods(m);
    const det = m.det;
    // the latest earlier thing of that word whose owner it can have
    const earlier = byHead.get(h) ?? [];
    let prev = latest.get(h);
    if (prev && ownersClash(prev, m)) prev = [...earlier].reverse().find((x) => !ownersClash(x, m)) ?? prev;
    const others = ownersClash(prev, m);
    let g: Working;
    const isNew = others || (det === 'another' && is('another-is-new')) || (is('clash') && clash(prev?.mods ?? new Set(), mine));
    const later = !!prev && !prev.scenes.has(s) && det !== null && !DEF.has(det) && !m.owner;
    // named with a or an in a later scene: the earlier one when just one could be meant, and nothing about it differs
    const agree = later && !isNew && is('a-one-match') ? earlier.filter((x) => !x.had && !x.many && !(m.kind === 'worn' && m.by && x.wearers.size > 0 && !x.wearers.has(norm(m.by))) && !clash(x.mods, mine) && [...mine].every((w) => x.mods.has(w)) && (mine.size > 0 || x.mods.size === 0 || earlier.length === 1)) : [];
    if (agree.length === 1 && (earlier.length === 1 || mine.size > 0)) prev = agree[0];
    if (prev && is('same-head-thing') && !isNew && (!later || !is('a-is-new') || agree.length === 1)) g = prev;
    else {
      g = make((m.kind === 'object' || m.kind === null) && PLACE_WORD.has(h) && is('place-words') ? 'spot' : ((m.kind ?? 'thing') as GroupKind), m.text);
      // two owners, two things: nothing to ask
      if (prev && is('same-head-thing') && !others) questions.push({ a: prev.g, b: g.g, why: det === 'another' ? 'another' : clash(prev.mods, mine) ? 'clash' : 'a later "a"', scene: s, mention: m.id });
      byHead.set(h, [...earlier, g]);
    }
    put(g, m);
    latest.set(h, g);
  }
  // MIREL and MIRREL: one letter apart, which may be a slip of the keyboard or two people, so a person is asked
  if (is('spelling-asked')) {
    const named = groups.filter((g) => (g.kind === 'character' || (g.kind === 'person' && byName.has(g))) && same[g.g] === undefined && !norm(g.label).split(' ').every(sort));
    for (let i = 0; i < named.length; i++)
      for (let j = i + 1; j < named.length; j++) {
        const x = norm(named[i].label), y = norm(named[j].label);
        if (!oneLetterApart(x, y) || !named[j].members.length) continue;
        const [a, b] = named[j].members.length > named[i].members.length ? [named[j], named[i]] : [named[i], named[j]];
        if (b.members.length) questions.push({ a: a.g, b: b.g, why: 'spelling', scene: Math.min(...b.scenes), mention: b.members[0] });
      }
  }
  // "the old man": a person the action describes and never names may be a speaker. Asked once for each such person, and only
  // when one speaker fits: that speaker speaks in every scene the description stands in, and nobody else who does could be it
  if (is('described-asked')) {
    const top = (g: Working): number => (same[g.g] === undefined ? g.g : top(groups[same[g.g]]));
    const paraOf = new Map(mentions.map((m) => [m.id, m.para] as const));
    const byId = new Map(mentions.map((m) => [m.id, m] as const));
    for (const g of groups) {
      if (g.kind !== 'person' || byName.has(g) || !g.members.length) continue;
      const first = byId.get(g.members[0]) as Mention;
      if (first.det === 'another') continue;
      const paras = new Set(g.members.map((id) => paraOf.get(id)));
      const fits = [...spoke].filter(([c, scenes]) => [...g.scenes].every((s) => scenes.has(s)) && !c.members.some((id) => byId.get(id)?.src === 'phrase' && paras.has(paraOf.get(id))));
      const who = new Set(fits.map(([c]) => top(c)));
      if (who.size === 1) questions.push({ a: [...who][0], b: g.g, why: 'described', scene: Math.min(...g.scenes), mention: g.members[0] });
    }
  }
  for (const [x, y] of shorter)
    if (x.members.length && y.members.length) {
      const [a, b] = Math.min(...x.scenes) <= Math.min(...y.scenes) ? [x, y] : [y, x];
      questions.push({ a: a.g, b: b.g, why: 'short heading', scene: Math.min(...b.scenes), mention: b.members[0] });
    }
  /** a sort of thing that is listed when named once */
  const headOf = new Map(mentions.map((m) => [m.id, m.head] as const));
  const once = (g: Pick<Group, 'kind' | 'members'>): boolean => {
    if (g.kind !== 'object' && g.kind !== 'worn' && g.kind !== 'thing') return false;
    const sort = sortOf(headOf.get(g.members[0]) ?? '');
    return !!sort && is(`${sort}-once`);
  };
  return {
    same,
    groups: groups.map(({ mods: _m, heads: _h, owners: _o, wearers: _w, had: _a, many: _y, ...g }) => ({
      ...g,
      scenes: [...g.scenes].sort((a, b) => a - b),
      // a person or a group of people is always kept, even named once; what names no thing at all never is
      keep:
        g.kind === 'character' ||
        g.kind === 'place' ||
        ((g.kind === 'person' || g.kind === 'group') && is('people-kept')) ||
        (!(g.abstract && is('abstract')) && ((is('held-worn') && (g.held || g.worn)) || (is('capitals') && g.cap) || (is('recurs') && g.scenes.size > 1) || towns.has(keyOf(g.label)) || (is('vehicle-once') && g.kind === 'vehicle') || once(g) || (is('named-once') && g.kind === 'object'))),
    })),
    of,
    questions,
  };
}
