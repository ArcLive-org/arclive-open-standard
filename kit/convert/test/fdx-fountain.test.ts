// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A Final Draft file through the converter: the kit's own reader (kit/issuer/src/fdx.ts), then Fountain text. Pinned
// on small invented documents: what a writer would miss if it were lost (scene numbers, an omitted scene, forcing,
// the dual-dialogue caret, script notes, emphasis, the title page), and that the Fountain reads back, through the
// kit's own Fountain reader, as the same paragraphs with the same fingerprints.

import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { convert } from '../src/convert.ts';
import { parseFdx } from '../../issuer/src/fdx.ts';
import { parseFountain as kitFountain } from '../../issuer/src/fountain.ts';
import { blockKindOf, blockPrint } from '../../issuer/src/hash.ts';
import type { ScriptBlock } from '../../issuer/src/blocks.ts';

const bytes = (s: string) => new TextEncoder().encode(s);
const doc = (inner: string, title = '') =>
  `<?xml version="1.0" encoding="UTF-8"?><FinalDraft DocumentType="Script" Version="5"><Content>${inner}</Content>${title}</FinalDraft>`;
const fountainOf = async (xml: string) => (await convert(bytes(xml), 'script.fdx')).fountain;

const FIXTURE = doc(
  `<Paragraph Number="7" Type="Scene Heading"><SceneProperties Length="1" Page="3"/><Text>Int. kitchen - night</Text></Paragraph>
  <Paragraph Type="Action"><Text>She ties her </Text><Text AdornmentStyle="-1">apron</Text><Text> and </Text><Text Style="Bold">waits</Text><Text>.</Text></Paragraph>
  <Paragraph Type="Character"><Text>Aunt Mara</Text></Paragraph>
  <Paragraph Type="Parenthetical"><Text>(quietly)</Text></Paragraph>
  <Paragraph Type="Dialogue"><Text>Sit </Text><Text Style="Underline">down</Text><Text>.</Text><ScriptNote ID="1"><Paragraph><Text>Softer here?</Text></Paragraph></ScriptNote></Paragraph>
  <Paragraph Type="Scene Heading"><Text>the kettle boils</Text></Paragraph>
  <Paragraph Type="Action"><Text>Steam.</Text></Paragraph>
  <Paragraph Type="General">
    <DualDialogue>
      <Paragraph Type="Character"><Text>Otto</Text></Paragraph>
      <Paragraph Type="Dialogue"><Text>Yes!</Text></Paragraph>
      <Paragraph Type="Character"><Text>Iris</Text></Paragraph>
      <Paragraph Type="Dialogue"><Text>No!</Text></Paragraph>
    </DualDialogue>
  </Paragraph>
  <Paragraph Number="13" Type="Scene Heading"><Text>OMITTED</Text></Paragraph>
  <Paragraph Number="14" Type="Scene Heading"><Text>EXT. GARDEN - DAY</Text></Paragraph>
  <Paragraph Type="Transition"><Text>Fade out.</Text></Paragraph>`,
  `<TitlePage><Content>
    <Paragraph><Text>Salt and Iron</Text></Paragraph>
    <Paragraph><Text>Written by</Text></Paragraph>
    <Paragraph><Text>Ada Vance</Text></Paragraph>
    <Paragraph><Text>ada@example.com</Text></Paragraph>
  </Content></TitlePage>`,
);

describe('a Final Draft file, as Fountain', () => {
  it('writes every paragraph in Fountain\'s own marks', async () => {
    expect((await fountainOf(FIXTURE)).split('\n')).toEqual([
      'INT. KITCHEN - NIGHT #7#',
      '',
      'She ties her *apron* and **waits**.',
      '',
      'AUNT MARA',
      '(quietly)',
      'Sit _down_.',
      '[[Softer here?]]',
      '',
      '.THE KETTLE BOILS',
      '',
      'Steam.',
      '',
      'OTTO',
      'Yes!',
      '',
      'IRIS ^',
      'No!',
      '',
      '.13 OMITTED 13',
      '',
      'EXT. GARDEN - DAY #14#',
      '',
      '> FADE OUT.',
      '',
    ]);
  });

  it('reads the title page: the title, the credit, the author and the rest', async () => {
    const out = await convert(bytes(FIXTURE), 'script.fdx');
    expect(out.title).toBe('Salt and Iron');
    expect(out.titlePage).toEqual({ credit: 'Written by', author: 'Ada Vance', extras: ['ada@example.com'] });
  });

  it('reads back through the kit\'s Fountain reader as the same paragraphs, fingerprints and scene numbers', async () => {
    const direct = parseFdx(FIXTURE).blocks;
    const back = kitFountain(await fountainOf(FIXTURE)).blocks;
    const salt = 'cd'.repeat(32);
    const prints = (bs: ScriptBlock[]) => bs.map((b) => `${b.kind}|${blockPrint(blockKindOf(b), b.text, salt)}`);
    expect(prints(back)).toEqual(prints(direct));
    const scenes = (bs: ScriptBlock[]) => bs.filter((b) => b.kind === 'scene').map((b) => [b.number ?? null, b.omitted ?? null]);
    expect(scenes(back)).toEqual(scenes(direct));
    expect(scenes(back)).toEqual([['7', null], [null, null], ['13', true], ['14', null]]);
  });

  it('writes a Parenthetical without parentheses as a line of the speech, adding nothing', async () => {
    const xml = doc('<Paragraph Type="Character"><Text>MARA</Text></Paragraph><Paragraph Type="Parenthetical"><Text>beat</Text></Paragraph><Paragraph Type="Dialogue"><Text>Fine.</Text></Paragraph>');
    expect(await fountainOf(xml)).toBe('MARA\nbeat\nFine.\n');
  });

  it('forces an action line that would read as a heading, a transition or a mark', async () => {
    const lines = ['INT. is painted on the door.', 'BACK TO:', '.45 caliber, loaded.', '= in the margin', '#3 on the board.'];
    const xml = doc(lines.map((t) => `<Paragraph Type="Action"><Text>${t}</Text></Paragraph>`).join(''));
    const back = kitFountain(await fountainOf(xml));
    expect(back.blocks.map((b) => [b.kind, b.text])).toEqual(lines.map((t) => ['action', t]));
    expect(back.asides).toEqual([]);
  });

  it('refuses a file that is not Final Draft, in a plain sentence', async () => {
    const out = await convert(bytes('<?xml version="1.0"?><html></html>'), 'script.fdx');
    expect(out.fountain).toBe('');
    expect(out.refused).toMatch(/not a Final Draft file/);
  });
});
