// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// What code reads off the pages before the reading (scenes, speakers, heading places), the reading's prompt, and
// the reading form its answer takes.

import { cueOccurrences } from './cues.ts';
import type { ScriptBlock } from './blocks.ts';
export const ATLAS_ATTRIBUTES_VERSION = '0.4';
export const DESCRIPTION_ATTRIBUTES = ['age', 'appearance', 'mark', 'occupation', 'relation'] as const;
export const WORLD_ATTRIBUTES = ['period', 'country'] as const;
/** What a reading writes on a person who is in new clothes: every piece worn before is off. No attribute of an Atlas. */
export const OUTFIT = 'outfit';
export const USE_ATTRIBUTES = ['worn_by', 'held_by', 'location'] as const;
export const ELEMENT_ATTRIBUTES = [...DESCRIPTION_ATTRIBUTES, ...USE_ATTRIBUTES, 'condition'] as const;
export const CONDITIONS = [
    'dirty',
    'wet',
    'bloodied',
    'bloodstained',
    'torn',
    'broken',
    'burned',
    'destroyed',
    'empty',
    'repaired',
    'injured',
    'ill',
    'unwell',
    'intoxicated',
    'unconscious',
    'comatose',
    'dead',
] as const;
export type Condition = (typeof CONDITIONS)[number];
export const PASSING_CONDITIONS: readonly Condition[] = ['wet', 'bloodied', 'unwell', 'intoxicated', 'unconscious'];
export const PERSON_CONDITIONS: readonly Condition[] = ['bloodied', 'injured', 'ill', 'unwell', 'intoxicated', 'unconscious', 'comatose', 'dead'];
// Blood on a person is `bloodied`, and passes; blood on a thing is `bloodstained`, and lasts. A reading
// that writes either word on the wrong kind of element is read as the other.
export const BLOOD_ON = { person: 'bloodied', thing: 'bloodstained' } as const;
export const REPLACES: Partial<Record<Condition, readonly Condition[]>> = { repaired: ['torn', 'broken'] };
export const PRESENCE = ['heard', 'pictured'] as const;
const offScreen = (extension: string): boolean => /(^| )(VO|OS|OC|VOICE OVER|OFF SCREEN|OFF CAMERA|ON PHONE|ON THE PHONE|PHONE|ON RADIO|RADIO|ON SPEAKER|SPEAKER|INTERCOM)( |$)/.test(extension.toUpperCase().replace(/[^A-Z ]+/g, '').replace(/\s+/g, ' ').trim());
/** THE KINDS, in the story's own words. A reading by a model is asked for the first eight; an action, a sound and an
 *  event are listed when they are essential, by a person or by an issuer that looks for them. A vehicle, a furnishing and
 *  greenery are each a `thing` with that word as its `subtype`. */
export const PASS_KINDS = ['character', 'place', 'thing', 'clothing', 'vehicle', 'furnishing', 'greenery', 'group', 'action', 'sound', 'event'] as const;
export type PassKind = (typeof PASS_KINDS)[number];
export const THING_SUBTYPES = ['vehicle', 'furnishing', 'greenery'] as const;
export type ThingSubtype = (typeof THING_SUBTYPES)[number];
export const subtypeOf = (word: string | undefined): ThingSubtype | undefined => THING_SUBTYPES.find((s) => s === word);
/** a kind as this draft names it: an Atlas or a reading from before the names changed says prop and wardrobe */
export const kindNow = (kind: string): string => (kind === 'prop' ? 'thing' : kind === 'wardrobe' ? 'clothing' : kind);
export const WORLD_NAME = 'WORLD';
export const NONE = 'none';
export const UNSTATED = 'unstated';
const SORT_OF_PERSON = new Set(('man woman boy girl kid child baby teen teenager guy lady gentleman person figure stranger someone somebody male female voice ' +
    'young younger old older elderly little middle aged tall short other another first second third fourth one two three four a an the s').split(' '));
export const namesNobody = (name: string): boolean => words(name).split(' ').every((w) => SORT_OF_PERSON.has(w) || /^\d+$/.test(w));
export const SPOKEN_TOGETHER = new Set(['both', 'all', 'everyone', 'together', 'all three']);
const words = (text: string): string => text.normalize('NFKC').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const SETTING = /^\s*(INT\.?\s*\/\s*EXT\.?|EXT\.?\s*\/\s*INT\.?|I\s*\/\s*E\.?|E\s*\/\s*I\.?|INT\.?\s*-\s*EXT\.?|EXT\.?\s*-\s*INT\.?|INT\b\.?|EXT\b\.?)[\s.:-]*/i;
const TIME = /^(?:(?:THE\s+)?(?:NEXT|SAME|FOLLOWING|THAT)\s+)?(?:EARLY\s+|LATE\s+|LATER\s+THAT\s+)?(?:DAY|NIGHT|MORNING|EVENING|AFTERNOON|DAWN|DUSK|SUNSET|SUNRISE|NOON|MIDNIGHT|TWILIGHT|MAGIC HOUR|LATER|CONTINUOUS|SAME|SAME TIME|MOMENTS LATER|SECONDS LATER|MINUTES LATER|HOURS LATER)\b.*$/i;
export interface HeadingParts {
    setting?: 'INT' | 'EXT' | 'INT/EXT';
    place: string;
    time?: string;
}
export function readHeading(text: string): HeadingParts {
    const whole = text.trim();
    const m = whole.match(SETTING);
    let rest = whole;
    let setting: HeadingParts['setting'];
    if (m) {
        const s = m[1].toUpperCase().replace(/[^A-Z]/g, '');
        setting = s === 'INT' ? 'INT' : s === 'EXT' ? 'EXT' : 'INT/EXT';
        rest = whole.slice(m[0].length);
    }
    const parts = rest.split(/\s+[-–—\u201A]+\s*|\s*[–—\u201A]+\s+/).map((p) => p.trim()).filter(Boolean);
    const bare = (part: string): string => part.replace(/^[([]\s*|\s*[)\]]$/g, '');
    const times: string[] = [];
    while (parts.length > 1 && TIME.test(bare(parts[parts.length - 1])))
        times.unshift(bare(parts.pop() as string));
    const time = times.length ? times.join(' - ') : undefined;
    const place = parts.join(' - ').trim();
    return { ...(setting ? { setting } : {}), place: place || rest.trim(), ...(time ? { time } : {}) };
}
const PRINT = /\b(posters?|billboards?|playbills?|handbills?|marquees?|banners?|placards?|headlines?|signs?|signboards?|notices?|plaques?|title cards?|tombstones?|gravestones?)\b/i;
const ENDS = /[.!?…:;,\-–—]["'”’)\]]*\s*$/;
function printedCues(blocks: readonly ScriptBlock[]): Set<number> {
    const out = new Set<number>();
    const says = (i: number): boolean => blocks[i]?.kind === 'dialogue';
    blocks.forEach((b, i) => {
        if (b.kind !== 'character' || out.has(i) || !says(i + 1))
            return;
        const [above, before] = [blocks[i - 1], blocks[i - 2]];
        if (above?.kind !== 'action' || (ENDS.test(above.text) && !/:\s*$/.test(above.text)) || ENDS.test(blocks[i + 1].text))
            return;
        if (!PRINT.test(above.text) && !(before?.kind === 'action' && PRINT.test(before.text)))
            return;
        for (let j = i; j < blocks.length; j++) {
            const x = blocks[j];
            if (x.kind === 'scene' || x.kind === 'transition' || (x.kind === 'action' && ENDS.test(x.text) && /\p{Ll}/u.test(x.text)))
                break;
            if (x.kind === 'character')
                out.add(j);
        }
    });
    return out;
}
export interface PagesRead {
    starts: number[];
    sceneOfBlock: number[];
    headings: HeadingParts[];
    speakers: Array<{
        handle: string;
        name: string;
        scenes: number[];
        firstCue: number[];
        heardOnly: boolean[];
        printed?: true;
    }>;
    headingPlaces: Array<{
        handle: string;
        text: string;
        scenes: number[];
    }>;
    headOfScene: Array<string | null>;
}
export function readPages(blocks: readonly ScriptBlock[]): PagesRead {
    const isBlock = blocks.map((b) => words(b.text).length > 0);
    const starts: number[] = [];
    blocks.forEach((b, i) => {
        if (b.kind === 'scene' && isBlock[i])
            starts.push(i);
    });
    const sceneOfBlock = new Array<number>(blocks.length).fill(-1);
    starts.forEach((s, k) => {
        const end = k + 1 < starts.length ? starts[k + 1] : blocks.length;
        for (let i = s; i < end; i++)
            sceneOfBlock[i] = k;
    });
    const headings = starts.map((s) => readHeading(blocks[s].text));
    const headingPlaces: PagesRead['headingPlaces'] = [];
    const headOfScene = headings.map((h, k) => {
        const key = words(h.place);
        if (!key || blocks[starts[k]].omitted)
            return null;
        let found = headingPlaces.find((p) => words(p.text) === key);
        if (!found)
            headingPlaces.push((found = { handle: `h${headingPlaces.length + 1}`, text: h.place, scenes: [] }));
        found.scenes.push(k);
        return found.handle;
    });
    const speakers: PagesRead['speakers'] = [];
    const printed = printedCues(blocks);
    for (const cue of cueOccurrences(blocks)) {
        const key = words(cue.name);
        if (!cue.speaks || !key || SPOKEN_TOGETHER.has(key))
            continue;
        const scene = sceneOfBlock[cue.anchor];
        if (scene < 0)
            continue;
        let found = speakers.find((p) => words(p.name) === key);
        if (!found)
            speakers.push((found = { handle: `c${speakers.length + 1}`, name: cue.name, scenes: [], firstCue: [], heardOnly: [], printed: true }));
        if (printed.has(cue.anchor))
            continue;
        delete found.printed;
        const off = offScreen(cue.extension ?? '');
        const at = found.scenes.indexOf(scene);
        if (at < 0) {
            found.scenes.push(scene);
            found.firstCue.push(cue.anchor);
            found.heardOnly.push(off);
        }
        else if (!off)
            found.heardOnly[at] = false;
    }
    return { starts, sceneOfBlock, headings, speakers, headingPlaces, headOfScene };
}
const LABEL: Record<string, string> = { scene: 'HEADING', action: 'ACTION', character: 'CUE', parenthetical: 'DIRECTION', dialogue: 'SPEECH', transition: 'TRANSITION' };
export function numberedPages(blocks: readonly ScriptBlock[], read: PagesRead = readPages(blocks), only: ReadonlySet<number> | null = null): string {
    const out: string[] = [];
    let scene = -2;
    blocks.forEach((b, i) => {
        if (!words(b.text))
            return;
        if (only && !only.has(read.sceneOfBlock[i]))
            return;
        if (read.sceneOfBlock[i] !== scene) {
            scene = read.sceneOfBlock[i];
            out.push('', scene < 0 ? '=== BEFORE THE FIRST SCENE ===' : `=== SCENE ${scene + 1} ===`);
        }
        out.push(`[${i + 1}] ${(LABEL[b.kind] ?? 'OTHER').padEnd(10)} ${b.text.replace(/\s*\n\s*/g, ' ').trim()}`);
    });
    return out.join('\n').trim();
}
export interface KnownElement {
    handle: string;
    id: string;
    kind: string;
    subtype?: string;
    names: string[];
}
export interface PriorWorld {
    world: {
        elements: ReadonlyArray<{
            id: string;
            kind: string;
            subtype?: string;
            names: readonly string[];
            status?: string;
        }>;
    };
}
export function knownElements(prior: PriorWorld | null | undefined): KnownElement[] {
    return (prior?.world.elements ?? [])
        .filter((e) => e.kind !== 'world-rule' && e.status !== 'retired')
        .map((e, i) => ({ handle: `k${i + 1}`, id: e.id, kind: subtypeOf(e.subtype) ?? kindNow(e.kind), ...(e.subtype ? { subtype: e.subtype } : {}), names: [...e.names] }));
}
const sceneList = (scenes: readonly number[]): string => scenes.map((s) => s + 1).join(', ');
export const ATLAS_PASS_INSTRUCTIONS = `YOU ARE LISTING WHAT IS IN A SCREENPLAY'S WORLD, so that the world stays consistent from
scene to scene: who is who, which places there are, what people wear and carry, what state
people and things are in, and where that changes.

This is not story analysis. Do not judge the story, its structure or its meaning, and do
not decide why a detail matters. Record what the pages describe.

A PROGRAM READS YOUR ANSWER, NOT A PERSON. It checks every quoted string against the pages
word for word and throws a line away when a string is not there. So COPY. Never summarize,
explain, translate or describe. No line holds a word of your own.

THE PAGES are below, every paragraph with its number in square brackets, under its scene.

WHAT THE PROGRAM HAS ALREADY READ, each with a HANDLE you use to refer to it:
  - every person who speaks, from the cues (handles c1, c2, ...);
  - the place text of every scene heading (handles h1, h2, ...), with the scenes it heads;
  - when there was an earlier version of this script, the elements already on record from
    it (handles k1, k2, ...).

WHAT THE PROGRAM DOES AFTER YOU: it finds the scenes each element is in by looking for the
element's names in the ACTION paragraphs. So the names you give an element decide where it
is found. You do not list where things are, except to correct that search (P and X lines).

ONE RECORD PER LINE, never wrapped. Strings are in double quotes; straighten curly quotes
and apostrophes as you copy, and write a double quote inside a string as \\".

-----------------------------------------------------------------------------------------
E LINES: THE ELEMENTS. Write these first.

E <kind> <handle> "<name>" also="<another name>" heads=<h,h> same=<c,c> in=<handle> was=<k> count=<n>

<kind> is one of: character | group | place | thing | furnishing | greenery | clothing | vehicle
<handle> is a short label you choose (letters and digits, no spaces), unique in your answer.
Do not start a handle of your own with c, h or k followed by a digit.
"<name>" is what the pages call it, copied from the pages: the shortest name the pages use
that still tells it from everything else.
also= is every other name the ACTION paragraphs use for the same thing. Repeat also= for each.
Give only names that mean this one thing wherever they stand in the script. Never a pronoun.

ELEMENTS ALREADY ON RECORD (k handles). When a person, place or thing on these pages is one
of them, it keeps its record: write its E line with the k handle as the handle, and use
that k handle everywhere else. Give it the name these pages use now, even when the name
has changed. A person who speaks has a c handle already: tie the two with was= on the c
line (E character c4 was=k7), and only when the cue's name is not one of the names on
record. An element on record that is no longer on these pages gets no line.

PLACES. One E line for each real place in the story, however many headings name it. A
kitchen is one place whether the heading says "KITCHEN", "MARA'S KITCHEN" or "MARA'S HOUSE -
KITCHEN". heads= lists every heading place (h handles, comma separated) that names THIS
place. Every h handle goes on exactly one place line. The name is words from a heading.
in= is for a room or part inside a bigger place that you also list, or the inside of a
vehicle you also list (the back of an ambulance): that place's or vehicle's handle. A place the pages name that no heading names (a town someone has gone to) is a
place line with no heads=.

CHARACTERS. The people who speak are listed for you; do not list them again. Write a
character line for a c handle only to add something: also= for another name the action
lines use for that person, same= when two cues are one person (same=c9), or was=. In that
case use the c handle and leave out the name:  E character c4 also="Henderson" same=c9
Write a full line, with a handle of your own, for a person who is on the pages and never
speaks. An animal, or any other being, that the story treats as somebody is a character
too: it has a name, or it acts and is answered like a person. Any other animal is a thing.

WHAT IS LISTED. If the pages make it part of the story's world, it is an element and gets an
E line, whether or not anybody touches it and whether or not it matters: the people who walk
past, a lamp in the corner, a row of trees. Leave out only a turn of phrase, a feeling, a
camera direction, and a part of a body that is still on the body. Somebody or something
seen only in a photograph, a painting or on a screen is listed too, and gets a P line with
how=pictured. An action, a sound or
something that happens gets no E line.

THINGS, CLOTHING, VEHICLES, GROUPS. A thing is anything a person can hold, use or run into.
Write furnishing for a thing that furnishes a place (a mantle, a bench, a curtain), and
greenery for plants and ground (a hedge, a heap of rocks). Clothing is clothes and
accessories made to be worn. A piece of clothing the pages put on a person is a
clothing element of its own. List only clothing the pages name: never fill in the rest of
an outfit. A part of a body that has been taken from the body is a thing, even when someone
wears it. One thing is one element for the whole script, whatever happens to it and whoever
has it: a dress that gets torn and is then worn by someone else is ONE clothing element.
A group is several people together. When the pages give its number, write it as count=, in
digits (six deckhands: count=6). When they do not, leave count= out.

-----------------------------------------------------------------------------------------
WHAT YOU RECORD ABOUT AN ELEMENT IS ONE OF THREE KINDS.
  A DESCRIPTION  the script's own words for it (age, appearance, mark, occupation,
                 relation).
  A CONDITION    the state of the thing itself, from a fixed list (torn, wet, dead).
  A USE          its relation to another element, as that element's handle: who wears it,
                 who holds it, where it is.
A change of who wears or holds a thing is a change of USE. The thing itself is the same.

Every F, C, I, U and T line ends with a citation:  at=<paragraph number> q="<quote>"
q= is four to twenty words copied VERBATIM from that ONE paragraph: the words that show
it. When the paragraph is shorter than four words, copy all of it.
Write these lines in the order their paragraphs stand on the pages.

F = it IS so when the pages first show or state it. C = at this paragraph it BECOMES
different. Only what the pages say: if they do not say it, no line.
When the paragraph shows it happening, write C, even when this is the first line that names
the thing: "Ines cuts the mooring rope" is C <rope> condition to=torn. F is for what was
already so when the pages first show the thing: "a frayed, cut rope hangs from the pier".
Record a fact once, at the first paragraph that states it.

DESCRIPTIONS (F lines only):
F <handle> age val="<words>" at=<n> q="..."
F <handle> appearance val="<words>" at=<n> q="..."
F <handle> mark val="<words>" at=<n> q="..."          a scar, a tattoo or another lasting mark
                                                      on a person's body
F <handle> occupation val="<words>" at=<n> q="..."
F <handle> relation val="<words>" of=<handle> at=<n> q="..."
F ${WORLD_NAME} period val="<words>" at=<n> q="..."
F ${WORLD_NAME} country val="<words>" at=<n> q="..."
val= must stand inside q=, the words next to each other and in the same order.

USES (F lines use is=, C lines use to=). A use is written on the THING:
  worn_by   on clothing or another thing that is worn: the character who has it on.
  held_by   on a thing: the character who has it in hand or on them (a pocket, a bag).
  location  on anything: the place it is kept or has gone, or the element it is in or on
            (a drawer, a car). For a person: where they live or have gone, when the pages
            say so. Never the place a scene's own heading already gives.
F <handle> worn_by is=<character handle> at=<n> q="..."
C <handle> worn_by to=<character handle> at=<n> q="..."     to=${NONE} when it comes off
C <handle> held_by to=<character handle> at=<n> q="..."     to=${NONE} when it is put down
C <handle> location to=<handle> at=<n> q="..."
When a thing changes hands, that is one C line on the thing. When a person changes
clothes, that is a C line on each clothing element that goes on or comes off.
The program keeps clothing on a person from scene to scene until a line ends it. A coat put
on over a sweater ends nothing. When the pages show a person in different clothes, in place
of what they had on before ("now in a tuxedo", "changed into her uniform", a new outfit on
another day), write one line on the PERSON, and the program ends everything worn before:
C <character handle> outfit to=new at=<n> q="..."
Then write the new clothes as usual, with worn_by.

CONDITIONS. The choices, and nothing else:
  dirty         soiled, muddy, stained (not blood)
  wet           soaked, drenched                                   (passing)
  bloodied      a person with blood on them                        (passing)
  bloodstained  a thing or place with blood on it
  torn          ripped, cut, shredded
  broken        cracked, smashed, not working
  burned        scorched, charred
  destroyed     gone as a usable thing or place
  empty         nothing left in it: drained, emptied out, used up
  repaired      mended after damage
  injured       a person hurt: wounded, bruised, limping
  ill           a person with an illness the pages name or say goes on
  unwell        a person whose body acts up in the scene and nothing says it goes on:
                vomits once, a coughing fit, a nosebleed                      (passing)
  intoxicated   a person drunk or drugged                          (passing)
  unconscious   a person knocked out or passed out                 (passing)
  comatose      a person in a coma
  dead          a person or animal dead
F <handle> condition is=<choice> at=<n> q="..."
C <handle> condition to=<choice>+<choice> at=<n> q="..."
C <handle> condition off=<choice> at=<n> q="..."
A line gives what THAT paragraph states: to= is what the element becomes there (join two
with +), off= is a condition the pages say is over (washed clean, dried off, sober again,
awake). You do not repeat what already holds. A PASSING condition ends by itself when its
scene ends, unless the next heading says the action is CONTINUOUS. Write it again in a
later scene only when the pages show it again there. Do
not write a condition for something that is simply fine.

I LINES: A CONDITION THE PAGES CAUSE AND DO NOT STATE. Few of these, or none.
I <handle> condition is=<choice> at=<n> q="..."
The paragraph does not say this element's condition, and what it shows happening must
leave the element so: a man is stabbed in the chest (the shirt the pages put on him:
bloodstained, torn); a car is driven into a wall (the car: broken). The quote is the words
that show the cause. Only a condition from the list, only on an element you listed, only
when the cause stands in the cited paragraph. Never what probably happened between scenes.
The program keeps an I line as a reading for the writer to confirm.

U LINES: A CONDITION THE LIST HAS NO WORD FOR.
U <handle> at=<n> q="..."
The pages state that the thing itself is in a state none of the choices fits (a haircut,
a shave, repainted, frozen, half eaten). The quote is the words that say so. Write no
condition line for it.

-----------------------------------------------------------------------------------------
T LINES: STORY ORDER. Few of these, or none.

The scenes stand in the order they are told. Write a T line only for a scene whose events
do not happen where the scene stands in the telling: a flashback, a flash-forward, or a
scene that happens at the same time as another.
T <scene number> before=<scene number> at=<n> q="..."
T <scene number> after=<scene number> at=<n> q="..."
T <scene number> same=<scene number> at=<n> q="..."
before=7: this scene happens before scene 7. after=7: after scene 7. same=7: at the same
time as scene 7. Name the nearest scene you can. The quote is the words in the scene that
say so (FLASHBACK, THREE YEARS EARLIER, MEANWHILE, INTERCUT). When no words on the pages
say so and what the scene shows still makes it plain, add grade=implied after the scene
numbers: the program keeps that as a reading for the writer to confirm.

-----------------------------------------------------------------------------------------
P AND X LINES: CORRECTING WHERE THINGS ARE FOUND. Few of these, or none.

P <handle> at=<n>   the element is THERE in paragraph n's scene, seen in person, and none
                    of its names stands in an action paragraph of that scene (it is there
                    as "it", "them", or under a word that is not its name; or only a part
                    of the person is named: "Sam's thumb presses the button").
P <handle> at=<n> how=heard      a person is heard in that scene and not seen: a voice on
                    a phone, a radio or a speaker, or from another room.
P <handle> at=<n> how=pictured   a person or a thing is seen in that scene only in a picture or on a
                    screen: a photograph, a recording, a video call, a face in an app.
X <handle> at=<n>   a name of the element stands in action paragraph n and the element is
                    not seen or heard there at all: a memory, something only imagined or
                    talked about, a name written as text, or the words mean something else.
Someone who is heard or pictured is still in the scene: use P with how=, never X.
how= is about the WHOLE scene: write it only when the person is never there in person in
that scene. The program then takes that over the cues and the names, because a script
writes a telephone call with plain cues. Someone who is heard first and then walks in is
simply in the scene: no line.

-----------------------------------------------------------------------------------------
EXAMPLES OF FORM (invented; nothing here is from any screenplay):
E place p1 "KITCHEN" heads=h2,h5,h9 in=p2 also="the kitchen"
E place p2 "MARA'S HOUSE" heads=h1
E character c3 also="Dev" same=c8
E character x1 "THE NIGHT CLERK" also="the clerk"
E thing k4 "the brass key" also="the key"
E clothing w1 "gray parka" also="the parka"
F c1 age val="late thirties" at=14 q="MARA OKAFOR, late thirties, in a gray parka, waits at the counter."
F w1 worn_by is=c1 at=14 q="MARA OKAFOR, late thirties, in a gray parka, waits at the counter."
F c1 relation val="sister" of=c3 at=31 q="You are my sister, Mara, and I still would not lend you the car."
F ${WORLD_NAME} period val="1987" at=2 q="SUPER: DULUTH, MINNESOTA. WINTER, 1987."
C k4 held_by to=c3 at=58 q="The brass key slides into Dev's coat pocket."
P c3 at=66 how=heard
X c1 at=77
C w1 condition to=torn at=102 q="The sleeve of the parka catches on the wire and rips to the elbow."
I w1 condition is=wet at=118 q="Mara wades into the river up to her chest."
C w1 worn_by to=c3 at=140 q="Dev pulls on Mara's parka and steps out into the snow."
C c1 condition to=injured at=141 q="Mara limps to the window, one hand pressed to her ribs."
T 31 before=1 at=260 q="FLASHBACK: TEN YEARS EARLIER"
E character x2 "PEPPER" also="the terrier"
E group g1 "the deckhands" count=6
C r1 condition to=torn at=171 q="Ines cuts the mooring rope with one stroke."
C c3 outfit to=new at=180 q="Dev, now in a tuxedo, waits under the arch."
F w2 worn_by is=c3 at=180 q="Dev, now in a tuxedo, waits under the arch."
P x5 at=192 how=pictured

NO QUOTA. A script that states little gets few lines, and that is a finding. But do not
stop early: read every scene to the last one, and give the last third of the script the
same care as the first.`;
export interface CharacterSeed {
    name: string;
    cues: readonly string[];
}
const NUMBERED = /(^| )(\d+|one|two|three|four|five|six)( |$)/;
export function characterSeeds(rows: ReadonlyArray<{
    name: string;
    occurrences: ReadonlyArray<{
        name: string;
    }>;
}>): CharacterSeed[] {
    return rows
        .flatMap((r): CharacterSeed[] => {
        const cues = [...new Set(r.occurrences.map((o) => o.name))];
        const numbered = cues.filter((c) => NUMBERED.test(words(c)));
        if (cues.length < 2 || !numbered.length)
            return [{ name: r.name, cues }];
        return cues.map((c) => ({ name: c, cues: [c] }));
    })
        .filter((r) => words(r.name));
}
export interface AtlasPassMeta {
    title: string;
    prior?: PriorWorld | null;
    scenes?: readonly number[];
    headsOnRecord?: ReadonlySet<string>;
    people?: readonly CharacterSeed[];
    ask?: readonly string[];
    /** Reading in sections (sections.ts): which part of the script these scenes are. */
    section?: { part: number; of: number };
}
export function buildAtlasPassPrompt(blocks: readonly ScriptBlock[], meta: AtlasPassMeta): string {
    const read = readPages(blocks);
    const only = meta.scenes ? new Set(meta.scenes) : null;
    const shown = (scenes: readonly number[]): number[] => (only ? scenes.filter((k) => only.has(k)) : [...scenes]);
    const quoted = (n: string) => `"${n.replace(/"/g, '\\"')}"`;
    const speakers = read.speakers
        .filter((p) => !p.printed)
        .filter((p) => !only || meta.section || shown(p.scenes).length) // a section lists every speaker: one may be on its pages before they speak
        .map((p) => `${p.handle} "${p.name}"  (speaks in scenes ${sceneList(meta.section ? p.scenes : shown(p.scenes)) || 'none'})`)
        .join('\n');
    const heads = read.headingPlaces
        .filter((p) => !only || (shown(p.scenes).length && !meta.headsOnRecord?.has(p.handle)))
        .map((p) => `${p.handle} "${p.text}"  (scenes ${sceneList(shown(p.scenes))})`)
        .join('\n');
    const known = knownElements(meta.prior).map((k) => `${k.handle} ${k.kind} ${k.names.map(quoted).join(' also=')}`).join('\n');
    const handleOf = new Map(read.speakers.filter((p) => !p.printed).map((p) => [words(p.name), p.handle] as const));
    const people = (meta.people ?? []).flatMap((p) => {
        const cues = [...new Set(p.cues.map((c) => handleOf.get(words(c))).filter((h): h is string => !!h))];
        if (p.cues.length && !cues.length)
            return [];
        return [`${quoted(p.name)}${cues.length ? `  (speaks as ${cues.join(', ')})` : '  (no cue)'}`];
    });
    return [
        ATLAS_PASS_INSTRUCTIONS,
        '',
        '=========================================================================================',
        `THE SCREENPLAY: ${meta.title}`,
        '',
        ...(meta.ask
            ? [
                'YOU READ THIS SCRIPT ONCE, AND THESE NAMES ON ITS PAGES ARE ON NO RECORD YET:',
                ...meta.ask.map((n) => `  ${quoted(n)}`),
                'For each one that is an element by the rules above, write its E line with that name and a handle of your own, and the',
                'F, C, I, P and X lines about it. Write nothing for a name that is not one, or that is another name for something on',
                'record. Write no line about anything else. No line at all is a good answer. Only the scenes the names stand in are',
                'below.',
                '',
            ]
            : meta.section
                ? [
                    `THE SCRIPT IS READ IN ${meta.section.of} PARTS, AND THIS IS PART ${meta.section.part}. Only its scenes are below. The`,
                    'elements already listed from the parts before are on record with k handles: use the k handle whenever one of',
                    'them is here, and list everything else that is here by the rules above. The program joins the parts. Do not',
                    'write a line about a scene that is not below.',
                    '',
                ]
            : only
                ? [
                    'THIS IS A LATER VERSION, AND ONLY THE SCENES THAT CHANGED ARE BELOW. The program keeps the records of every',
                    'other scene. Record what the scenes below say, as if each were read on its own. Every element on record is',
                    'listed with its k handle; use it whenever one of them is here. Do not write a line about a scene that is not',
                    'below.',
                    '',
                ]
                : []),
        'THE PEOPLE WHO SPEAK (already listed; refer to each by its handle):',
        speakers || '(none)',
        '',
        ...(people.length
            ? [
                "THE WRITER'S OWN LIST OF CHARACTERS, by name. Cues listed together are one person. A person on this list with",
                'no cue who is on the pages gets a character line of their own. The list says who is in the script and nothing else.',
                ...people,
                '',
            ]
            : []),
        'THE HEADING PLACES (put each h handle on exactly one place line):',
        heads || (only ? '(none that are not on record already)' : '(none)'),
        '',
        meta.section
            ? 'THE ELEMENTS ALREADY ON RECORD, from the parts before (use the k handle for the same person, place or thing):'
            : 'THE ELEMENTS ALREADY ON RECORD, from the version before (use the k handle for the same person, place or thing):',
        known || (meta.section ? '(none: this is the first part)' : '(none: this is the first version)'),
        '',
        'THE PAGES:',
        numberedPages(blocks, read, only),
        '',
        '=========================================================================================',
        'Write the E lines, then the F, C, I, U, T, P and X lines in page order. Nothing else: no heading, no comment, no code fence.',
    ].join('\n');
}
export interface PassLine {
    n: number;
    type: 'E' | 'F' | 'C' | 'I' | 'U' | 'T' | 'P' | 'X';
    raw: string;
    word?: string;
    handle?: string;
    name?: string;
    also: string[];
    heads: string[];
    same: string[];
    in?: string;
    val?: string;
    of?: string;
    to?: string;
    off?: string;
    was?: string;
    how?: string;
    before?: string;
    after?: string;
    grade?: string;
    /** E only: a person said this is not the thing already listed under the same name. The prompt does not offer it. */
    apart?: boolean;
    /** E only, and never offered by the prompt: what a person or the rules said of the element (5.1). `kindOf`: it stands for
     *  a kind; with `apart` it is in no scene by its name. `perScene`: a different person in each scene. `memberOf`: the
     *  group or the kinds it is one of. `essential`: who tagged it, or `no` when a person took the tag off. */
    kindOf?: boolean;
    perScene?: boolean;
    memberOf?: string[];
    /** E only, on a group: how many, where the pages give a number */
    count?: number;
    essential?: 'rules' | 'person' | 'model' | 'no';
    at?: number;
    q?: string;
    malformed?: string;
}
const KEYED = /([a-z_]+)=(?:"((?:[^"\\]|\\.)*)"|([^\s"]+))/g;
const unescape = (s: string): string => s.replace(/\\(.)/g, '$1');
export function readPassLines(answer: string): PassLine[] {
    const out: PassLine[] = [];
    for (const line of answer.split(/\r?\n/)) {
        const m = line.match(/^\s*([EFCIUTPX])\s+(.*\S)\s*$/);
        if (!m)
            continue;
        const rec: PassLine = { n: out.length + 1, type: m[1] as PassLine['type'], raw: line.trim(), also: [], heads: [], same: [] };
        out.push(rec);
        let rest = m[2];
        if (rec.type === 'E') {
            const k = rest.match(/^([a-z-]+)\s+(.*)$/);
            if (!k) {
                rec.malformed = 'no kind';
                continue;
            }
            rec.word = kindNow(k[1]);
            rest = k[2];
        }
        const h = rest.match(/^([A-Za-z0-9_]+)(?:\s+(.*))?$/);
        if (!h) {
            rec.malformed = 'no handle';
            continue;
        }
        rec.handle = h[1];
        rest = h[2] ?? '';
        if (rec.type === 'E') {
            const named = rest.match(/^"((?:[^"\\]|\\.)*)"\s*(.*)$/);
            if (named) {
                rec.name = unescape(named[1]);
                rest = named[2];
            }
        }
        else if (rec.type === 'F' || rec.type === 'C' || rec.type === 'I') {
            const a = rest.match(/^([a-z_]+)(?:\s+(.*))?$/);
            if (!a) {
                rec.malformed = 'no attribute';
                continue;
            }
            rec.word = a[1];
            rest = a[2] ?? '';
        }
        let left = rest;
        for (const kv of rest.matchAll(KEYED)) {
            const [whole, key, quoted, bare] = kv;
            left = left.replace(whole, '');
            const v = quoted !== undefined ? unescape(quoted) : bare;
            if (key === 'also')
                rec.also.push(v);
            else if (key === 'heads')
                rec.heads.push(...v.split(',').map((s) => s.trim()).filter(Boolean));
            else if (key === 'same')
                rec.same.push(...v.split(',').map((s) => s.trim()).filter(Boolean));
            else if (key === 'in')
                rec.in = v;
            else if (key === 'val')
                rec.val = v;
            else if (key === 'of')
                rec.of = v;
            else if (key === 'is' || key === 'to')
                rec.to = v;
            else if (key === 'off')
                rec.off = v;
            else if (key === 'was')
                rec.was = v;
            else if (key === 'how')
                rec.how = v;
            else if (key === 'before')
                rec.before = v;
            else if (key === 'after')
                rec.after = v;
            else if (key === 'grade')
                rec.grade = v;
            else if (key === 'at') {
                const n = Number(v);
                if (Number.isInteger(n) && n > 0)
                    rec.at = n;
                else
                    rec.malformed = `at=${v} is not a paragraph number`;
            }
            else if (key === 'apart')
                rec.apart = v === 'yes';
            else if (key === 'is_kind')
                rec.kindOf = v === 'yes';
            else if (key === 'one_per_scene')
                rec.perScene = v === 'yes';
            else if (key === 'count') {
                const n = Number(v);
                if (Number.isInteger(n) && n > 0)
                    rec.count = n;
                else
                    rec.malformed = `count=${v} is not a number`;
            }
            else if (key === 'member_of')
                rec.memberOf = v.split(',').map((s) => s.trim()).filter(Boolean);
            else if (key === 'essential') {
                if (v === 'rules' || v === 'person' || v === 'model' || v === 'no')
                    rec.essential = v;
                else
                    rec.malformed = `essential=${v} does not say who tagged it`;
            }
            else if (key === 'q')
                rec.q = v;
            else
                rec.malformed = `unknown key ${key}`;
        }
        if (!rec.malformed && left.trim())
            rec.malformed = `words outside a quoted string: ${left.trim().slice(0, 40)}`;
    }
    return out;
}
export function writePassLine(l: PassLine): string {
    const q = (v: string): string => `"${v.replace(/\s*\n\s*/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const out: string[] = [l.type];
    if (l.type === 'E')
        out.push(l.word ?? '');
    out.push(l.handle ?? '');
    if (l.type === 'F' || l.type === 'C' || l.type === 'I')
        out.push(l.word ?? '');
    if (l.name !== undefined)
        out.push(q(l.name));
    for (const a of l.also)
        out.push(`also=${q(a)}`);
    if (l.heads.length)
        out.push(`heads=${l.heads.join(',')}`);
    if (l.same.length)
        out.push(`same=${l.same.join(',')}`);
    for (const k of ['in', 'was', 'before', 'after', 'grade', 'how'] as const)
        if (l[k] !== undefined)
            out.push(`${k}=${l[k]}`);
    if (l.apart)
        out.push('apart=yes');
    if (l.kindOf)
        out.push('is_kind=yes');
    if (l.perScene)
        out.push('one_per_scene=yes');
    if (l.count !== undefined)
        out.push(`count=${l.count}`);
    if (l.memberOf?.length)
        out.push(`member_of=${l.memberOf.join(',')}`);
    if (l.essential)
        out.push(`essential=${l.essential}`);
    if (l.val !== undefined)
        out.push(`val=${q(l.val)}`);
    if (l.of !== undefined)
        out.push(`of=${l.of}`);
    if (l.to !== undefined)
        out.push(`${l.type === 'C' ? 'to' : 'is'}=${l.to}`);
    if (l.off !== undefined)
        out.push(`off=${l.off}`);
    if (l.at !== undefined)
        out.push(`at=${l.at}`);
    if (l.q !== undefined)
        out.push(`q=${q(l.q)}`);
    return out.join(' ');
}
