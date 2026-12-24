// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// WHAT THE PAGES SIGNAL ABOUT A STORY'S OWN ASSUMPTIONS, for one question to a person in place of many. Nothing here
// changes the list: each signal is a question with what the pages show, and a person answers it.
//
//   laterPatterns   things named with a or an in a later scene, asked in two parts: clothes and things somebody has,
//                   and everything else. In most stories a lamp named again is the same lamp; in a story full of
//                   changes of clothes, a coat named again is another coat.
//   groupSets       groups of people that share a word for who they are (sailors, rowers), which may be one group.
//   kindMembers     the people whose names end in the same word as a kind of person (PILOT: THE FERRY PILOT).
//   otherNames      a name used only in speech, said to a speaker whose cue is another name.

import type { ScriptBlock } from '../../issuer/src/blocks.ts';
import { cueOccurrences } from '../../issuer/src/cues.ts';
import { readPages } from '../../issuer/src/pass.ts';
import { on, type Switches } from './assumptions.ts';
import { plural, type Mention } from './count.ts';
import type { Item } from './reading.ts';
import { norm, type Question } from './watch.ts';
import { nounType } from './wordnet.ts';

/** THE PAIRS WORTH ASKING: a pair is asked only when an answer can change the Atlas. One of the two is listed already,
 *  or both are of a known kind and could be, and neither names an act, a feeling, a quantity or an event, which no answer about sameness makes a thing. */
export function askable(items: readonly Item[], questions: readonly Question[], mentions: readonly Mention[]): Question[] {
  const byId = new Map(items.map((x) => [x.id, x] as const));
  const byMention = new Map(mentions.map((m) => [m.id, m] as const));
  const act = (x: Item): boolean => !x.keep && x.mentions.filter((id) => byMention.get(id)?.abstract).length * 2 > x.mentions.length;
  const known = (x: Item): boolean => !['unsorted', 'action', 'sound', 'event'].includes(x.kind);
  return questions.filter((q) => {
    const a = byId.get(q.a), b = byId.get(q.b);
    return !!a && !!b && (a.keep || b.keep || (known(a) && known(b))) && !act(a) && !act(b);
  });
}

const HAD = new Set(['his', 'her', 'their', 'my', 'your', 'our']);

export interface LaterPattern {
  /** clothes and things somebody has, or everything else */
  part: 'owned' | 'other';
  /** the pairs it settles, as places in the list of questions */
  pairs: number[];
  /** what the pages show for the word named in the most scenes: "A coat is named in 9 scenes and worn by 4 people." */
  shows?: { word: string; scenes: number; people: number; how?: 'worn' | 'held' };
}

/** The pairs a later "a" raises, in two parts, each with what the pages show. */
export function laterPatterns(items: readonly Item[], questions: readonly Question[], mentions: readonly Mention[]): LaterPattern[] {
  const byId = new Map(items.map((x) => [x.id, x] as const));
  const byMention = new Map(mentions.map((m) => [m.id, m] as const));
  const has = (m: Mention | undefined): boolean => !!m && (!!m.owner || (m.det !== null && HAD.has(m.det)));
  const owned = (q: Question): boolean => [q.a, q.b].some((id) => byId.get(id)?.kind === 'clothing' || byId.get(id)?.mentions.some((i) => has(byMention.get(i))));
  const who = new Set(items.filter((x) => x.kind === 'character').flatMap((x) => norm(x.name).split(' ')).filter((w) => w.length > 2 && !nounType(w)));
  for (const x of items) if (x.speaker) for (const w of norm(x.name).split(' ')) if (w.length > 2 && w !== 'the') who.add(w);
  const out: LaterPattern[] = [];
  for (const part of ['owned', 'other'] as const) {
    const pairs = questions.flatMap((q, i) => (q.why === 'a later "a"' && owned(q) === (part === 'owned') ? [i] : []));
    if (!pairs.length) continue;
    // the word that says the most: had by the most people, then named in the most scenes. A person's name is no thing.
    const heads = new Map<string, string>();
    for (const i of pairs) {
      const m = byMention.get(questions[i].mention);
      const word = m?.text.toLowerCase().match(/[\p{L}-]+$/u)?.[0];
      if (m?.head && !m.abstract && nounType(m.head) !== 'person' && !who.has(m.head)) heads.set(m.head, word && plural(word) === m.head ? word : (heads.get(m.head) ?? m.head));
    }
    let shows: LaterPattern['shows'];
    for (const [h, said1] of heads) {
      const mine = mentions.filter((m) => m.src === 'phrase' && m.head === h && !m.name);
      const scenes = new Set(mine.map((m) => m.scene)).size;
      const as = (kind: string): number => mine.filter((m) => m.kind === kind).length * 2;
      const word = said1.endsWith('s') && nounType(h) ? h : said1;
      const how: 'worn' | 'held' | undefined = as('worn') > mine.length ? 'worn' : as('held') > mine.length ? 'held' : undefined;
      const last = (x: string): string => norm(x).split(' ').pop() ?? '';
      const people = !how ? 0 : new Set(mine.map((m) => m.owner ?? (m.kind === how ? m.by : null)).filter((x): x is string => !!x && who.has(last(x))).map(last)).size;
      const said = { word, scenes, people: people > 1 ? people : 0, ...(how ? { how } : {}) };
      if (scenes > 1 && (!shows || said.people > shows.people || (said.people === shows.people && scenes > shows.scenes))) shows = said;
    }
    out.push({ part, pairs, ...(shows ? { shows } : {}) });
  }
  return out;
}

export interface GroupSet {
  /** the word the groups share */
  word: string;
  /** the groups, the one in the most scenes first */
  members: number[];
}

/** Groups of people that share a word for who they are, three or more of them: "these groups look like one group". Asked
 *  only when the assumption `groups-alike` is switched on. */
export function groupSets(items: readonly Item[], sw?: Switches): GroupSet[] {
  if (!on(sw, 'groups-alike')) return [];
  const LOOSE = new Set('man woman people person other one two group crowd member'.split(' '));
  const groups = items.filter((x) => x.kind === 'group' && x.keep);
  const by = new Map<string, Item[]>();
  for (const x of groups) {
    const words = new Set([x.name, ...x.also].flatMap((s) => norm(s).split(' ')).map((w) => plural(w.replace(/men$/, 'man').replace(/children$/, 'child'))));
    for (const w of words) if (!LOOSE.has(w) && w.length > 2 && nounType(w) === 'person') by.set(w, [...(by.get(w) ?? []), x]);
  }
  const taken = new Set<number>();
  const out: GroupSet[] = [];
  for (const [word, xs] of [...by].sort((a, b) => b[1].length - a[1].length)) {
    const members = xs.filter((x) => !taken.has(x.id));
    if (members.length < 3) continue;
    for (const x of members) taken.add(x.id);
    out.push({ word, members: members.sort((a, b) => b.scenes.length - a.scenes.length || a.scenes[0] - b.scenes[0]).map((x) => x.id) });
  }
  return out;
}

/** The people whose names end in the same word as this one: the ferry pilot and PILOT #2, for PILOT. */
export function kindMembers(items: readonly Item[], id: number): number[] {
  const last = (s: string): string => plural(norm(s).replace(/ (no )?\d+$/, '').split(' ').pop() ?? '');
  const x = items.find((y) => y.id === id);
  if (!x) return [];
  const w = last(x.name);
  return items.filter((y) => y.id !== id && y.keep && y.kind === 'character' && last(y.name) === w).map((y) => y.id);
}

export interface OtherName {
  /** the name used in speech */
  name: string;
  /** the speaker it is said to */
  speaker: number;
  /** the scenes it is said to them in, from 1 */
  scenes: number[];
  /** how many times it was said to somebody, and how many of those to this speaker */
  said: number;
  to: number;
}

const NOT_NAMES = new Set('god jesus christ lord okay ok yes no hey hi hello goodbye bye oh ah ha well please thanks sorry look listen wait come now maybe sure right good'.split(' '));

/** A NAME USED ONLY IN SPEECH, SAID TO A SPEAKER WHOSE CUE IS ANOTHER NAME. It is said to somebody when it stands where a
 *  name one speaks to stands: first or last in a sentence, set off by a comma ("Rosalind, come in." "Sit, Rosalind.").
 *  Who it is said to is the other speaker when a scene has two, or else whoever speaks just before or just after. */
export function otherNames(blocks: readonly ScriptBlock[], items: readonly Item[], minScenes = 2): OtherName[] {
  const read = readPages(blocks);
  const cue = new Map(cueOccurrences(blocks).map((c) => [c.anchor, c.name] as const));
  const speakers = new Map(items.filter((x) => x.speaker).map((x) => [norm(x.name), x] as const));
  const top = (x: Item): Item => (x.same !== undefined ? top(items.find((y) => y.id === x.same) as Item) : x);
  const cueWords = new Set([...speakers.keys()].flatMap((n) => n.split(' ')));
  // a word the pages also write in small letters is no name (sir, honey)
  const small = new Set(blocks.flatMap((b) => b.text.match(/(?<![\p{L}’'])\p{Ll}[\p{L}]+/gu) ?? []));
  const lines: Array<{ scene: number; who: Item; text: string }> = [];
  let who: Item | undefined;
  blocks.forEach((b, i) => {
    const scene = read.sceneOfBlock[i] + 1;
    if (b.kind === 'character') {
      const x = speakers.get(norm(cue.get(i) ?? ''));
      who = x && top(x);
    } else if (b.kind === 'dialogue' && who && scene > 0) lines.push({ scene, who, text: b.text });
    else if (b.kind !== 'parenthetical') who = undefined;
  });
  const inScene = new Map<number, Set<Item>>();
  for (const l of lines) inScene.set(l.scene, (inScene.get(l.scene) ?? new Set()).add(l.who));
  const NAME = "((?:(?:Mr|Mrs|Ms|Miss|Dr|Aunt|Uncle)\\.? )?\\p{Lu}\\p{Ll}[\\p{L}’'-]+(?: \\p{Lu}\\p{Ll}[\\p{L}’'-]+)?)";
  const CALLED = new RegExp(`(?:^|[.!?…-] ?)${NAME}(?=[,!?]|\\.{3}| ?-- ?)|, ${NAME}(?=[.!?…]|$)`, 'gu');
  const said = new Map<string, { name: string; to: Map<Item, Set<number>>; n: Map<Item, number>; all: number }>();
  lines.forEach((l, i) => {
    for (const m of l.text.matchAll(CALLED)) {
      const name = (m[1] ?? m[2]).trim();
      const w = norm(name).split(' ');
      if (w.some((x) => cueWords.has(x) || NOT_NAMES.has(x)) || small.has(w[w.length - 1])) continue;
      const here = [...(inScene.get(l.scene) ?? [])].filter((x) => x !== l.who);
      const near = (x: { scene: number; who: Item }): boolean => x.scene === l.scene && x.who !== l.who;
      const to = here.length === 1 ? here : [...new Set([lines.slice(i + 1).find(near)?.who, lines.slice(0, i).reverse().find(near)?.who])].filter((x): x is Item => !!x);
      if (!to.length) continue;
      const k = w.filter((x) => !/^(mr|mrs|ms|miss|dr)$/.test(x)).join(' ');
      const s = said.get(k) ?? { name, to: new Map(), n: new Map(), all: 0 };
      s.all++;
      for (const x of to) {
        s.n.set(x, (s.n.get(x) ?? 0) + 1);
        s.to.set(x, (s.to.get(x) ?? new Set()).add(l.scene));
      }
      said.set(k, s);
    }
  });
  const out: OtherName[] = [];
  for (const s of said.values()) {
    const [best] = [...s.n].sort((a, b) => b[1] - a[1]);
    if (!best || best[1] < 3 || best[1] * 5 < s.all * 3) continue;
    const scenes = [...(s.to.get(best[0]) ?? [])].sort((a, b) => a - b);
    if (scenes.length < minScenes) continue;
    // a name the action uses too is somebody of their own (a bird called Pim), unless it is the speaker's own last name
    const cued = norm(best[0].name).split(' ');
    const word = norm(s.name).split(' ').pop() as string;
    const spoken = lines.filter((l) => norm(l.text).split(' ').includes(word)).length;
    const shown = blocks.filter((b) => {
      const w = b.kind === 'action' ? norm(b.text).split(' ') : [];
      return w.some((x, i) => x === word && !cued.includes(w[i - 1]));
    }).length;
    if (shown * 3 > spoken) continue;
    out.push({ name: s.name, speaker: best[0].id, scenes, said: s.all, to: best[1] });
  }
  return out.sort((a, b) => b.scenes.length - a.scenes.length || b.to - a.to);
}
