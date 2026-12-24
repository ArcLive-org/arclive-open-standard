// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE COUNT: every name the pages give, scene by scene, with no model.
//
//   - A person who speaks is named by the cue (the issuer's own cue reading, ../../issuer/src/cues.ts).
//   - A place is named by the scene heading (the issuer's own heading reading).
//   - Everything else is a noun phrase in an action paragraph, found by compromise (MIT, runs in Node and in a
//     browser). A phrase is split where the library joined several: at and, or, & and commas ("Tomas & Ines" is
//     two people), at "of" before a name (the arms of Sensei Okoro), and at a verb it read as a noun after a name
//     ("Tomas bows" is Tomas). List numbering ("3) Mavo Quill") is dropped.
//   - A phrase gets a kind from a word list (clothing, a vehicle, an animal, a sort of person, a group of people), from
//     a name that acts or that the library knows as a person's, from a verb just before it (held, worn), or from the
//     main sense of its head word in WordNet (wordnet.ts). Otherwise it has no kind, and the person sorts it.
//
// The same pages give the same mentions, in the same order: nothing here is random.

import nlp from 'compromise';

import type { ScriptBlock } from '../../issuer/src/blocks.ts';
import { cueOccurrences } from '../../issuer/src/cues.ts';
import { readPages, type PagesRead } from '../../issuer/src/pass.ts';
import { ABSTRACT, abstractWord, alsoThing, inDictionary, nounType } from './wordnet.ts';
import { on, type Switches } from './assumptions.ts';

/** a group is several people named as one (the team, COPS); an object is a made thing WordNet knows, with no list or
 *  verb to say more */
export type MentionKind = 'place' | 'person' | 'group' | 'worn' | 'held' | 'vehicle' | 'animal' | 'object' | null;

export interface Mention {
  id: string;
  /** the scene, from 1 */
  scene: number;
  /** the paragraph's index among the blocks, from 0 */
  para: number;
  src: 'heading' | 'cue' | 'phrase';
  /** the words as the page has them */
  text: string;
  /** the head word, lower case, a plural made singular */
  head: string;
  kind: MentionKind;
  /** the word before the phrase that says which one: the, a, his, another */
  det: string | null;
  /** a verb just before the phrase that says it is held or worn */
  verb: string | null;
  /** whose it is, when a name says so (Tomas, for "Tomas's lantern"); his and her say nobody by name */
  owner: string | null;
  /** the last name before the verb that holds or wears it, in the same sentence: who has it here */
  by: string | null;
  /** the phrase has a word in capitals in it */
  cap: boolean;
  /** every word is a name's (Tomas, Sensei Okoro, Mavo Quill): no the or a, each word with a capital */
  name: boolean;
  /** a noun stands before the head word (the map case) */
  compound: boolean;
  /** the head word names an act, a feeling, a quantity, an event or the like, not a thing (WordNet) */
  abstract: boolean;
  /** a place named inside a longer heading */
  within?: true;
  /** where the words stand in the paragraph */
  span: [number, number];
}

const W = (s: string): Set<string> => new Set(s.split(' '));
const CLOTHING = W('shirt coat jacket hat cap boots boot shoes shoe socks pants trousers jeans dress skirt suit tie vest gloves glove scarf belt sweater robe gown uniform overcoat parka hood helmet glasses sunglasses goggles apron bandana collar sleeve badge watch ring necklace earrings bracelet stetson guayabera blouse slippers sneakers tuxedo jumpsuit poncho mask bandage sling towel scrubs scrub hoodie cardigan leggings heels');
/** parts of a body, and marks on one: never an element by themselves (a hand that is cut off is a thing, and a person
 *  or a model reads that) */
const BODY = W('hand hands fist fists face faces eye eyes head heads arm arms leg legs foot feet finger fingers thumb mouth lip lips nose ear ears hair cheek cheeks chin jaw neck shoulder shoulders chest back knee knees wrist wrists elbow skin tooth teeth tongue brow forehead throat stomach belly hip hips palm palms body waist ankle ankles thigh thighs forearm forearms eyebrow eyebrows lap breath voice gaze glance look smile tear tears wound blood sweat');
const VEHICLE = W('car truck pickup van bus cab taxi sedan wagon jeep motorcycle bike bicycle plane airplane airship blimp helicopter boat ship tractor trailer cruiser ambulance limousine vehicle convertible train balloon dirigible zeppelin');
const PERSON = W('man woman boy girl kid child deputy sheriff driver clerk officer cop guard mother father wife husband son daughter friend stranger figure youth nurse doctor waitress proprietor cashier manager salesman cabbie agent passenger prisoner corpse body customer people men women boys girls kids children');
const ANIMAL = W('dog dogs puppy cat bird birds horse cow cattle pig chicken snake rabbit deer coyote fish squirrel bear wolf tortoise');
const HOLD = W('hold holds holding pick picks picked hand hands handed drop drops dropped pocket pockets grab grabs grabbed take takes took carry carries carrying give gives toss tosses throw throws lift lifts hoist raise raises aim aims point points load loads draw draws clutch clutches grip grips snatch snatches swing swings drag drags set sets put puts place places pull pulls slide slides open opens close closes count counts wave waves fire fires sip sips drink drinks light lights read reads dial dials unwrap wrap lay lays hang hangs bring brings reach reaches');
const WEAR = W('wear wears wearing wore don dons button buttons zip zips remove removes strip strips');
/** words that direct the camera or the cut, not things in the story */
const DIRECTION = /\b(shots?|angles?|pov|montage|insert|close[- ]?ups?|closeups?|back to scene|series of|super|subtitles?|intercut|fade|dissolve|cut to|wide on|close on|reverse)\b/i;
/** the room and the world around it, and words that often name no thing: the rules list one only when someone holds or wears
 *  it. A door or a wall the pages name is an element (SPEC.md 5.1), and these rules cannot tell it from a turn of phrase. */
const SETTING = W('door doors doorway wall walls floor floors ground ceiling window windows roof corner corners stair stairs step steps hallway hall room air sky cloud clouds water wind light lights dark darkness sun moon street road edge side sides distance horizon view frame shadow shadows space top bottom middle front rear end ends way time times moment moments thing things something nothing anything everything one ones others other place places part parts point direction life world sound sounds noise movement motion day night morning evening afternoon minute minutes second seconds hour hours year years beat beats silence surface same line lines row rows area spot glow smoke dust forward past there here all going answer length focus back away inside outside');
const OPEN = W('open opens close closes push pushes pull pulls');
const PRONOUN = /^(he|she|it|they|him|her|them|we|you|i|his|its|their|me|us)$/;

export const plural = (w: string): string => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/** Words in capitals are given a first capital only, the same length, so the library reads HALVARD as a name and the
 *  spans still stand on the page's own letters. */
const recase = (t: string): string => t.replace(/\b[A-Z][A-Z'\-]+\b/g, (w) => w[0] + w.slice(1).toLowerCase());

/** groups of people: never one person, and never joined to another group by this word alone */
const GROUP = W('team teams crew crews squad squads crowd crowds gang gangs staff family families band bands audience audiences class classes troupe delegation committee police army mob orchestra choir jury panel club couple');
/** plurals that do not end in s */
const MANY = W('men women people children folk folks police crowd');
/** sorts of person beyond the word list, mostly from the sports and the work a script shows */
const ROLE = W('coach ref referee official athlete player fighter judoka sensei student reporter photographer correspondent fan spectator waiter bartender host announcer commentator teammate opponent champion competitor employee boss assistant secretary teacher priest soldier thug medic paramedic surgeon lawyer judge agent detective trainer server hostess usher bouncer pilot');
/** acts that a verb like take or give turns into a phrase (takes a bow, gives a nod): what is done, not what is held */
const ACT = W('nod shrug bow bite sip swig gulp puff look glance peek hit punch kick jab pull push shove tug choke throw takedown tackle hug kiss fall trip tumble turn step stride walk run jump leap shake shiver laugh giggle sob groan moan grunt sigh gasp scream yell shout whisper cough signal gesture salute smile grin frown wink stare chase dance');
/** words that are a thing only when someone holds one: a match is first a contest, a bow a greeting, a stand a stance */
const HELD_ONLY = W('match bow stand bout fight round');
/** words that stand for no thing even after a verb of holding */
const NEVER = W('forth forward backward backwards onward upright apart other others right left air old position center');
const LIGHT = W('take takes took give gives gave throw throws draw draws hand hands');
const MEASURE = W('degree degrees fahrenheit celsius percent kg kilo kilos pound pounds mile miles inch inches meter meters o\'clock');
/** rooms, buildings and stretches of ground: a place the action names, never a thing */
export const PLACE_WORD = W('office entrance exit lobby hallway kitchen bathroom bedroom corridor alley station hotel motel school church bank garage camp tunnel island river building house apartment store shop restaurant bar market hospital airport stadium arena warehouse yard garden park road highway bridge stall porch attic basement cellar village town city beach field forest desert mountain hill cliff cave harbor dock pier courtroom courthouse theater museum library cemetery barn cabin veranda deck gangplank ramp cockpit hangar pharmacy cafe labyrinth cell vault balcony terrace courtyard driveway sidewalk intersection stairwell lounge ballroom');
/** in "a load of musicians" the musicians are meant; in "the boos of the crowd" the boos are */
const HOW_MANY = W('load loads group groups pair couple number bunch crowd team line row lot lots handful dozen dozens hundreds thousands swarm mob gang band one some any all most both each several many few rest half kind sort');

/** sounds, which a script writes in capitals: never a person */
const SOUND = W('pop pops bang bangs crash crashes boom booms thud thuds slam slams beep beeps buzz click clicks crack cracks thump thumps whoosh smash honk honks screech roar roars music song songs knock knocks ring rings ding dings whistle whistles horn horns siren sirens applause cheer cheers scream screams boo boos snap snaps');

/** worn things whose word is also a sound (a ring) */
const WORN_TOO = W('ring rings watch');

/** acts of the voice: heard, so a sound and not a thing done with the body */
const VOICED = W('sob sobs groan groans moan moans grunt grunts gasp gasps scream screams yell yells shout shouts laugh laughs giggle giggles sigh sighs cough coughs whisper whispers roar roars');

/** what a phrase names when it is no thing: something heard, something a person does, or neither */
export function happens(text: string, head: string): 'action' | 'sound' | null {
  const raw = text.toLowerCase().match(/[\p{L}-]+$/u)?.[0] ?? head;
  if (SOUND.has(raw) || VOICED.has(raw) || VOICED.has(head)) return 'sound';
  return ACT.has(head) || nounType(raw) === 'act' || nounType(head) === 'act' ? 'action' : null;
}

/** words that make a sort of person several people */
const SEVERAL = W('several many few some both all two three four five six seven eight nine ten dozen half-dozen dozens hundreds');

const kindOf = (head: string, raw: string, verb: string | null, person: boolean, several: boolean, groups = true): MentionKind => {
  // a group word, or several of a sort of person ("The two jockey"), is a group even when named
  if (groups && (GROUP.has(head) || GROUP.has(raw) || MANY.has(raw))) return 'group';
  if (person) return several && groups ? 'group' : 'person';
  if (CLOTHING.has(head) || (verb && WEAR.has(verb))) return 'worn';
  if (VEHICLE.has(head)) return 'vehicle';
  if (ANIMAL.has(head)) return 'animal';
  // the word as written first: "bleachers" is a made thing, though "bleacher" is a person
  const type = nounType(raw) ?? nounType(head);
  const many = raw !== head || several;
  // a word whose first sense is a person but which also names a thing ("pop", "bourbon", "hanger") is left to the
  // other rules; WordNet's groups are not used, since its first group sense is often furniture or a heap ("table", "pile")
  if (PERSON.has(head) || ROLE.has(head) || (type === 'person' && !alsoThing(raw) && !SOUND.has(raw))) return many && groups ? 'group' : 'person';
  if (type === 'animal') return 'animal';
  if (verb && HOLD.has(verb)) return 'held';
  // "table" is first a group of people at one in WordNet, and also the made thing
  if (type === 'group' && alsoThing(raw)) return 'object';
  if (type === 'artifact' || type === 'food' || type === 'substance' || type === 'object') return 'object';
  return null;
};

interface Term {
  text?: string;
  /** the marks just before and after the word */
  pre?: string;
  post?: string;
  normal?: string;
  tags?: string[];
  offset?: { start: number; length: number };
}
const has = (x: Term, g: string): boolean => (x.tags ?? []).includes(g);
const bare = (s?: string): string => (s ?? '').replace(/^[^\p{L}\p{N}&]+|[^\p{L}\p{N}'’&]+$/gu, '');
const capital = (x: Term): boolean => /^\p{Lu}/u.test(bare(x.text));
const possessive = (x: Term): boolean => has(x, 'Possessive') || /['’]s$/i.test(bare(x.text));
const nameWord = (x: Term): boolean => !has(x, 'Value') && (has(x, 'ProperNoun') || has(x, 'Person') || capital(x)) && !has(x, 'Determiner') && !has(x, 'Pronoun') && !PRONOUN.test(bare(x.text).toLowerCase());
const NUMBERING = /^\(?\d+[).]$/;
const JOIN = W('and or & but then nor plus');
const verbs = new Map<string, boolean>();
/** a word with a verb's ending (bows, turns, watching, ducked) that the library reads as a verb after "he" */
export function verbLike(word: string): boolean {
  const w = word.toLowerCase();
  if (!/^[a-z]+$/.test(w) || !/(s|ing|ed)$/.test(w) || /ss$/.test(w)) return false;
  let v = verbs.get(w);
  if (v === undefined) verbs.set(w, (v = nlp(`he ${w}`).has('#Verb')));
  return v;
}

/** a word that says what several people do (Tomas and Bastier watch) */
const doLike = (word: string): boolean => /^[a-z]+$/.test(word) && nlp(`they ${word} and leave`).has('^they #Verb');

/** the parts of one phrase the library found, where it joined several */
function partsOf(terms: Term[], split = true): Term[][] {
  if (!split) return [terms];
  const parts: Term[][] = [];
  let cur: Term[] = [];
  const close = (): void => {
    if (cur.length) parts.push(cur);
    cur = [];
  };
  let gloss = false;
  terms.forEach((x, i) => {
    let raw = (x.text ?? '').trim();
    // "a high kick (grand battement)": what stands in brackets says the same thing again, so the name ends before it
    if (gloss) {
      if ((raw + (x.post ?? '')).includes(')')) gloss = false;
      return;
    }
    const open = (x.pre ?? '').includes('(') ? 0 : raw.indexOf('(');
    if (open > 0 || (open === 0 && cur.length)) {
      gloss = !(raw + (x.post ?? '')).includes(')');
      if (!open) return close();
      raw = raw.slice(0, open);
      cur.push({ ...x, text: raw, normal: bare(raw).toLowerCase() });
      return close();
    }
    const w = bare(raw).toLowerCase();
    // list numbering and a joining word at the start are not part of the name
    if (!cur.length && (NUMBERING.test(raw) || JOIN.has(w) || raw === '&')) return;
    if (JOIN.has(w) || raw === '&') return close();
    // the arms of Sensei Okoro: the name is its own phrase
    if (w === 'of' && terms[i + 1] && nameWord(terms[i + 1])) return close();
    // a man in a raincoat, the boos of the crowd: two things, each its own phrase; "a crate of oranges" stays one
    const next = terms[i + 1];
    if (cur.length && next && /^(in|on|at|from|with|inside|near|behind|under)$/.test(w)) return close();
    if (cur.length && next && w === 'of' && (has(next, 'Determiner') || possessive(next) || PRONOUN.test(bare(next.text).toLowerCase())) && !HOW_MANY.has((cur[cur.length - 1].normal ?? '').toLowerCase())) return close();
    // Tomas bows, Bastier hands Tomas: a verb read as a noun after a name ends the name, and is not kept
    const prev = cur[cur.length - 1];
    if (prev && cur.every(nameWord) && !cur.every((y) => has(y, 'Adjective') && !/er$/i.test(bare(y.text))) && !possessive(prev) && !capital(x) && (verbLike(w) || (has(prev, 'Person') && /[^s]s$/.test(w)))) return close();
    cur.push(x);
    if (/[,;:]$/.test(raw)) close();
  });
  close();
  return parts;
}

interface Phrase {
  start: number;
  end: number;
  head: string;
  raw: string;
  det: string | null;
  verb: string | null;
  owner: string | null;
  by: string | null;
  name: boolean;
  person: boolean;
  several: boolean;
  compound: boolean;
}

/** The noun phrases of one action paragraph. */
function phrases(text: string, sw?: Switches): Phrase[] {
  const t = recase(text);
  const out: Phrase[] = [];
  const doc = nlp(t);
  // a sentence in which the library found no verb has read its verb as a noun ("The engine starts.")
  const verbless = (doc.sentences().json({ offset: true, terms: { text: true, normal: true, tags: true } }) as Array<{ offset: { start: number; length: number }; terms: Term[] }>)
    .filter((x) => !x.terms.some((term) => (term.tags ?? []).includes('Verb') && !(term.tags ?? []).includes('Particle')))
    .map((x) => [x.offset.start, x.offset.start + x.offset.length] as const);
  const nouns = doc.nouns().json({ offset: true, terms: { text: true, pre: true, post: true, normal: true, tags: true, offset: true } } as object) as Array<{ terms?: Term[] }>;
  for (const n of nouns) {
    for (let terms of partsOf(n.terms ?? [], on(sw, 'split-names'))) {
      // "of people", "in the air": the small word before the name is not part of it
      while (terms.length > 1 && /^(of|in|on|at|to|from|with|see|by)$/i.test(bare(terms[0].text))) terms = terms.slice(1);
      if (terms.length > 2 && /^high$/i.test(bare(terms[0].text)) && /^fives?$/i.test(bare(terms[1].text))) terms = terms.slice(2);
      // "high-five Mavo Quill": a word in small letters before a person's name is what is done to them
      if (on(sw, 'split-names')) while (terms.length > 1 && !capital(terms[0]) && !has(terms[0], 'Determiner') && !possessive(terms[0]) && !has(terms[0], 'Value') && terms.slice(1).every(nameWord) && terms.slice(1).some((x) => has(x, 'Person'))) terms = terms.slice(1);
      if (!terms.length || terms.some((x) => !x.offset)) continue;
      let start = terms[0].offset!.start;
      // "the late-night crowd": a piece of a joined word is not a name
      if (t[start - 1] === '-' && terms.length === 1) continue;
      // "... Tomas and bows": a word with a verb's ending, with no the or a, right after a name or he, she, they is a verb
      const before = t.slice(0, start).trim().split(/\s+/).filter(Boolean);
      const joined = /^(and|&)$/i.test(bare(before[before.length - 1]) || before[before.length - 1] || '');
      while (before.length && JOIN.has(bare(before[before.length - 1]).toLowerCase())) before.pop();
      const left = before.pop() ?? '';
      // "Tomas, Bastier and Ilke watch": the last word is what they do
      if (joined && terms.length > 1 && terms.slice(0, -1).every(nameWord) && !possessive(terms[terms.length - 2]) && !capital(terms[terms.length - 1]) && doLike(bare(terms[terms.length - 1].text))) terms = terms.slice(0, -1);
      if (verbLike(bare(terms[0].text)) && !/^of$/i.test(bare(terms[1]?.text)) && !/[.!?]$/.test(left) && (/^(he|she|they|it|we|i|you)$/i.test(bare(left)) || (/^\p{Lu}/u.test(left) && !/['’]s$/i.test(bare(left))))) {
        terms = terms.slice(1);
        if (!terms.length) continue;
        start = terms[0].offset!.start;
      }
      // in a sentence with no verb, a phrase that ends in two nouns gives up the last one
      const last2 = terms.slice(-2);
      if (verbless.some(([a, b]) => start >= a && start < b) && last2.length === 2 && last2.every((x) => has(x, 'Noun')) && !has(last2[0], 'Possessive') && !last2[1].tags?.some((g) => g === 'ProperNoun' || g === 'Person')) terms = terms.slice(0, -1);
      // "The kettle WHISTLES", "her patience frays": a last word with a verb's ending, in capitals when the word before
      // it is not or in a sentence with no verb, is what the thing does
      else if (last2.length === 2 && terms.length > 1 && has(last2[0], 'Noun') && !possessive(last2[0]) && verbLike(bare(last2[1].text))) {
        const page = (x: Term): string => text.slice(x.offset!.start, x.offset!.start + (x.text ?? '').trim().length);
        const shout = /^[A-Z]{3,}/.test(bare(page(last2[1]))) && /[a-z]/.test(page(last2[0]));
        const feeling = ABSTRACT.has(nounType(bare(last2[0].text).toLowerCase()) ?? '') && possessive(terms[0]) && /^\s*[.!?]/.test(t.slice(last2[1].offset!.start + bare(last2[1].text).length));
        if (shout || feeling || (verbless.some(([a, b]) => start >= a && start < b) && terms.some((x) => has(x, 'Determiner') || possessive(x)))) terms = terms.slice(0, -1);
      }
      // the phrase must end in a word the library reads only as a noun ("CALLS OUT" is a verb), and not in Tomas's
      const end = terms[terms.length - 1];
      // a name the library takes for an adjective ("Bastier turns"): a capitalized word before a verb is still a name
      const after = end?.offset ? bare(t.slice(end.offset.start + (end.text ?? '').trim().length).trim().split(/\s+/)[0]) : '';
      const misread = !!end && terms.every(nameWord) && has(end, 'Adjective') && verbLike(after);
      if (!end || (!has(end, 'Noun') && !misread) || (end.tags ?? []).some((g) => g === 'Verb' || g === 'Adverb' || g === 'Pronoun') || possessive(end)) continue;
      let raw = (end.normal ?? '').toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, '');
      // "the boos of the crowd", "a crate of oranges": what is named is the word before "of", unless it says how many
      const of = terms.findIndex((x, i) => i > 0 && /^of$/i.test(bare(x.text)));
      const lead = of > 0 ? terms[of - 1] : undefined;
      if (lead && has(lead, 'Noun') && !HOW_MANY.has((lead.normal ?? '').toLowerCase()) && !HOW_MANY.has(plural((lead.normal ?? '').toLowerCase()))) raw = (lead.normal ?? '').toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, '');
      const within = lead && raw !== (end.normal ?? '').toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, '');
      if (MEASURE.has(raw) || NEVER.has(raw)) continue;
      // "the bottle EXPLODES": one word with a verb's ending that is no noun
      if (terms.length === 1 && verbLike(raw) && !nounType(raw) && !nounType(plural(raw)) && !has(end, 'Person')) continue;
      if (raw.length < 3 || PRONOUN.test(raw) || BODY.has(raw)) continue;
      const said = t.slice(start, end.offset!.start + (end.text ?? '').trim().length).replace(/[.,;:!?"”)]+$/, '');
      if (!said || DIRECTION.test(said)) continue;
      const det = terms.find((x) => has(x, 'Determiner') || has(x, 'Possessive'))?.normal ?? null;
      // one word that only says a color or a size ("Long.") is no name
      const name = terms.every(nameWord) && !(terms.length === 1 && has(end, 'Adjective') && !misread);
      // whose it is, when a name says so: "Tomas's lantern"
      const own = /^(.+?)(?:['’]s|s['’])\s/.exec(said)?.[1];
      const owner = own && /^\p{Lu}/u.test(own) ? own : null;
      const words = t.slice(0, start).trim().split(/\s+/).slice(-2).map((x) => x.toLowerCase().replace(/[^a-z]/g, ''));
      // "falls to the ground", "hangs in the air": after to, at, in or into the thing is where it happens, not what is held
      if (/^(to|at|in|into|onto)$/.test(words[1] ?? '')) words.length = 0;
      const sentence = t.slice(0, start).split(/[.!?]\s/).pop() ?? '';
      const who = [...sentence.matchAll(/\p{Lu}[\p{L}’'-]+(?: \p{Lu}[\p{L}’'-]+)*/gu)].map((x) => x[0]).filter((x) => !/^(The|A|An|His|Her|He|She|They|It|As|In|On|At|Then|And|But)$/.test(x)).pop() ?? null;
      const next = bare(t.slice(start + said.length).trim().split(/\s+/)[0]);
      out.push({
        start,
        end: start + said.length,
        head: raw,
        raw,
        det,
        owner,
        by: who,
        verb: name ? null : (words.find((x) => HOLD.has(x) || WEAR.has(x)) ?? null),
        name,
        // a name is a person's when the library knows it as one, or when it does something ("Mavo Quill performs")
        // but not a sound or a sign in capitals ("a LOUD POP", "LOUD MUSIC", "HELP WANTED")
        // nor a country, a city or an event ("Lisbon", "LISBON GYM", "... Rowing Championships")
        person: name && !within && !SOUND.has(raw) && !terms.some((x) => (has(x, 'Adjective') && !(misread && x === end)) || has(x, 'Gerund') || has(x, 'Verb') || has(x, 'Place') || nounType(bare(x.text)) === 'location') && !ABSTRACT.has(nounType(raw) ?? '') && (terms.some((x) => has(x, 'Person')) || (on(sw, 'name-acts') && verbLike(next))),
        // "a 60 kg FRENCH FENCER" is one person
        // and "another half-dozen fencers" are several
        several: terms.some((x) => SEVERAL.has(bare(x.text).toLowerCase())) || (!terms.some((x) => /^(a|an|another|one)$/i.test(bare(x.text))) && terms.some((x) => has(x, 'Value') && !has(x, 'Ordinal'))),
        compound: terms.slice(0, -1).some((x) => has(x, 'Noun') && !has(x, 'Adjective') && !has(x, 'Value') && !possessive(x) && !nameWord(x)),
      });
    }
  }
  return out;
}

/** The names of places inside a longer heading: a part set off by a dash, a comma or a slash whose words are no ordinary
 *  words (MARLOW), or that the dictionary has as a part of the world (LISBON). */
export function townsIn(place: string): string[] {
  const parts = place.split(/\s+[-\u2013\u2014]+\s+|,\s*|\s*\/\s*/).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return [];
  return parts.filter((x) => {
    const w = x.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    return w.length > 0 && w.length < 4 && !/['\u2019]s\b/i.test(x) && !/\d/.test(x) && (nlp(recase(x)).has('#Place') || w.every((y) => y.length > 3 && !inDictionary(y) && !verbLike(y))) && !w.some((y) => PLACE_WORD.has(y) || SETTING.has(y));
  });
}

/** Every name on the pages. `read` is the issuer's own reading of the pages, when the caller has it already. */
export function count(blocks: readonly ScriptBlock[], read: PagesRead = readPages(blocks), sw?: Switches): Mention[] {
  const out: Mention[] = [];
  const add = (m: Omit<Mention, 'id'>): void => void out.push({ id: `m${out.length + 1}`, ...m });
  const cueName = new Map(cueOccurrences(blocks).map((c) => [c.anchor, c.name] as const));
  blocks.forEach((b, i) => {
    const k = read.sceneOfBlock[i];
    if (k < 0 || !b.text.trim()) return;
    const scene = k + 1;
    if (b.kind === 'scene') {
      if (read.starts[k] !== i || b.omitted) return;
      // the place exactly as the issuer reads it, so it lines up with the issuer's heading handles (h1, h2...)
      const place = read.headings[k].place.trim();
      if (place) add({ scene, para: i, src: 'heading', text: place, head: plural(place.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean).pop() ?? ''), kind: 'place', det: null, verb: null, owner: null, by: null, cap: true, name: true, compound: false, abstract: false, span: [0, b.text.length] });
      if (on(sw, 'heading-place')) for (const t of townsIn(place)) {
        const at = b.text.indexOf(t);
        if (at >= 0) add({ scene, para: i, src: 'phrase', text: t, head: plural(t.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean).pop() ?? ''), kind: null, det: null, verb: null, owner: null, by: null, cap: true, name: true, compound: false, abstract: false, span: [at, at + t.length], within: true });
      }
    } else if (b.kind === 'character') {
      const name = cueName.get(i);
      if (name) add({ scene, para: i, src: 'cue', text: name, head: name.toLowerCase(), kind: 'person', det: null, verb: null, owner: null, by: null, cap: true, name: true, compound: false, abstract: false, span: [0, b.text.length] });
    } else if (b.kind === 'action') {
      for (const p of phrases(b.text, sw)) {
        const head = plural(p.head);
        // opening or closing a door is not holding it
        if ((SETTING.has(head) || SETTING.has(p.head)) && !(p.verb && !OPEN.has(p.verb) && (HOLD.has(p.verb) || WEAR.has(p.verb)))) continue;
        // takes a bow, gives a nod; and a match or a stand nobody holds
        const abs = on(sw, 'abstract');
        const done = abs && !p.person && ((ACT.has(head) && (!p.verb || LIGHT.has(p.verb) || !HELD_ONLY.has(head))) || SOUND.has(p.raw) || (p.verb !== null && LIGHT.has(p.verb) && ABSTRACT.has(nounType(p.raw) ?? '')) || (HELD_ONLY.has(head) && !(p.verb && p.det)));
        // and opening a garage is not holding it
        const verb = done || (p.verb && OPEN.has(p.verb) && PLACE_WORD.has(head)) ? null : p.verb;
        const listed = kindOf(head, p.raw, verb, p.person, p.several, on(sw, 'plural-people-group'));
        const kind = done && listed !== 'person' && listed !== 'group' && !WORN_TOO.has(head) ? null : listed;
        add({
          scene,
          para: i,
          src: 'phrase',
          text: b.text.slice(p.start, p.end),
          head,
          kind,
          det: p.det,
          verb: p.verb,
          owner: p.owner,
          by: p.by,
          cap: /\b[A-Z]{2,}\b/.test(b.text.slice(p.start, p.end)),
          name: p.name,
          compound: p.compound,
          abstract: kind !== 'person' && kind !== 'group' && (done || (!p.name && !p.compound && (abstractWord(p.head) || abstractWord(head)))),
          span: [p.start, p.end],
        });
      }
    }
  });
  return out;
}
