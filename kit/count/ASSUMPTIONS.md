# Typical assumptions, list 4

What the count and the rules assume about a story when the pages do not say. Each one holds for most scripts. A story can have its own that overrides one.

An Atlas made by the rules records this list's number and only the names switched away from their default: `{ "list": 4, "off": [], "on": [] }`. A list never changes once it has a number. A changed list is a new list with a new number.

| Name | Subtype | What it assumes | Default |
|---|---|---|---|
| `speaker-name` | identity | A name in the action that is a speaker’s name is that speaker. | on |
| `short-name` | identity | A short name that only one speaker has (or only one speaking in that scene) is that speaker. | on |
| `same-words-person` | identity | A person named again with the same words, and not with a or an, is the same person. | on |
| `same-head-thing` | identity | A thing named again with the same last word and agreeing describing words, with the, his or no article, is the same thing. | on |
| `a-is-new` | identity | A thing named with a or an in a later scene is a new thing (asked as a pair). | on |
| `a-one-match` | identity | A thing named with a or an in a later scene is the earlier one when only one earlier thing could be meant: the same last word, one and not several, nobody’s in particular, and no other describing words. | on |
| `owners-differ` | identity | Things with two different owners are two different things. | on |
| `another-is-new` | identity | “Another” always starts a new thing. | on |
| `clash` | identity | Two different colors or sizes are two different things. | on |
| `voice-cue` | identity | A person’s voice is that person. | on |
| `title-name` | identity | A name, and the same name with a title or an age before it, are one person when only one other person has that name. | on |
| `spelling-asked` | identity | Two names one letter apart may be one person (asked as a pair). | on |
| `heading-variants` | identity | A place at a later time, or spelled another way, is the same place. | on |
| `short-heading` | identity | A heading of two words or more (HOTEL LOBBY) is the place with the longer name that ends in them (HARBOR HOTEL LOBBY), when only one does; one word alone is asked as a pair. | on |
| `place-named` | identity | A place the action names by its last word (the porch) is the one place with that name. | on |
| `place-first` | identity | People, animals, vehicles and clothes named by a place (the street kids) are not that place. | on |
| `heading-place` | identity | A place with a name of its own inside a longer heading (MARLOW, in FERRY OFFICE - MARLOW) is a place too. | on |
| `described-asked` | identity | A person the action only describes (the old man) may be the one speaker who fits the scenes (asked as a pair). | off |
| `group-words` | identity | A grouping word alone (team, crew) never makes two groups one. | on |
| `split-names` | identity | “X and Y”, “X & Y”, list numbering and a verb after a name are not part of the name. | on |
| `held-worn` | relevance | What a person holds or wears is listed. | on |
| `recurs` | relevance | A thing that comes back in another scene is listed. | on |
| `capitals` | relevance | A thing the pages set in capitals is listed. | on |
| `abstract` | relevance | An act, a feeling, a quantity, a sound or an event is not a thing. | on |
| `vehicle-once` | relevance | A vehicle named once is listed. | on |
| `container-once` | relevance | Something that holds other things (a crate, a jar) is listed when named once. | on |
| `furniture-once` | relevance | A piece of furniture is listed when named once. | on |
| `clothing-once` | relevance | A piece of clothing is listed when named once. | on |
| `document-once` | relevance | A document, a book or a picture is listed when named once. | on |
| `money-once` | relevance | Money is listed when named once. | on |
| `instrument-once` | relevance | A musical instrument is listed when named once. | on |
| `weapon-once` | relevance | A weapon is listed when named once. | on |
| `cloth-once` | relevance | Cloth or bedding (a rag, a blanket) is listed when named once. | on |
| `building-once` | relevance | A part of a building (a railing, a fireplace) is listed when named once. | on |
| `plant-once` | relevance | A plant is listed when named once. | on |
| `named-once` | relevance | A thing named once, that nobody holds or wears, is listed too. | off |
| `people-kept` | relevance | Every person and group of people the action names is in the world. | on |
| `name-acts` | kind | A name that does something (“Mavo Quill performs”) is a person. | on |
| `unknown-unsorted` | kind | A thing of no known kind is left unsorted, never given a kind. | on |
| `place-words` | kind | A room, a building or a stretch of ground is a place, not a thing. | on |
| `plural-people-group` | kind | Several of a sort of person (the kids, three thugs) are a group of people. | on |
| `role-per-scene` | pattern | A sort of person named without a name (MAN, GUARD) is usually a different person in each scene. | off |
| `groups-alike` | pattern | Three or more groups of people that share a word for who they are (sailors, rowers) may be one group (asked as one question). | off |
| `essential-speaks` | essential | A person with eight speeches or more is offered as essential. | on |
| `essential-returns` | essential | A place, a group, or a person who never speaks, in three scenes or more, is offered as essential. | on |
| `essential-marked` | essential | A thing, a piece of clothing or a vehicle in three scenes or more is offered as essential when a speaker holds it, wears it or owns it, or the pages set it in capitals. | on |
| `happening-asked` | essential | An action or a sound is listed only when a person says it is essential. | on |

The subtypes: **relevance** (is it in the world, as a thing apart), **identity** (are two names one thing), **pattern** (what a sort of name usually means), **kind** (what sort of thing it is) and **essential** (does it turn the story, define a character, or define the world).

## What the rules can and cannot say about `essential`

An element is essential when it turns or affects a storyline of a lead or supporting character, defines such a character or how they are portrayed, or materially defines the world they are in, such as its time and place. That is a judgment about the story, and no rule here makes it.

The four `essential` rows are **signs of the test, not the test**: many speeches, coming back in later scenes, being held, worn or owned by somebody who speaks, being set in capitals. A flyer that decides the ending can be named once, and a chair can stand in every scene. So a tag the rules give is recorded as given by the rules (`essential_by: rules`), and a person can take it off or add one.

## What changed

**List 4**

- The rows say "is listed" and no longer speak of scenery. Whether something is an element is settled by section 5.1 of the specification: everything the pages make part of the story's world is one, whether or not it matters. These rows only say what the rules can find by themselves with few mistakes.
- Four more sorts of thing are listed when they are named once: `weapon-once`, `cloth-once`, `building-once` and `plant-once`. Counted by that rule, each brought at least three right entries for every wrong one. Food, drink, tools and machines did not. `named-once`, which lists every sort, stays off: it brings about two right entries for every wrong one.

**List 3**

- Six sorts of thing are listed when they are named once: `container-once`, `furniture-once`, `clothing-once`, `document-once`, `money-once` and `instrument-once`. Each brought at least three right entries for every wrong one.
- `heading-place` is new, and on: a town in a heading for a building is a place of its own.
- `place-first` is new, and on: the street kids are not the street.
- `described-asked` is new, and off. The answer was no far more often than yes.

**List 2**

- Four rows of the new subtype `essential`.
- `vehicle-once` is new, and on.
- `named-once` is new, and off.
- `groups-alike` is new, and off. Version 1 asked this question by default. On scripts kept apart for testing, it was wrong more often than right.
- `unknown-unsorted` says "never given a kind", in the words of the 0.2.0 draft.

**List 1** went with version 1 of the rules.
