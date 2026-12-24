// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE ASSUMPTIONS THE COUNT AND THE RULES MAKE, named, so each can be switched off, measured on its own, and recorded
// in an Atlas as applied. Each is typical: it holds for most scripts. A story can have its own that overrides one ("in
// this story MAN is one man"); the owner declares those, a pattern the pages signal comes next, and the default last.
// Subtypes: relevance (is it in the world, as a thing apart), identity (are two names one thing), membership (is it part
// of something), pattern (what a kind of name usually means), kind (what sort of thing it is), and essential (does it
// turn the story, define a character, or define the world).

export type Subtype = 'relevance' | 'identity' | 'membership' | 'pattern' | 'kind' | 'essential';
export interface Assumption {
  name: string;
  subtype: Subtype;
  /** in world terms */
  statement: string;
  /** on unless switched off */
  on: boolean;
}

export const TYPICAL: readonly Assumption[] = [
  { name: 'speaker-name', subtype: 'identity', statement: 'A name in the action that is a speaker’s name is that speaker.', on: true },
  { name: 'short-name', subtype: 'identity', statement: 'A short name that only one speaker has (or only one speaking in that scene) is that speaker.', on: true },
  { name: 'same-words-person', subtype: 'identity', statement: 'A person named again with the same words, and not with a or an, is the same person.', on: true },
  { name: 'same-head-thing', subtype: 'identity', statement: 'A thing named again with the same last word and agreeing describing words, with the, his or no article, is the same thing.', on: true },
  { name: 'a-is-new', subtype: 'identity', statement: 'A thing named with a or an in a later scene is a new thing (asked as a pair).', on: true },
  { name: 'a-one-match', subtype: 'identity', statement: 'A thing named with a or an in a later scene is the earlier one when only one earlier thing could be meant: the same last word, one and not several, nobody’s in particular, and no other describing words.', on: true },
  { name: 'owners-differ', subtype: 'identity', statement: 'Things with two different owners are two different things.', on: true },
  { name: 'another-is-new', subtype: 'identity', statement: '“Another” always starts a new thing.', on: true },
  { name: 'clash', subtype: 'identity', statement: 'Two different colors or sizes are two different things.', on: true },
  { name: 'voice-cue', subtype: 'identity', statement: 'A person’s voice is that person.', on: true },
  { name: 'title-name', subtype: 'identity', statement: 'A name, and the same name with a title or an age before it, are one person when only one other person has that name.', on: true },
  { name: 'spelling-asked', subtype: 'identity', statement: 'Two names one letter apart may be one person (asked as a pair).', on: true },
  { name: 'heading-variants', subtype: 'identity', statement: 'A place at a later time, or spelled another way, is the same place.', on: true },
  { name: 'short-heading', subtype: 'identity', statement: 'A heading of two words or more (HOTEL LOBBY) is the place with the longer name that ends in them (HARBOR HOTEL LOBBY), when only one does; one word alone is asked as a pair.', on: true },
  { name: 'place-named', subtype: 'identity', statement: 'A place the action names by its last word (the porch) is the one place with that name.', on: true },
  { name: 'place-first', subtype: 'identity', statement: 'People, animals, vehicles and clothes named by a place (the street kids) are not that place.', on: true },
  { name: 'heading-place', subtype: 'identity', statement: 'A place with a name of its own inside a longer heading (MARLOW, in FERRY OFFICE - MARLOW) is a place too.', on: true },
  { name: 'described-asked', subtype: 'identity', statement: 'A person the action only describes (the old man) may be the one speaker who fits the scenes (asked as a pair).', on: false },
  { name: 'group-words', subtype: 'identity', statement: 'A grouping word alone (team, crew) never makes two groups one.', on: true },
  { name: 'split-names', subtype: 'identity', statement: '“X and Y”, “X & Y”, list numbering and a verb after a name are not part of the name.', on: true },
  { name: 'held-worn', subtype: 'relevance', statement: 'What a person holds or wears is listed.', on: true },
  { name: 'recurs', subtype: 'relevance', statement: 'A thing that comes back in another scene is listed.', on: true },
  { name: 'capitals', subtype: 'relevance', statement: 'A thing the pages set in capitals is listed.', on: true },
  { name: 'abstract', subtype: 'relevance', statement: 'An act, a feeling, a quantity, a sound or an event is not a thing.', on: true },
  { name: 'vehicle-once', subtype: 'relevance', statement: 'A vehicle named once is listed.', on: true },
  { name: 'container-once', subtype: 'relevance', statement: 'Something that holds other things (a crate, a jar) is listed when named once.', on: true },
  { name: 'furniture-once', subtype: 'relevance', statement: 'A piece of furniture is listed when named once.', on: true },
  { name: 'clothing-once', subtype: 'relevance', statement: 'A piece of clothing is listed when named once.', on: true },
  { name: 'document-once', subtype: 'relevance', statement: 'A document, a book or a picture is listed when named once.', on: true },
  { name: 'money-once', subtype: 'relevance', statement: 'Money is listed when named once.', on: true },
  { name: 'instrument-once', subtype: 'relevance', statement: 'A musical instrument is listed when named once.', on: true },
  { name: 'weapon-once', subtype: 'relevance', statement: 'A weapon is listed when named once.', on: true },
  { name: 'cloth-once', subtype: 'relevance', statement: 'Cloth or bedding (a rag, a blanket) is listed when named once.', on: true },
  { name: 'building-once', subtype: 'relevance', statement: 'A part of a building (a railing, a fireplace) is listed when named once.', on: true },
  { name: 'plant-once', subtype: 'relevance', statement: 'A plant is listed when named once.', on: true },
  { name: 'named-once', subtype: 'relevance', statement: 'A thing named once, that nobody holds or wears, is listed too.', on: false },
  { name: 'people-kept', subtype: 'relevance', statement: 'Every person and group of people the action names is in the world.', on: true },
  { name: 'name-acts', subtype: 'kind', statement: 'A name that does something (“Mavo Quill performs”) is a person.', on: true },
  { name: 'unknown-unsorted', subtype: 'kind', statement: 'A thing of no known kind is left unsorted, never given a kind.', on: true },
  { name: 'place-words', subtype: 'kind', statement: 'A room, a building or a stretch of ground is a place, not a thing.', on: true },
  { name: 'plural-people-group', subtype: 'kind', statement: 'Several of a sort of person (the kids, three thugs) are a group of people.', on: true },
  { name: 'role-per-scene', subtype: 'pattern', statement: 'A sort of person named without a name (MAN, GUARD) is usually a different person in each scene.', on: false },
  { name: 'groups-alike', subtype: 'pattern', statement: 'Three or more groups of people that share a word for who they are (sailors, rowers) may be one group (asked as one question).', on: false },
  { name: 'essential-speaks', subtype: 'essential', statement: 'A person with eight speeches or more is offered as essential.', on: true },
  { name: 'essential-returns', subtype: 'essential', statement: 'A place, a group, or a person who never speaks, in three scenes or more, is offered as essential.', on: true },
  { name: 'essential-marked', subtype: 'essential', statement: 'A thing, a piece of clothing or a vehicle in three scenes or more is offered as essential when a speaker holds it, wears it or owns it, or the pages set it in capitals.', on: true },
  { name: 'happening-asked', subtype: 'essential', statement: 'An action or a sound is listed only when a person says it is essential.', on: true },
];

/** THE VERSION OF THE RULES. Any change to what the count or the rules do gives it a new number, and new scores. */
export const RULES = 4;
/** the number of the list above, published in ../ASSUMPTIONS.md. A changed list is a new list with a new number. */
export const LIST = 4;

export type Switches = Partial<Record<string, boolean>>;
/** is the assumption on, with these switches over the typical defaults */
export const on = (sw: Switches | undefined, name: string): boolean => sw?.[name] ?? TYPICAL.find((a) => a.name === name)?.on ?? true;
/** what an Atlas records: the rules' version, the list's number, and only the names switched away from their default */
export const applied = (sw?: Switches): { rules: number; assumptions: { list: number; off: string[]; on: string[] } } => ({
  rules: RULES,
  assumptions: {
    list: LIST,
    off: TYPICAL.filter((a) => a.on && sw?.[a.name] === false).map((a) => a.name),
    on: TYPICAL.filter((a) => !a.on && sw?.[a.name] === true).map((a) => a.name),
  },
});
