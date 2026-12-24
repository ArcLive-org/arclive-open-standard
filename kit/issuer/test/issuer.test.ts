// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The baseline issuer, end to end, on an invented short script read by hand (fixtures/night-shift.*).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseFountain } from '../src/fountain.ts';
import { blockKindOf, blockPrint, documentPrint, scenePrint, wordsOf } from '../src/hash.ts';
import { finish, prepare, type IssueInput } from '../src/issue.ts';
import { mergeReadings } from '../src/merge.ts';

const here = new URL('.', import.meta.url).pathname;
const read = (p: string) => readFileSync(here + p, 'utf8');
const blocks = parseFountain(read('fixtures/night-shift.fountain')).blocks;
const reading = read('fixtures/night-shift.reading.txt');
const issuer = { id: 'https://issuer.example', name: 'Example issuer', envoy: 'envoy:issuer.example/reading' };
const other = { id: 'https://other.example', envoy: 'envoy:other.example/reading' };
const script = { title: 'Night Shift', kind: 'short' as const, language: 'en', blocks };
const first = finish({ script, issuer }, [reading]);
const nameOf = (a: typeof first.atlas, id: string) => a.world.elements.find((e) => e.id === id)?.names[0] ?? id;
const entry = (a: typeof first.atlas, told: number, name: string) => a.world.scenes[told - 1].elements.find((x) => nameOf(a, x.element) === name);

test('the fingerprint recipe gives the answers in the conformance vectors', () => {
  const v = JSON.parse(readFileSync(here + '../../../vectors/fingerprint-vectors.json', 'utf8'));
  for (const b of v.blocks) assert.equal(blockPrint(b.kind, b.text, v.salt), b.print, b.name);
  for (const s of v.scenes) assert.equal(scenePrint(s.blocks.map((b: { kind: Parameters<typeof blockPrint>[0]; text: string }) => blockPrint(b.kind, b.text, v.salt))), s.print, s.name);
  for (const d of v.documents) assert.equal(documentPrint(d.doc), d.print, d.name);
});

test('a first Atlas, from a reading written by hand', () => {
  assert.equal(first.report.guard.length, 0, JSON.stringify(first.report.guard));
  assert.deepEqual(first.report.counts.elements, { character: 3, place: 3, vehicle: 1, clothing: 1, thing: 1 });
  assert.equal(first.atlas.version, '1');
  assert.equal(first.atlas.parent, undefined);
  assert.equal(JSON.stringify(first.atlas).includes(JSON.parse(first.key).salt), false, 'the salt is never in the Atlas');
  // a voice from off screen is heard
  assert.deepEqual(entry(first.atlas, 1, 'THEO')?.presence, ['heard']);
  // the scrubs are bloodstained in scene 3, and still are in scene 4, where she has them on and takes them off
  assert.deepEqual(entry(first.atlas, 4, 'blue scrubs')?.worn_by?.map((x) => nameOf(first.atlas, x)), ['MARA', 'none']);
  const scrubs = first.atlas.world.elements.find((e) => e.names[0] === 'blue scrubs');
  assert.deepEqual(scrubs?.variants?.map((v) => v.condition), [[], ['bloodstained']]);
  assert.deepEqual(entry(first.atlas, 4, 'blue scrubs')?.variants?.map((v) => scrubs?.variants?.find((x) => x.id === v)?.condition), [['bloodstained']]);
  // the scene in the back of the ambulance has the ambulance in it, by rule
  const vehicle = first.atlas.world.elements.find((e) => e.kind !== 'place' && e.names[0] === 'AMBULANCE 12');
  const inside = first.atlas.world.elements.find((e) => e.kind === 'place' && e.names[0] === 'AMBULANCE 12');
  assert.equal(inside?.within, vehicle?.id);
  assert.ok(first.atlas.world.scenes[1].elements.some((x) => x.element === vehicle?.id && !x.presence));
  // the locket falls in scene 3, and is in the ambulance (a vehicle, apart from the place its heading names)
  assert.deepEqual(entry(first.atlas, 3, 'silver locket')?.held_by?.map((x) => nameOf(first.atlas, x)), ['MARA', 'none']);
  const amb = first.atlas.world.elements.filter((e) => e.names[0] === 'AMBULANCE 12').map((e) => e.subtype ?? e.kind);
  assert.deepEqual(amb.sort(), ['place', 'vehicle']);
});

test('conditions to confirm: every one after one reading, and only those one reading found after two', () => {
  const one = finish({ script, issuer }, [reading]);
  assert.deepEqual(one.report.unsure.conditions.map((c) => nameOf(one.atlas, c.element)).sort(), ['blue scrubs', 'the patient']);
  assert.equal(one.report.unsure.variants.length, 2);
  const both = finish({ script, issuer }, [reading, reading]);
  assert.equal(both.report.unsure.conditions.length, 0);
  assert.equal(both.report.unsure.variants.length, 0);
  const without = reading.split('\n').filter((l) => !l.startsWith('C scrubs condition')).join('\n');
  const half = finish({ script, issuer }, [reading, without]);
  assert.deepEqual(half.report.unsure.conditions.map((c) => c.quote), ['Her scrubs are red to the elbow.']);
  assert.equal(half.report.unsure.variants.length, 1);
});

test('the next version from the same issuer, with nothing changed: nothing to read, every id kept', () => {
  const input: IssueInput = { script, issuer, parent: first.atlas, key: first.key };
  assert.equal(prepare(input).prompt, null);
  const next = finish(input, []);
  assert.equal(next.atlas.id, first.atlas.id);
  assert.equal(next.atlas.version, '2');
  assert.equal(next.atlas.parent?.salt, 'kept');
  assert.equal(next.atlas.parent?.fingerprint, documentPrint(first.atlas));
  assert.deepEqual(next.atlas.world.elements.map((e) => e.id), first.atlas.world.elements.map((e) => e.id));
  assert.deepEqual(next.atlas.world.scenes.map((s) => s.id), first.atlas.world.scenes.map((s) => s.id));
  assert.deepEqual(next.atlas.world.changes.map((c) => c.id), first.atlas.world.changes.map((c) => c.id));
  assert.equal(next.report.read.scenesCarried, 4);
});

test('one scene rewritten: only it is read, and the others keep their records', () => {
  const edited = blocks.map((b) => (b.text === 'Mara takes it and closes her fist around it.' ? { ...b, text: 'Mara takes it and hangs it round her neck.' } : b));
  const input: IssueInput = { script: { ...script, blocks: edited }, issuer, parent: first.atlas, key: first.key };
  const p = prepare(input);
  assert.deepEqual(p.toRead, [3]);
  assert.match(p.prompt ?? '', /ONLY THE SCENES THAT CHANGED/);
  const next = finish(input, ['']);
  assert.equal(next.report.guard.length, 0, JSON.stringify(next.report.guard));
  assert.deepEqual(next.atlas.world.scenes.map((s) => s.id), first.atlas.world.scenes.map((s) => s.id));
  assert.equal(next.report.read.scenesRead, 1);
});

test('another issuer, with the key: a new id, the salt kept, the same identifiers', () => {
  const next = finish({ script, issuer: other, parent: first.atlas, key: first.key }, []);
  assert.notEqual(next.atlas.id, first.atlas.id);
  assert.equal(next.atlas.version, '1');
  assert.equal(next.atlas.parent?.salt, 'kept');
  assert.deepEqual(next.atlas.world.scenes.map((s) => s.id), first.atlas.world.scenes.map((s) => s.id));
  assert.equal(next.report.guard.length, 0, JSON.stringify(next.report.guard));
});

test('another issuer, with no key: a new salt, and every scene read again', () => {
  const input: IssueInput = { script, issuer: other, parent: first.atlas };
  assert.equal(prepare(input).toRead.length, 4);
  const next = finish(input, [reading]);
  assert.equal(next.atlas.parent?.salt, 'new');
});

test('a key that belongs to another Atlas is refused, in plain words', () => {
  const second = finish({ script, issuer }, [reading]);
  assert.throws(() => prepare({ script, issuer, parent: first.atlas, key: second.key }), /different Atlas/);
});

test('two readings: union keeps what either found, agreed keeps what both found', () => {
  const fewer = reading.split('\n').filter((l) => !l.startsWith('F c1 age')).join('\n');
  const union = finish({ script, issuer }, [reading, fewer], 'union');
  const agreed = finish({ script, issuer }, [reading, fewer], 'agreed');
  const theo = (a: typeof union.atlas) => a.world.elements.find((e) => e.names[0] === 'THEO')?.facts.length;
  assert.equal(theo(union.atlas), 1);
  assert.equal(theo(agreed.atlas), 0);
  assert.equal(union.report.read.readings, 2);
});

// ---- readings, records and sections ---------------------------------------------------------------------------------------

test('cite first: two readings that give one paragraph different condition words make one record, to confirm', () => {
  const other = reading.replace('C scrubs condition to=bloodstained at=12', 'C scrubs condition to=bloodstained+dirty at=12');
  const both = finish({ script, issuer }, [reading, other]);
  const scrubs = both.atlas.world.elements.find((e) => e.names[0] === 'blue scrubs')!;
  const at12 = both.atlas.world.changes.filter((c) => c.element === scrubs.id && c.attribute === 'condition');
  assert.equal(at12.length, 1, 'one record, not two');
  assert.deepEqual(at12[0].result, ['dirty', 'bloodstained']);
  assert.deepEqual(both.report.unsure.conditions.map((c) => c.quote), ['Her scrubs are red to the elbow.']);
});

// ---- two readings, later drafts and layouts ---------------------------------------------------------------------------------------

test('one thing under two names: a name that ends with the other reading\'s name, citing one paragraph, is one thing', () => {
  const other = reading
    .replace('E thing locket "silver locket" also="the locket"', 'E thing pl "locket"')
    .replace(/^([FC]) locket /gm, '$1 pl ');
  const both = finish({ script, issuer }, [reading, other]);
  const lockets = both.atlas.world.elements.filter((e) => e.names.some((n) => /locket/.test(n)));
  assert.equal(lockets.length, 1, 'one locket, not two');
  // the same ending with no paragraph in common is another thing
  const brass = reading + '\nE prop ring "brass locket"\nF ring held_by is=c1 at=9 q="Male, forty, chest wound."\n';
  const apart = mergeReadings(blocks, [reading, brass]).answer.split('\n').filter((l) => l.startsWith('E ') && /locket/.test(l));
  assert.equal(apart.length, 2);
});

test('one change, two paragraphs: changes of condition in one scene, one inside the other, are one record', () => {
  const other = reading.replace(
    'C scrubs condition to=bloodstained at=12 q="Her scrubs are red to the elbow."',
    'C scrubs condition to=bloodstained+dirty at=15 q="The locket slips from her pocket and skids under the stretcher."',
  );
  const both = finish({ script, issuer }, [reading, other]);
  const scrubs = both.atlas.world.elements.find((e) => e.names[0] === 'blue scrubs')!;
  const changes = both.atlas.world.changes.filter((c) => c.element === scrubs.id && c.attribute === 'condition');
  assert.equal(changes.length, 1, 'one record, not two');
  assert.deepEqual([...changes[0].result].sort(), ['bloodstained', 'dirty']);
});

const tiny = (fountain: string, answer: string) =>
  finish({ script: { title: 'Test', kind: 'short', language: 'en', blocks: parseFountain(fountain).blocks }, issuer }, [answer]).atlas;

test('unwell is passing: a character who vomits once is unwell in that scene only', () => {
  const a = tiny(
    'INT. KITCHEN - DAY\n\nJo vomits into the sink.\n\nINT. GARDEN - DAY\n\nJo waters the roses.\n',
    'E character jo "Jo"\nC jo condition to=unwell at=2 q="Jo vomits into the sink."\nP jo at=4\n',
  );
  const jo = a.world.elements.find((e) => e.names[0] === 'Jo')!;
  const variantIn = (told: number) => a.world.scenes[told - 1].elements.find((x) => x.element === jo.id)?.variants ?? [];
  const condition = (id: string) => jo.variants?.find((v) => v.id === id)?.condition ?? [];
  assert.ok(variantIn(1).some((v) => condition(v).includes('unwell')));
  assert.ok(variantIn(2).every((v) => !condition(v).includes('unwell')));
});

test('story order: flashbacks told inside a frame come before it, and each keeps its told order', () => {
  const heads = ['SIGNAL ROOM - NIGHT - 1823', 'SIGNAL ROOM - LATER - 1823', 'CUSTOMS HOUSE - NIGHT - 1780', 'LIGHTHOUSE - DAY - 1780', 'SIGNAL ROOM - NIGHT - 1823', 'GARDEN - DAY - 1790', 'SIGNAL ROOM - MORNING - 1823'];
  const fountain = heads.map((h, i) => `INT. ${h}\n\nThe ${i + 1}th scene happens here.\n`).join('\n');
  const t = (scene: number) => `T ${scene} before=1 at=${2 * scene - 1} q="INT. ${heads[scene - 1]}"`;
  const a = tiny(fountain, [t(3), t(4), t(6)].join('\n'));
  const order = new Map(a.world.moments.map((m) => [m.id, m.story_order]));
  const told = [...a.world.scenes].sort((x, y) => (order.get(x.moment)! - order.get(y.moment)!) || 0).map((s) => a.world.scenes.indexOf(s) + 1);
  assert.deepEqual(told, [3, 4, 6, 1, 2, 5, 7]);
});

// ---- the page reader's rules, one test each (README, "The page reader's rules") -----------------------------------

import { tidyBlocks, eighthsOf, estimateEighths } from '../src/source.ts';
import { parseFdx } from '../src/fdx.ts';
import type { ScriptBlock } from '../src/blocks.ts';

const kinds = (bs: ScriptBlock[]) => bs.map((b) => `${b.kind}:${b.text}`);

test('R1: a scene starts at a heading that begins INT, EXT, EST, INT./EXT., EXT./INT. or I/E', () => {
  const t = tidyBlocks(['INT. KITCHEN - DAY', 'INT./EXT. CAR - NIGHT', 'I/E. CAR - NIGHT', 'EST. TOWER - DAY', 'Interesting times.'].map((text) => ({ kind: 'action' as const, text })));
  assert.deepEqual(t.map((b) => b.kind), ['scene', 'scene', 'scene', 'scene', 'action']);
});

test('R2: a scene number on either side of a heading is kept apart from its words', () => {
  const f = parseFountain('INT. KITCHEN - DAY #12A#\n\nJo eats.\n').blocks[0];
  const p = tidyBlocks([{ kind: 'scene', text: '12A INT. KITCHEN - DAY 12A' }])[0];
  for (const b of [f, p]) {
    assert.equal(b.text, 'INT. KITCHEN - DAY');
    assert.equal(b.number, '12A');
  }
});

test('R3: a shot never starts a scene and is never a character', () => {
  const b = parseFountain('INT. KITCHEN - DAY\n\nANGLE ON\nThe sink.\n\nCLOSE ON JO\n\nJo eats.\n').blocks;
  assert.equal(b.filter((x) => x.kind === 'scene').length, 1);
  assert.equal(b.some((x) => x.kind === 'character'), false);
  assert.deepEqual(tidyBlocks([{ kind: 'character', text: 'ANGLE ON' }]).map((x) => x.kind), ['action']);
});

test('R4: an INTERCUT line never starts a scene', () => {
  const b = parseFountain('INT. KITCHEN - DAY\n\nJo calls.\n\nINTERCUT WITH\n\nINT. OFFICE - DAY\n\nSam answers.\n').blocks;
  assert.deepEqual(b.filter((x) => x.kind === 'scene').map((x) => x.text), ['INT. KITCHEN - DAY', 'INT. OFFICE - DAY']);
  assert.equal(b.some((x) => x.kind === 'character'), false);
});

test('R5: what a page layout adds is left out of the words', () => {
  const t = tidyBlocks(['(MORE)', '(CONTINUED)', 'CONTINUED:', '23.', '*', 'Jo eats. *'].map((text) => ({ kind: 'action' as const, text })));
  assert.deepEqual(kinds(t), ['action:Jo eats.']);
});

test("R6: a character's continued mark is left out of the cue", () => {
  assert.deepEqual(kinds(tidyBlocks([{ kind: 'character', text: "JO (CONT'D)" }, { kind: 'character', text: 'JO (V.O.) (CONT’D)' }])), ['character:JO', 'character:JO (V.O.)']);
});

test('R7: an omitted scene is a scene with no words, and keeps its number', () => {
  const t = tidyBlocks([{ kind: 'action', text: '42 OMITTED' }, { kind: 'scene', text: 'OMITTED', number: '43' }]);
  assert.deepEqual(t.map((b) => [b.kind, b.omitted, b.number]), [['scene', true, '42'], ['scene', true, '43']]);
});

test('R8: a parenthetical that goes on after its closing parenthesis is dialogue', () => {
  assert.deepEqual(kinds(tidyBlocks([{ kind: 'parenthetical', text: '(laughing) That is weird.' }, { kind: 'parenthetical', text: '(laughing)' }])), ['dialogue:(laughing) That is weird.', 'parenthetical:(laughing)']);
});

test('lengths: eighths as Final Draft writes them, never reduced, and an estimate from the lines', () => {
  assert.deepEqual(['3/8', '1 3/8', '2', '', 'x'].map(eighthsOf), [3, 11, 16, null, null]);
  assert.equal(estimateEighths([{ kind: 'scene', text: 'INT. KITCHEN - DAY' }]), 1);
});

const FDX = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="6">
<Content>
<Paragraph Number="1" Type="Scene Heading"><SceneProperties Length="1 3/8" Page="1" Title=""/><Text>INT. KITCHEN - DAY</Text></Paragraph>
<Paragraph Type="Action"><Text>Jo eats </Text><Text RevisionID="2">cold soup.</Text></Paragraph>
<Paragraph Type="Shot"><Text>ANGLE ON THE SINK</Text></Paragraph>
<Paragraph Type="Character"><Text>JO (CONT'D)</Text></Paragraph>
<Paragraph Type="Dialogue"><Text RevisionID="1">It&apos;s cold.</Text></Paragraph>
<Paragraph Number="2" Type="Scene Heading"><SceneProperties Length="3/8" Page="2"/><Text RevisionID="2">OMITTED</Text></Paragraph>
<Paragraph Number="3" Type="Scene Heading"><SceneProperties Length="2" Page="2"/><Text>EXT. GARDEN - NIGHT</Text></Paragraph>
<Paragraph Type="General"><Text>Rain.</Text></Paragraph>
</Content>
<TitlePage><Content><Paragraph Type="Action"><Text>SOUP</Text></Paragraph></Content></TitlePage>
<Revisions ActiveSet="2" Location="7" RevisionMode="Off" RevisionsShown="Active" ShowAllMarks="No" ShowAllSets="No" ShowPageColor="No">
<Revision Color="#000000000000" FullRevision="No" ID="1" Mark="*" Name="Blue Rev." PageColor="#C6E2FFFFFFFF" Style=""/>
<Revision Color="#000000000000" FullRevision="No" ID="2" Mark="*" Name="Pink Rev." PageColor="#FFFFC0C0CBCB" Style=""/>
</Revisions>
<LockedPages/>
</FinalDraft>`;

test('the Final Draft reader: kinds, numbers, lengths, revision marks, an omitted scene, and no lock it was not told of', () => {
  const r = parseFdx(FDX);
  assert.equal(r.meta.title, 'SOUP');
  assert.deepEqual(kinds(r.blocks), ['scene:INT. KITCHEN - DAY', 'action:Jo eats cold soup.', 'action:ANGLE ON THE SINK', 'character:JO', "dialogue:It's cold.", 'scene:OMITTED', 'scene:EXT. GARDEN - NIGHT', 'action:Rain.']);
  assert.deepEqual([r.blocks[0].number, r.blocks[0].length, r.blocks[0].page], ['1', { eighths: 11, by: 'file' }, '1']);
  assert.deepEqual([r.blocks[1].revision, r.blocks[4].revision], ['2', '1']);
  assert.deepEqual([r.blocks[5].omitted, r.blocks[5].number, r.blocks[5].revision], [true, '2', '2']);
  assert.deepEqual(r.pagesState, { revisions: [{ id: '1', label: 'Blue Rev.' }, { id: '2', label: 'Pink Rev.' }], current: '2' });
  assert.deepEqual(r.readAsAction, { Shot: 1, General: 1 });
});

test('the same script in Fountain and Final Draft gives the same scenes, kinds and fingerprints', () => {
  const fountain = parseFountain("INT. KITCHEN - DAY #1#\n\nJo eats cold soup.\n\nANGLE ON THE SINK\n\nJO (CONT'D)\nIt's cold.\n\n2 OMITTED\n\nEXT. GARDEN - NIGHT #3#\n\nRain.\n").blocks;
  const salt = 'ab'.repeat(32);
  const prints = (bs: ScriptBlock[]) => bs.map((b) => `${b.kind}|${blockPrint(b.kind === 'scene' ? 'heading' : (b.kind as Parameters<typeof blockPrint>[0]), b.text, salt)}`);
  assert.deepEqual(prints(fountain), prints(parseFdx(FDX).blocks));
});

// Two people speak at once. Final Draft wraps both speeches in one outer paragraph of Type "General".
const DUAL = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="6">
<Content>
<Paragraph Number="1" Type="Scene Heading"><SceneProperties Length="1/8" Page="1"><SceneArcBeats/></SceneProperties><Text>EXT. FERRY DOCK - DAWN</Text></Paragraph>
<Paragraph Type="Action"><Text>The horn sounds. Two deckhands look up.</Text></Paragraph>
<Paragraph Alignment="Left" Type="General">
  <DualDialogue>
    <SpellCheckIgnoreLists><IgnoredRanges/><IgnoredWords/></SpellCheckIgnoreLists>
    <Paragraph Type="Character"><Text>Pell</Text></Paragraph>
    <Paragraph Type="Dialogue"><Text>We're late.</Text></Paragraph>
    <Paragraph Type="Character"><Text>Wren</Text></Paragraph>
    <Paragraph Type="Parenthetical"><Text>(grinning)</Text></Paragraph>
    <Paragraph Type="Dialogue"><Text>We're </Text><Text AdornmentStyle="-1">early</Text><Text>.</Text></Paragraph>
  </DualDialogue>
</Paragraph>
<Paragraph Type="Action"><Text>They run.</Text><ScriptNote ID="1"><Paragraph><Text>Shorter?</Text></Paragraph></ScriptNote></Paragraph>
</Content>
<TitlePage><Content><Paragraph><Text>.</Text></Paragraph><Paragraph><Text>The </Text><Text Style="Bold">Ferry</Text></Paragraph><Paragraph><Text>Written by</Text></Paragraph><Paragraph><Text>A. Writer</Text></Paragraph></Content></TitlePage>
</FinalDraft>`;

test('the Final Draft reader: dual dialogue is read in order, the first cue a cue and the second marked dual', () => {
  const r = parseFdx(DUAL);
  assert.deepEqual(kinds(r.blocks), ['scene:EXT. FERRY DOCK - DAWN', 'action:The horn sounds. Two deckhands look up.', 'character:Pell', "dialogue:We're late.", 'character:Wren', 'parenthetical:(grinning)', "dialogue:We're early.", 'action:They run.']);
  assert.deepEqual(r.blocks.map((b) => b.dual ?? null), [null, null, null, null, true, null, null, null]);
  assert.deepEqual(r.readAsAction, {}, 'the outer paragraph has no words, so nothing is read as action');
  // a script note is kept beside its paragraph, never in its words; emphasis is kept as runs that give the words
  assert.deepEqual(r.blocks[7].notes, ['Shorter?']);
  assert.deepEqual(r.blocks[6].runs, [{ text: "We're " }, { text: 'early', italic: true }, { text: '.' }]);
  // a title page line with no letter in it is not the title
  assert.deepEqual([r.meta.title, r.meta.credit, r.meta.author], ['The Ferry', 'Written by', 'A. Writer']);
  // none of it reaches a fingerprint: the same scene in Fountain gives the same prints
  const salt = 'ab'.repeat(32);
  const prints = (bs: ScriptBlock[]) => bs.map((b) => `${b.kind}|${blockPrint(blockKindOf(b), b.text, salt)}`);
  const fountain = parseFountain("EXT. FERRY DOCK - DAWN #1#\n\nThe horn sounds. Two deckhands look up.\n\nPELL\nWe're late.\n\nWREN ^\n(grinning)\nWe're *early*.\n\nThey run.\n[[Shorter?]]\n").blocks;
  assert.deepEqual(prints(fountain), prints(r.blocks));
});

test('the command-line tool names its files from the file name when the title page names nothing', async () => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, readdirSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(tmpdir() + '/arclive-title-');
  try {
    const soup = FDX.replace('<Text>SOUP</Text>', '<Text>.</Text>');
    writeFileSync(dir + '/soup-draft.fdx', soup);
    writeFileSync(dir + '/soup-pages.fountain', "Title: .\n\nINT. KITCHEN - DAY #1#\n\nJo eats cold soup.\n\nJO\nIt's cold.\n");
    writeFileSync(dir + '/answer.txt', 'E character jo "Jo" cues="JO"\nP jo at=2\n');
    for (const name of ['soup-draft.fdx', 'soup-pages.fountain']) {
      execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', here + '../bin/arclive-issue.ts', 'finish', dir + '/' + name, '--answer', dir + '/answer.txt', '--out', dir + '/out', '--issuer-id', 'https://issuer.example', '--kind', 'short'], { stdio: 'pipe' });
    }
    assert.deepEqual(readdirSync(dir + '/out').filter((f) => f.endsWith('.atlas.json')).sort(), ['soup-draft.atlas.json', 'soup-pages.atlas.json']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the Atlas carries the state of the pages, and an omitted scene stays in it and can come back with its identifier and its records', () => {
  const r = parseFdx(FDX);
  const one = finish({ script: { title: 'Soup', kind: 'short', language: 'en', blocks: r.blocks, pagesState: r.pagesState }, issuer }, ['E character jo "Jo" cues="JO"\nP jo at=2\n']);
  assert.equal(one.report.guard.length, 0, JSON.stringify(one.report.guard));
  assert.deepEqual(one.atlas.work.script.pages_state, { revisions: [{ id: '1', label: 'Blue Rev.' }, { id: '2', label: 'Pink Rev.' }], current: '2' });
  const [kitchen, omitted, garden] = one.atlas.world.scenes;
  assert.deepEqual([kitchen.scene_number, kitchen.revision, kitchen.length, kitchen.pages, kitchen.word_count, kitchen.block_revisions], ['1', '2', { eighths: 11, by: 'file' }, { from: '1' }, { action: 8, dialogue: 2 }, [null, '2', null, null, '1']]);
  assert.deepEqual(omitted.omitted, {});
  assert.equal(garden.scene_number, '3');
  // the next draft omits the kitchen: it keeps its identifier and what was in it, and names the version it was live in
  const next = FDX.replace(/<Paragraph Number="1"[\s\S]*?(?=<Paragraph Number="2")/, '<Paragraph Number="1" Type="Scene Heading"><Text>OMITTED</Text></Paragraph>\n');
  const r2 = parseFdx(next);
  const two = finish({ script: { title: 'Soup', kind: 'short', language: 'en', blocks: r2.blocks, pagesState: r2.pagesState }, issuer, parent: one.atlas, key: one.key }, ['']);
  assert.equal(two.report.guard.length, 0, JSON.stringify(two.report.guard));
  // Jo is in the kitchen only: Jo stays live, and the place is not the word OMITTED
  assert.deepEqual(two.atlas.world.elements.map((e) => [e.names[0], e.status ?? 'live']), [['JO', 'live'], ['KITCHEN', 'live'], ['GARDEN', 'live']]);
  assert.equal(two.report.notes.some((n) => n.startsWith('On record before')), false);
  const gone = two.atlas.world.scenes[0];
  assert.equal(gone.id, kitchen.id);
  assert.deepEqual(gone.omitted, { last_live: '1' });
  assert.equal(gone.hash, kitchen.hash);
  assert.deepEqual(gone.elements, kitchen.elements);
  assert.equal(two.atlas.world.scenes[2].id, garden.id);
  // the draft after that brings the kitchen back
  const three = finish({ script: { title: 'Soup', kind: 'short', language: 'en', blocks: r.blocks, pagesState: r.pagesState }, issuer, parent: two.atlas, key: two.key }, ['']);
  assert.deepEqual(three.report.guard, []);
  const back = three.atlas.world.scenes[0];
  assert.deepEqual([back.id, back.hash, back.blocks, back.elements, back.omitted, back.scene_number], [kitchen.id, kitchen.hash, kitchen.blocks, kitchen.elements, undefined, kitchen.scene_number]);
  assert.deepEqual(three.atlas.world.elements.map((e) => [e.id, e.status]), one.atlas.world.elements.map((e) => [e.id, e.status]));
});

test('what an implementer adds travels: carried on the same record, or detached when the record leaves, and the fingerprint holds', () => {
  const v1 = structuredClone(first.atlas) as typeof first.atlas & { extensions?: object; structures?: object[]; detached?: Array<{ record: string; namespace: string }> };
  const printBefore = documentPrint(v1);
  const block = (n: number) => ({ written_against: { id: v1.id, version: v1.version }, size_cm: [n, 70, 95] });
  const locket = v1.world.elements.find((e) => e.names[0] === 'silver locket')! as { id: string; extensions?: object };
  locket.extensions = { 'x-workshop': block(1) };
  const scene4 = v1.world.scenes[3] as { id: string; extensions?: object };
  scene4.extensions = { 'x-scheduler': block(2) };
  const marked: string[] = [];
  for (const e of v1.world.elements)
    for (const f of e.facts as Array<{ id: string; cite: { scene: string }; extensions?: object }>)
      if (f.cite.scene === scene4.id) {
        f.extensions = { 'x-workshop': block(3) };
        marked.push(f.id);
      }
  v1.extensions = { 'x-latest': { written_against: { id: v1.id, version: v1.version }, ask: 'https://tool.example/latest' } };
  v1.structures = [{ document: 'structure', id: 'urn:uuid:5d1e0b9a-7c3f-4a2e-8b6d-1f0e9c8a7b65' }];
  assert.equal(documentPrint(v1), printBefore, 'adding under a label leaves the document fingerprint as it was');
  const edited = blocks.map((b) => (b.text === 'Mara takes it and closes her fist around it.' ? { ...b, text: 'Mara takes it and hangs it round her neck.' } : b));
  const v2 = finish({ script: { ...script, blocks: edited }, issuer, parent: v1, key: first.key }, ['']);
  const a = v2.atlas as typeof v1;
  assert.equal(v2.report.guard.length, 0, JSON.stringify(v2.report.guard));
  assert.equal(a.parent?.fingerprint, printBefore);
  assert.deepEqual((a.world.elements.find((e) => e.id === locket.id) as { extensions?: object }).extensions, { 'x-workshop': block(1) });
  assert.deepEqual((a.world.scenes.find((s) => s.id === scene4.id) as { extensions?: object }).extensions, { 'x-scheduler': block(2) });
  assert.deepEqual(a.extensions, v1.extensions);
  assert.deepEqual(a.structures, v1.structures);
  const stillThere = new Set(a.world.elements.flatMap((e) => e.facts.map((f) => f.id)));
  for (const id of marked) assert.ok(stillThere.has(id) || a.detached?.some((d) => d.record === id && d.namespace === 'x-workshop'), id);
});

test('a block whose record leaves goes to detached, unchanged, and stays there in later versions', () => {
  const two = 'INT. KITCHEN - DAY\n\nJo eats.\n\nEXT. GARDEN - NIGHT\n\nRain.\n';
  const v1 = finish({ script: { title: 'T', kind: 'short', language: 'en', blocks: parseFountain(two).blocks }, issuer }, ['']);
  const a1 = structuredClone(v1.atlas) as typeof v1.atlas & { detached?: Array<{ record: string; namespace: string; block: unknown }> };
  const garden = a1.world.scenes[1] as { id: string; extensions?: object };
  const block = { written_against: { id: a1.id, version: a1.version }, hours: 2 };
  garden.extensions = { 'x-scheduler': block };
  const one = parseFountain('INT. KITCHEN - DAY\n\nJo eats.\n').blocks;
  const v2 = finish({ script: { title: 'T', kind: 'short', language: 'en', blocks: one }, issuer, parent: a1, key: v1.key }, ['']);
  const a2 = v2.atlas as typeof a1;
  assert.deepEqual(a2.detached, [{ record: garden.id, namespace: 'x-scheduler', block }]);
  const v3 = finish({ script: { title: 'T', kind: 'short', language: 'en', blocks: one }, issuer, parent: a2, key: v2.key }, ['']);
  assert.deepEqual((v3.atlas as typeof a1).detached, a2.detached);
});

test('an Atlas without quotes: every quote becomes a span of words, and the next version gets them back from the pages and the salt', () => {
  const bare = finish({ script, issuer, quotes: false }, [reading]);
  const text = JSON.stringify(bare.atlas);
  assert.equal(bare.atlas.citations, 'by-block');
  assert.ok(!text.includes('"quote"'), 'no quote is left');
  const cites = (a: typeof first.atlas) => [
    ...a.world.elements.flatMap((e) => e.facts.map((f) => f.cite)),
    ...a.world.changes.map((c) => c.evidence),
    ...a.world.scenes.flatMap((s) => (s.when ? [s.when.cite] : [])),
  ];
  const quoted = cites(first.atlas);
  const spans = cites(bare.atlas);
  assert.equal(spans.length, quoted.length);
  assert.ok(spans.length > 0);
  // each span gives back the quote's words, as 3.4 reduces them, from the block at the citation's line
  const salt = JSON.parse(bare.key).salt as string;
  const byPrint = new Map(blocks.filter((b) => wordsOf(b.text)).map((b) => [blockPrint(blockKindOf(b), b.text, salt), wordsOf(b.text).split(' ')]));
  spans.forEach((c, i) => {
    assert.equal(c.quote, undefined);
    const [from, to] = c.words as [number, number];
    const words = byPrint.get(bare.atlas.world.scenes.find((s) => s.id === c.scene)!.blocks[c.line - 1])!;
    assert.equal(words.slice(from - 1, to).join(' '), wordsOf(quoted[i].quote ?? ''));
  });
  // names and description values stay
  assert.deepEqual(bare.atlas.world.elements.map((e) => e.names), first.atlas.world.elements.map((e) => e.names));
  // the next version, from the Atlas without quotes and its key, reads nothing and keeps every record
  const next = finish({ script, issuer, parent: bare.atlas, key: bare.key }, []);
  assert.equal(next.report.read.scenesRead, 0);
  assert.equal(next.report.guard.length, 0, JSON.stringify(next.report.guard));
  assert.equal(next.atlas.parent?.fingerprint, documentPrint(bare.atlas));
  assert.deepEqual(next.atlas.world.elements.map((e) => e.facts.map((f) => f.id)), bare.atlas.world.elements.map((e) => e.facts.map((f) => f.id)));
  assert.deepEqual(next.atlas.world.changes.map((c) => c.id), bare.atlas.world.changes.map((c) => c.id));
  // and it has its quotes again, as the reduced words of each span
  assert.equal(next.atlas.citations, undefined);
  assert.ok(next.atlas.world.elements.every((e) => e.facts.every((f) => typeof f.cite.quote === 'string' && f.cite.quote.length > 0)));
});

test('an Atlas made without the writer says so: issuer.with_writer is false (3.5)', () => {
  const made = finish({ script, issuer: { ...issuer, with_writer: false } }, [reading]);
  assert.deepEqual(made.atlas.issuer, { id: issuer.id, name: issuer.name, with_writer: false });
  assert.equal(made.report.guard.length, 0, JSON.stringify(made.report.guard));
  assert.equal(first.atlas.issuer?.with_writer, undefined);
});

// A script with no scene heading. Its file had every
// shot line written as forced action, so the reader found no scene, and a reading would have been spent for nothing.
test('a script with no scene heading is refused before any reading, with a plain reason', async () => {
  const { NO_HEADINGS, prepare, finish } = await import('../src/issue.ts');
  const { parseFountain } = await import('../src/fountain.ts');
  const shots = ['Title: Shots', '', '!A STRING OF LAMPS', '', 'over a wet pier, a lantern.', '', '!THE HARBOR', '', 'sleeps under snow.', '', 'ILKE', "I'm late.", ''].join('\n');
  const script = { title: 'Shots', kind: 'short' as const, language: 'en', blocks: parseFountain(shots).blocks };
  const issuer = { id: 'https://issuer.example', envoy: 'envoy:issuer.example/reading' };
  assert.throws(() => prepare({ script, issuer }), { message: NO_HEADINGS });
  assert.throws(() => finish({ script, issuer }, ['E place p1 "THE RIVER"']), { message: NO_HEADINGS });
  // the same lines as headings are read
  const marked = parseFountain(shots.replace('!A STRING OF LAMPS', 'EXT. DESERT - NIGHT').replace('!THE HARBOR', 'EXT. RIVER - NIGHT')).blocks;
  assert.equal(prepare({ script: { ...script, blocks: marked }, issuer }).scenes, 2);
});

test('R9: one speech is one paragraph, however the file broke it', () => {
  const t = tidyBlocks([
    { kind: 'character', text: 'JO' },
    { kind: 'dialogue', text: 'I went back.' },
    { kind: 'dialogue', text: 'It was gone.' },
    { kind: 'parenthetical', text: '(beat)' },
    { kind: 'dialogue', text: 'All of it.' },
    { kind: 'action', text: 'Jo sits.' },
  ]);
  assert.deepEqual(kinds(t), ['character:JO', 'dialogue:I went back.\nIt was gone.', 'parenthetical:(beat)', 'dialogue:All of it.', 'action:Jo sits.']);
});

test('R10: a paragraph that is only a standard transition phrase is a transition, whatever the file says', () => {
  const t = tidyBlocks(['FADE IN:', 'Fade in.', 'SMASH CUT TO:', 'CUT TO BLACK.', 'FADE IN ON A FIELD.'].map((text) => ({ kind: 'action' as const, text })));
  assert.deepEqual(t.map((b) => b.kind), ['transition', 'transition', 'transition', 'transition', 'action']);
  assert.deepEqual(tidyBlocks([{ kind: 'character', text: 'DISSOLVE TO:' }, { kind: 'dialogue', text: 'Fade out.' }]).map((b) => b.kind), ['transition', 'dialogue']);
  assert.equal(parseFountain('FADE IN:\n\nINT. KITCHEN - DAY\n\nJo eats.\n').blocks[0].kind, 'transition');
});

test('an Atlas names its fingerprint recipe, and a parent made by another recipe is refused', async () => {
  const { finish, prepare } = await import('../src/issue.ts');
  const { FINGERPRINT_RECIPE } = await import('../src/hash.ts');
  const blocks = parseFountain(readFileSync(new URL('fixtures/night-shift.fountain', import.meta.url), 'utf8')).blocks;
  const script = { title: 'Night Shift', kind: 'short' as const, language: 'en', blocks };
  const issuer = { id: 'https://issuer.example', envoy: 'envoy:issuer.example/reading' };
  const made = finish({ script, issuer }, [readFileSync(new URL('fixtures/night-shift.reading.txt', import.meta.url), 'utf8')]);
  assert.equal(made.atlas.work.script.recipe, FINGERPRINT_RECIPE);
  const old = structuredClone(made.atlas) as any;
  delete old.work.script.recipe;
  assert.throws(() => prepare({ script, issuer, parent: old, key: made.key }), /made by an earlier recipe/);
  assert.equal(prepare({ script, issuer, parent: made.atlas, key: made.key }).prompt, null, 'the same pages from a parent of this recipe: nothing to read');
});

test('a reading made before R9 is brought across: its paragraph numbers are matched to the new paragraphs by words', async () => {
  const { numberedParagraphs, paragraphMap, renumberAnswer } = await import('../src/renumber.ts');
  // the old prompt split one speech in two (paragraphs 3 and 4); recipe 1 joins them, so paragraph 5 becomes 4
  const prompt = ['[1] HEADING    INT. KITCHEN - DAY', '[2] CUE        JO', '[3] SPEECH     I went back.', '[4] SPEECH     It was gone.', '[5] ACTION     Jo drops the key.'].join('\n');
  const blocks = tidyBlocks([
    { kind: 'scene', text: 'INT. KITCHEN - DAY' }, { kind: 'character', text: 'JO' },
    { kind: 'dialogue', text: 'I went back.' }, { kind: 'dialogue', text: 'It was gone.' }, { kind: 'action', text: 'Jo drops the key.' },
  ]);
  const map = paragraphMap(numberedParagraphs(prompt), blocks);
  assert.deepEqual([...map], [[1, 1], [2, 2], [3, 3], [4, 3], [5, 4]]);
  assert.equal(renumberAnswer('C k1 held_by to=none at=5 q="Jo drops the key."\nF c1 age val="x" at=4 q="It was gone."', map), 'C k1 held_by to=none at=4 q="Jo drops the key."\nF c1 age val="x" at=3 q="It was gone."');
  assert.throws(() => paragraphMap(new Map([[1, 'INT. OFFICE - DAY']]), blocks), /not the ones the reading was made from/);
});

test('a join never loses an item: a name one reading gives a thing is not taken from a thing the other reading listed', () => {
  // invented: reading one lists the rope and the sling made from it as two things; reading two lists the rope and gives
  // it "rope sling" as another name. Joined, the sling and its records stay.
  const pages = parseFountain('EXT. GARDEN - DAY\n\nJo coils the anchor rope.\n\nJo knots the rope into a sling, then puts on the rope sling.\n\nJo takes off the rope sling.\n').blocks;
  const one = ['E character jo "Jo"', 'E thing rope "anchor rope" also="the rope"', 'E clothing sling "rope sling"', 'F rope held_by is=jo at=2 q="Jo coils the anchor rope."', 'C sling worn_by to=jo at=3 q="puts on the rope sling"', 'C sling worn_by to=none at=4 q="Jo takes off the rope sling."'].join('\n');
  const two = ['E character jo "Jo"', 'E thing rope "anchor rope" also="the rope" also="rope sling"', 'F rope held_by is=jo at=2 q="Jo coils the anchor rope."'].join('\n');
  const input = { script: { title: 'Rope', kind: 'short' as const, language: 'en', blocks: pages }, issuer };
  const alone = finish(input, [one]).atlas;
  const joined = finish(input, [one, two]).atlas;
  const slingOf = (a: typeof alone) => a.world.elements.find((e) => e.names.includes('rope sling'));
  assert.equal(slingOf(alone)?.kind, 'clothing');
  assert.equal(slingOf(joined)?.kind, 'clothing', 'the sling stays a thing of its own');
  const changesOf = (a: typeof alone) => a.world.changes.filter((c) => c.element === slingOf(a)?.id).length;
  assert.equal(changesOf(joined), changesOf(alone));
  assert.equal(changesOf(alone), 2);
});

test('an Atlas from before the renaming is read: its prop is a thing and its wardrobe is clothing, and nothing is corrected', () => {
  const old = structuredClone(first.atlas) as unknown as { world: { elements: Array<{ kind: string }> } };
  for (const e of old.world.elements) e.kind = e.kind === 'thing' ? 'prop' : e.kind === 'clothing' ? 'wardrobe' : e.kind;
  const key = JSON.stringify({ ...JSON.parse(first.key), atlas_fingerprint: documentPrint(old as unknown as typeof first.atlas) });
  const second = finish({ script, issuer, parent: old as unknown as typeof first.atlas, key }, ['']);
  assert.deepEqual(second.report.guard, []);
  assert.deepEqual(second.atlas.world.elements.map((e) => [e.id, e.kind]), first.atlas.world.elements.map((e) => [e.id, e.kind]));
  assert.ok(!(second.atlas.corrections ?? []).some((c) => c.op === 'kind'));
});

test('a name the writer adds is found in every scene, is the writer\'s, and stays in later versions', () => {
  const added = [{ name: 'stretcher', kind: 'thing' as const }, { name: 'cloak', kind: 'clothing' as const }, { name: 'the locket', kind: 'thing' as const }];
  // nothing on the pages changed, so nothing is read again
  const input: IssueInput = { script, issuer, parent: first.atlas, key: first.key, added };
  assert.equal(prepare(input).prompt, null);
  const next = finish(input, ['']);
  assert.equal(next.report.guard.length, 0, JSON.stringify(next.report.guard));
  const known = new Set(first.atlas.world.elements.map((e) => e.id));
  const fresh = next.atlas.world.elements.filter((e) => !known.has(e.id));
  assert.deepEqual(fresh.map((e) => [e.names[0], e.kind, e.by]), [['stretcher', 'thing', 'writer']], 'a name it already has adds nothing');
  assert.deepEqual(next.atlas.world.scenes.map((s) => s.elements.some((x) => x.element === fresh[0].id)), [true, false, true, false]);
  assert.match(next.report.unsure.leftOut.map((d) => d.why).join(), /not on the pages/);
  assert.equal(next.atlas.work.made?.elements, 'mix');
  // the version after that keeps it, and still says who added it
  const later = finish({ script, issuer, parent: next.atlas, key: next.key }, ['']);
  assert.deepEqual(later.atlas.world.elements.filter((e) => e.by).map((e) => [e.id, e.by]), [[fresh[0].id, 'writer']]);
  // and it can be added to a first Atlas
  const one = finish({ script, issuer, added: [added[0]] }, [reading]);
  assert.equal(one.atlas.world.elements.find((e) => e.names[0] === 'stretcher')?.by, 'writer');
});

// Faults a first-time implementer found on an invented script.
const issueOf = (text: string, answer: string, more: Partial<IssueInput> = {}) =>
  finish({ script: { title: 'Yard', kind: 'short', language: 'en', blocks: parseFountain(text).blocks }, issuer, ...more }, [answer]);
const inScene = (a: typeof first.atlas, told: number) => a.world.scenes[told - 1].elements.map((x) => nameOf(a, x.element));

test('a heading that says a truck is moving does not hide the truck in an action line', () => {
  const made = issueOf('EXT. ROAD - DAY\n\nThe grain truck, moving.\n\nINT. GRAIN TRUCK - MOVING - DAY\n\nPell drives.\n', 'E place p1 "ROAD" heads=h1\nE place p2 "GRAIN TRUCK" heads=h2 in=v1\nE vehicle v1 "grain truck"\nE character pell "Pell"');
  assert.deepEqual(made.report.guard, []);
  assert.deepEqual(inScene(made.atlas, 1), ['ROAD', 'grain truck']);
});

test('a change shown the first time an element is seen leaves both states, and one at the first line of a later scene says enters (5.11)', () => {
  const made = issueOf('INT. SHED - DAY\n\nPell holds an envelope to the flame. It chars.\n\nThe ledger lies open.\n\nINT. KITCHEN - DAY\n\nPell cuts a page out of the ledger.\n', [
    'E place p1 "SHED" heads=h1', 'E place p2 "KITCHEN" heads=h2', 'E character pell "Pell"', 'E thing env "envelope"', 'E thing led "ledger"',
    'C env condition to=burned at=2 q="Pell holds an envelope to the flame. It chars."', 'C led condition to=torn at=5 q="Pell cuts a page out of the ledger."'].join('\n'));
  assert.deepEqual(made.report.guard, []);
  const states = (told: number, name: string) => entry(made.atlas, told, name)?.variants?.map((v) => made.atlas.world.elements.flatMap((e) => e.variants ?? []).find((x) => x.id === v)?.condition);
  assert.deepEqual(states(1, 'envelope'), [[], ['burned']]);
  assert.deepEqual(states(1, 'ledger'), [[]]);
  assert.deepEqual(states(2, 'ledger'), [['torn']]);
  assert.deepEqual(made.atlas.world.changes.map((c) => [nameOf(made.atlas, c.element), c.enters]), [['envelope', undefined], ['ledger', true]]);
});

test('new clothing adds to the old while story time runs on, and starts a new outfit after a break (5.6)', () => {
  const lines = [
    'E place p1 "SHED" heads=h1', 'E place p2 "HALL" heads=h2', 'E place p3 "CAR" heads=h3', 'E character od "Odette"', 'E clothing gl "gloves"', 'E clothing co "coat"', 'E thing key "key"',
    'F gl worn_by is=od at=2 q="Odette, in gloves, a key on her neck."', 'F key worn_by is=od at=2 q="Odette, in gloves, a key on her neck."', 'C co worn_by to=od at=4 q="Odette puts on a coat."'].join('\n');
  const pages = (time: string, more = '') => `INT. SHED - DAY\n\nOdette, in gloves, a key on her neck.\n\nINT. HALL - ${time}\n\nOdette puts on a coat.${more}\n\nINT. CAR - NIGHT\n\nOdette drives.\n`;
  for (const time of ['CONTINUOUS', 'LATER', 'MOMENTS LATER', 'DAY - CONTINUOUS']) {
    const on = issueOf(pages(time), lines);
    assert.deepEqual(inScene(on.atlas, 2).sort(), ['HALL', 'Odette', 'coat', 'gloves', 'key'], time);
    assert.equal(entry(on.atlas, 2, 'gloves')?.carried, true);
    assert.deepEqual(inScene(on.atlas, 3).sort(), ['CAR', 'Odette', 'coat', 'gloves', 'key'], 'no clothing is named after the break, so the outfit stays');
  }
  // a break: the gloves end with no change recorded, and a key on a string is a thing, so it stays
  const off = issueOf(pages('NIGHT'), lines);
  assert.deepEqual([off.report.guard, inScene(off.atlas, 2).sort(), inScene(off.atlas, 3).sort()], [[], ['HALL', 'Odette', 'coat', 'key'], ['CAR', 'Odette', 'coat', 'key']]);
  assert.deepEqual(off.atlas.world.changes.map((c) => [nameOf(off.atlas, c.element), c.result === 'none']), [['coat', false]]);
  // the pages name the gloves again in that stretch
  const again = issueOf(pages('NIGHT', ' She rubs the gloves together.'), lines.replace('q="Odette puts on a coat."', 'q="Odette puts on a coat."'));
  assert.deepEqual(inScene(again.atlas, 3).sort(), ['CAR', 'Odette', 'coat', 'gloves', 'key']);
  // the next version of the same pages says the same
  for (const time of ['CONTINUOUS', 'NIGHT']) {
    const one = issueOf(pages(time), lines);
    const next = issueOf(pages(time), '', { parent: one.atlas, key: one.key });
    assert.deepEqual([next.report.guard, next.atlas.world.scenes.map((x) => x.elements), next.atlas.world.changes], [[], one.atlas.world.scenes.map((x) => x.elements), one.atlas.world.changes]);
  }
  // "now in a tuxedo" plainly replaces what was worn: the end is a change, with the line that says it
  const swap = issueOf('INT. SHED - DAY\n\nOdette, in a raincoat, waits.\n\nINT. HALL - NIGHT\n\nOdette, now in a tuxedo, bows.\n\nINT. CAR - NIGHT\n\nOdette drives.\n', [
    'E place p1 "SHED" heads=h1', 'E place p2 "HALL" heads=h2', 'E place p3 "CAR" heads=h3', 'E character od "Odette"', 'E clothing rc "raincoat"', 'E clothing tx "tuxedo"',
    'F rc worn_by is=od at=2 q="Odette, in a raincoat, waits."', 'C rc worn_by to=none at=4 q="Odette, now in a tuxedo, bows."', 'F tx worn_by is=od at=4 q="Odette, now in a tuxedo, bows."'].join('\n'));
  assert.deepEqual(swap.report.guard, []);
  assert.deepEqual(inScene(swap.atlas, 3).sort(), ['CAR', 'Odette', 'tuxedo']);
  assert.deepEqual(swap.atlas.world.changes.map((c) => [nameOf(swap.atlas, c.element), c.attribute, c.result]), [['raincoat', 'worn_by', 'none']]);
});

test('a new outfit ends everything worn before it, and nothing put on in the same line (5.6)', () => {
  const page = 'INT. SHED - DAY\n\nOdette, in a raincoat and gloves, waits.\n\nINT. HALL - NIGHT\n\nOdette, now in a tuxedo, bows.\n\nINT. CAR - NIGHT\n\nOdette drives. The raincoat is on the seat.\n';
  const made = issueOf(page, [
    'E place p1 "SHED" heads=h1', 'E place p2 "HALL" heads=h2', 'E place p3 "CAR" heads=h3', 'E character od "Odette"', 'E clothing rc "raincoat"', 'E clothing gl "gloves"', 'E clothing tx "tuxedo"',
    'F rc worn_by is=od at=2 q="Odette, in a raincoat and gloves, waits."', 'F gl worn_by is=od at=2 q="Odette, in a raincoat and gloves, waits."',
    'C od outfit to=new at=4 q="Odette, now in a tuxedo, bows."', 'F tx worn_by is=od at=4 q="Odette, now in a tuxedo, bows."'].join('\n'));
  assert.deepEqual([made.report.guard, made.report.unsure.leftOut], [[], []]);
  assert.deepEqual([1, 2, 3].map((n) => inScene(made.atlas, n).sort()), [['Odette', 'SHED', 'gloves', 'raincoat'], ['HALL', 'Odette', 'tuxedo'], ['CAR', 'Odette', 'raincoat', 'tuxedo']]);
  assert.equal(entry(made.atlas, 3, 'raincoat')?.worn_by, undefined);
  assert.deepEqual(made.atlas.world.changes.map((c) => [nameOf(made.atlas, c.element), c.attribute, c.result]).sort(), [['gloves', 'worn_by', 'none'], ['raincoat', 'worn_by', 'none']]);
  // the next version of the same pages says the same
  const next = issueOf(page, '', { parent: made.atlas, key: made.key });
  assert.deepEqual([next.report.guard, next.atlas.world.scenes.map((s) => s.elements), next.atlas.world.changes], [[], made.atlas.world.scenes.map((s) => s.elements), made.atlas.world.changes]);
});

test("a group's number is kept when the pages give it, and a thing can be pictured (5.1, 5.6)", () => {
  const page = 'EXT. PIER - DAY\n\nSix deckhands wait by the mooring rope. Gulls.\n\nINT. OFFICE - DAY\n\nA photograph of the lighthouse.\n';
  const made = issueOf(page, ['E place p1 "PIER" heads=h1', 'E place p2 "OFFICE" heads=h2', 'E group g1 "deckhands" count=6', 'E group g2 "Gulls" count=9', 'E thing li "the lighthouse"', 'P li at=4 how=pictured'].join('\n'));
  const of = (name: string) => made.atlas.world.elements.find((e) => e.names[0] === name);
  assert.deepEqual([of('deckhands')?.count, of('Gulls')?.count, made.report.guard], [6, undefined, []]);
  assert.deepEqual(made.report.unsure.leftOut.length, 1);
  assert.deepEqual(entry(made.atlas, 2, 'the lighthouse')?.presence, ['pictured']);
  const next = issueOf(page, '', { parent: made.atlas, key: made.key });
  assert.equal(next.atlas.world.elements.find((e) => e.names[0] === 'deckhands')?.count, 6);
});

test('the report names what was renamed, and ages stated in different words', () => {
  const one = issueOf('INT. SHED - DAY\n\nPELL, forty, waits.\n\nPELL\nWell?\n', 'E place p1 "SHED" heads=h1\nF c1 age val="forty" at=2 q="PELL, forty, waits."');
  assert.deepEqual([one.report.unsure.renamed, one.report.unsure.ages], [[], []]);
  const two = issueOf('INT. SHED - DAY\n\nTOBIAS, eight, waits.\n\nTOBIAS\nWell?\n', 'E character c1 was=k1\nF c1 age val="eight" at=2 q="TOBIAS, eight, waits."', { parent: one.atlas, key: one.key });
  assert.deepEqual(two.report.unsure.renamed.map((x) => [x.was, x.now]), [['PELL', 'TOBIAS']]);

  // the writer confirms it, and every later version keeps it (5.1)
  const page = 'INT. SHED - DAY\n\nTOBIAS, eight, waits.\n\nTOBIAS\nWell?\n';
  const answer = 'E character c1 was=k1\nF c1 age val="eight" at=2 q="TOBIAS, eight, waits."';
  const element = two.report.unsure.renamed[0].id;
  const said = issueOf(page, answer, { parent: one.atlas, key: one.key, renamed: [{ element, from: 'PELL', confirmed_by: 'writer' }, { element, from: 'NOBODY', confirmed_by: 'writer' }] });
  const kept = [{ from: 'PELL', atlas: one.atlas.id, atlas_version: '2', confirmed_by: 'writer' }];
  const of = (a: typeof said.atlas) => a.world.elements.find((e) => e.id === element)?.renamed;
  assert.deepEqual([of(said.atlas), said.report.unsure.renamed, said.report.guard], [kept, [], []]);
  assert.ok(said.report.notes.some((n) => n.includes('NOBODY') && n.includes('left out')));
  const three = issueOf(page, '', { parent: said.atlas, key: said.key });
  assert.deepEqual([three.atlas.version, of(three.atlas), three.report.guard], ['3', kept, []]);
  // and an answer that comes after the version was handed out says in which version the name changed
  const late = issueOf(page, '', { parent: two.atlas, key: two.key, renamed: [{ element, from: 'PELL', confirmed_by: 'production', at: { atlas: two.atlas.id, atlas_version: '2' } }] });
  assert.deepEqual(of(late.atlas), [{ ...kept[0], confirmed_by: 'production' }]);
});

test('a draft can have any label of one line', () => {
  const made = (draft: number | string | null) => finish({ script: { title: 'Night Shift', kind: 'short', language: 'en', draft, blocks }, issuer }, [reading]);
  assert.equal(made('Blue revision').atlas.work.script.draft, 'Blue revision');
  assert.equal(made(2).atlas.work.script.draft, '2');
  assert.equal(made(null).atlas.work.script.draft, undefined);
});

test('the example briefs carry the fingerprint of their pages (3.4)', async () => {
  const { pagesHash } = await import('../src/hash.ts');
  const example = (name: string) => JSON.parse(readFileSync(new URL(`../../../examples/${name}`, import.meta.url), 'utf8'));
  const scenes: Array<Array<{ kind: string; text: string }>> = [];
  for (const b of blocks) {
    if (b.kind === 'scene') scenes.push([]);
    scenes[scenes.length - 1]?.push({ kind: blockKindOf(b), text: b.text });
  }
  const ids: string[] = example('night-shift.atlas.json').world.scenes.map((s: { id: string }) => s.id);
  for (const name of ['night-shift.brief.json', 'night-shift.brief.open-call.json']) {
    const brief = example(name);
    assert.equal(brief.pages.hash, pagesHash(brief.scenes.map((scene: string) => ({ scene, blocks: scenes[ids.indexOf(scene)] }))), name);
  }
});
