// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE CANDIDATES THE BY-HAND SCREEN PROPOSES, found by code alone, with no model.
//
// A person reads their own script and builds its Atlas by confirming, merging, renaming and rejecting what this
// proposes. Four sources, each a screenplay convention a writer already follows:
//
//   speakers     every name that speaks under a cue
//   places       the place each scene heading names
//   introduced   a name set in capitals in an action line, the way a script introduces a character or a thing that matters
//   repeated     a short noun phrase after "the", "a", "an" or a possessive, in two or more scenes
//
// Each candidate carries the scenes it stands in and the paragraphs that show it, so the screen can show the person
// the lines and let them decide. Nothing here decides what is in the Atlas.

import type { ScriptBlock } from '../issuer/src/blocks.ts';
import { readPages } from '../issuer/src/pass.ts';
import { wordsOf } from '../issuer/src/hash.ts';

export type CandidateSource = 'speaker' | 'place' | 'introduced' | 'repeated';

export interface Candidate {
  /** the name as the pages give it */
  name: string;
  /** what code guesses it is; the person decides */
  guess: 'character' | 'place' | 'thing';
  sources: CandidateSource[];
  /** 0-based scenes, in told order */
  scenes: number[];
  /** paragraphs that show it, 0-based, at most five */
  at: number[];
}

/** Words in capitals that are screenplay directions, not names. */
const DIRECTION = new Set(
  ('cont d continued contd v o o s o c pov angle on close up closeup insert back to intercut cut to fade in out dissolve smash match ' +
    'later continuous day night morning evening moments the end int ext beat sfx vfx super title card flashback montage series of shots ' +
    'a an and of in on at to with for from by his her their its our my your we they he she it i' ).split(' '),
);
const STOP = new Set(
  ('one two three other another same next last first second little big small large old new long short good bad few many more most some ' +
    'way time moment second minute hour day night thing things something nothing anything everything side end edge top bottom back front ' +
    'room door floor wall window table chair corner hall air ground light dark eyes eye hand hands head face voice look feet foot arm arms ' +
    'mouth lips body breath rest beat silence pause place middle center inside outside world life word words while').split(' '),
);
const DETERMINER = /\b(the|a|an|his|her|their|its|my|your|our)\s+([\p{L}][\p{L}'-]*(?:\s+[\p{L}][\p{L}'-]*)?)/giu;

/** A run of two or more letters in capitals, with spaces, digits and apostrophes inside it. */
const CAPS = /\b(\p{Lu}[\p{Lu}\d'’.-]*(?:\s+[\p{Lu}\d][\p{Lu}\d'’.-]*)*)\b/gu;

export function candidates(blocks: readonly ScriptBlock[]): Candidate[] {
  const read = readPages(blocks);
  const byKey = new Map<string, Candidate>();
  const add = (name: string, guess: Candidate['guess'], source: CandidateSource, scene: number, at: number) => {
    const key = wordsOf(name);
    if (!key || scene < 0) return;
    let c = byKey.get(key);
    if (!c) byKey.set(key, (c = { name: name.trim(), guess, sources: [], scenes: [], at: [] }));
    if (!c.sources.includes(source)) c.sources.push(source);
    if (!c.scenes.includes(scene)) c.scenes.push(scene);
    if (c.at.length < 5 && !c.at.includes(at)) c.at.push(at);
    // a speaker or a heading place is surer than a guess from the action lines
    if (source === 'speaker') c.guess = 'character';
    else if (source === 'place' && c.guess !== 'character') c.guess = 'place';
  };

  for (const p of read.speakers) {
    if (p.printed) continue;
    p.scenes.forEach((k, i) => add(p.name, 'character', 'speaker', k, p.firstCue[i]));
  }
  for (const h of read.headingPlaces) for (const k of h.scenes) add(h.text, 'place', 'place', k, read.starts[k]);

  const phrases = new Map<string, { name: string; scenes: Set<number>; at: number[] }>();
  blocks.forEach((b, i) => {
    if (b.kind !== 'action') return;
    const k = read.sceneOfBlock[i];
    for (const m of b.text.matchAll(CAPS)) {
      const name = m[1].replace(/['’]S$/u, '').replace(/[.-]+$/, '').trim();
      const w = wordsOf(name).split(' ').filter((x) => !DIRECTION.has(x));
      if (w.length && w.join('').length > 1 && !(w.length === 1 && w[0].length < 3)) add(name, 'thing', 'introduced', k, i);
    }
    for (const m of b.text.matchAll(DETERMINER)) {
      let phrase = m[2].toLowerCase().replace(/['’]s$/, '');
      const ws = phrase.split(/\s+/);
      // keep two words only when the first is not a common adjective of size, age or number ("the old car" is a car)
      if (ws.length === 2 && STOP.has(ws[0])) phrase = ws[1];
      else if (ws.length === 2 && /(ly|ing|ed)$/.test(ws[1])) phrase = ws[0];
      if (STOP.has(phrase) || phrase.length < 3) continue;
      const x = phrases.get(phrase) ?? { name: phrase, scenes: new Set<number>(), at: [] };
      x.scenes.add(k);
      if (x.at.length < 5) x.at.push(i);
      phrases.set(phrase, x);
    }
  });
  for (const x of phrases.values()) if (x.scenes.size >= 2) for (const k of x.scenes) add(x.name, 'thing', 'repeated', k, x.at.find((a) => read.sceneOfBlock[a] === k) ?? x.at[0]);

  return [...byKey.values()].map((c) => ({ ...c, scenes: c.scenes.sort((a, b) => a - b) }));
}
