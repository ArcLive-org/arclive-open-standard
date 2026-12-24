// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A WORD FILE READ AS A SCREENPLAY, in each of its four shapes. Every file here is built in the test, so the suite
// carries nobody's pages.

import JSZip from 'jszip';
import { describe, it } from 'node:test';

import { expect } from './expect.ts';
import { foldContinueds, kindOfStyle, readDocx } from '../src/docx.ts';
import type { ScriptBlock } from '../src/blocks.ts';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="w14"';

/** a Word file from its pages' XML, and its styles' when it has them */
async function docx(body: string, styles = '', extra: Record<string, string> = {}): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="2160"/></w:sectPr></w:body></w:document>`);
  if (styles) zip.file('word/styles.xml', `<?xml version="1.0"?><w:styles ${W}>${styles}</w:styles>`);
  for (const [k, v] of Object.entries(extra)) zip.file(k, v);
  return zip.generateAsync({ type: 'nodebuffer' });
}

// Word's ids look random; Google's are counted
let seed = 7;
const pid = () => {
  seed = (seed * 48271) % 0x7fffffff;
  return seed.toString(16).toUpperCase().padStart(8, '0');
};

/** a paragraph in a style, with Word's random-looking id */
const P = (style: string, text: string, extra = '') => `<w:p w14:paraId="${pid()}" w14:textId="77777777"><w:pPr><w:pStyle w:val="${style}"/>${extra}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const STYLES = ['Scene Heading', 'Action', 'Character', 'Parenthetical', 'Dialogue', 'Transition']
  .map((name) => `<w:style w:type="paragraph" w:styleId="${name.replace(' ', '')}"><w:name w:val="${name}"/><w:rPr>${/Scene|Character|Transition/.test(name) ? '<w:caps/>' : ''}</w:rPr></w:style>`)
  .join('');

const kinds = (bs: readonly ScriptBlock[]) => bs.map((b) => `${b.kind}: ${b.text}`);

describe('what a screenplay style is called', () => {
  it('reads the names apps give their styles', () => {
    expect(kindOfStyle('Scene Heading')?.kind).toBe('scene');
    expect(kindOfStyle('Slugline')?.kind).toBe('scene');
    expect(kindOfStyle('Screenplay - Character')?.kind).toBe('character');
    expect(kindOfStyle('DIALOGUE')?.kind).toBe('dialogue');
    expect(kindOfStyle('Parenthetical')?.kind).toBe('parenthetical');
    expect(kindOfStyle('Shot')).toEqual({ kind: 'action', as: 'Shot' });
    // Word's own headings are not scene headings
    expect(kindOfStyle('heading 1')).toBeNull();
    expect(kindOfStyle('Normal')).toBeNull();
  });
});

describe('reading a Word screenplay', () => {
  it('a styled one, by its styles: the casing as typed kept, emphasis kept, the title page not a line', async () => {
    const bytes = await docx(
      `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>THE LAST CALL</w:t></w:r></w:p>` +
        `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>Written by</w:t></w:r></w:p>` +
        `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>Ada Brook</w:t></w:r><w:r><w:br w:type="page"/></w:r></w:p>` +
        P('SceneHeading', 'Int. diner - night') +
        `<w:p w14:paraId="${pid()}"><w:pPr><w:pStyle w:val="Action"/></w:pPr><w:r><w:t xml:space="preserve">Rain on the glass. She is </w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>late</w:t></w:r><w:r><w:t>.</w:t></w:r></w:p>` +
        P('Character', 'Mara') +
        P('Parenthetical', '(quietly)') +
        P('Dialogue', 'You came.') +
        P('Transition', 'CUT TO:'),
      STYLES,
    );
    const r = await readDocx(bytes);
    expect(r.shape).toBe('styled');
    expect(kinds(r.blocks)).toEqual([
      'scene: INT. DINER - NIGHT',
      'action: Rain on the glass. She is late.',
      'character: MARA',
      'parenthetical: (quietly)',
      'dialogue: You came.',
      'transition: CUT TO:',
    ]);
    expect(r.blocks[0].typed).toBe('Int. diner - night');
    expect(r.blocks[2].typed).toBe('Mara');
    expect(r.blocks[1].runs?.find((x) => x.italic)?.text).toBe('late');
    expect(r.titlePage.title).toBe('THE LAST CALL');
    expect(r.titlePage.author).toBe('Ada Brook');
    expect(r.titlePage.credit).toBe('Written by');
  });

  it('one laid out by hand, by its margins: indents and tabs as a screenplay sets them', async () => {
    const at = (left: number, text: string, tabs = 0) =>
      `<w:p><w:pPr><w:ind w:left="${left}"/></w:pPr><w:r>${'<w:tab/>'.repeat(tabs)}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
    const speech = (who: string, line: string) => at(0, who, 4) + at(1440, line);
    const body =
      at(0, 'INT. GARAGE - DAY') +
      at(0, 'Oil on the floor. A car on blocks.') +
      speech('JO', 'Hand me the wrench.') +
      speech('SAM', 'Which one?') +
      at(0, 'Jo points without looking.') +
      speech('JO', 'The one in my hand would be nice.') +
      at(0, 'EXT. DRIVEWAY - CONTINUOUS') +
      at(0, 'Sam walks out into the light, still holding it, and stops at the curb for a long while.') +
      speech('SAM', 'Keep it.') +
      speech('JO', 'Thanks.') +
      at(0, 'INT. KITCHEN - LATER') +
      at(0, 'The radio is on. Nobody listens to it, and the coffee has gone cold in both cups.') +
      speech('SAM', 'We should talk.') +
      speech('JO', 'We are talking.') +
      at(0, 'Silence, and then the kettle starts to sing over the both of them.') +
      speech('SAM', 'Fine.') +
      at(0, 'Jo leaves the kitchen without another word, and the door does not close behind her.') +
      speech('JO', 'Goodnight.') +
      at(0, 'Sam sits alone with the radio and the cold coffee until the light goes.');
    const r = await readDocx(await docx(body));
    expect(r.shape).toBe('indented');
    expect(kinds(r.blocks).slice(0, 7)).toEqual([
      'scene: INT. GARAGE - DAY',
      'action: Oil on the floor. A car on blocks.',
      'character: JO',
      'dialogue: Hand me the wrench.',
      'character: SAM',
      'dialogue: Which one?',
      'action: Jo points without looking.',
    ]);
    expect(r.blocks.filter((b) => b.kind === 'character')).toHaveLength(9);
  });

  it('a printed page in Word (a PDF opened in Google Docs): page numbers out, short lines put back in their speech, a glued cue taken out, the app\'s (CONT\'D) off', async () => {
    // Google's way: no styles, a left margin of 0, every printed line a paragraph, a short line right-set by guesswork
    let id = 1;
    const g = (text: string, a: { left?: number; right?: number; jc?: string; before?: number } = {}, runs?: string[]) =>
      `<w:p w14:paraId="${(id++).toString(16).padStart(8, '0').toUpperCase()}"><w:pPr><w:spacing w:before="${a.before ?? 0}" w:after="0"/><w:ind w:left="${a.left ?? 0}" w:right="${a.right ?? 0}"/><w:jc w:val="${a.jc ?? 'left'}"/></w:pPr>` +
      (runs ?? [text]).map((t) => `<w:r><w:rPr><w:rFonts w:ascii="Courier Prime"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`).join('') +
      `</w:p>`;
    const page = (n: number, lines: string) => g(`${n}.`, { jc: 'right', right: 100 }) + lines;
    const cue = (name: string, before = 200) => g(name, { left: 5040, before });
    const scene = (t: string) => g(t, { left: 2160, before: 400 });
    const action = (t: string) => g(t, { left: 2160, before: 200 });
    // dialogue the way Google set it: right-set lines whose right edge is where the line ended
    const said = (t: string) => g(t, { jc: 'right', right: 11280 - 3600 - t.length * 144 });
    const pages = [1, 2, 3, 4].map((p) =>
      page(
        p,
        scene(`INT. ROOM ${p} - NIGHT`) +
          action('The lamp flickers once and then holds, and the room settles around it again.') +
          cue('LENA') +
          said('I heard it too.') +
          action('She waits for an answer that does not come, and the house creaks above her head.') +
          cue('LENA&#160;(CONT&apos;D)') +
          g('Hello?', { left: 5000 }) +
          action('A long silence. Somewhere a door closes, softly, deliberately, and then nothing.', ) +
          g('Footsteps cross the hall and stop just outside the door.', { left: 2160, before: 200 }, ['Footsteps cross the hall and stop just outside the door.', 'OWEN ']) +
          said('It is only me.') +
          cue('LENA') +
          said('Owen?') +
          cue('OWEN') +
          said('Still here.'),
      ),
    );
    const r = await readDocx(await docx(g('By Ada Brook', { jc: 'center' }) + pages.join('')));
    expect(r.shape).toBe('printed');
    expect(r.pageNumbers).toBe(4);
    expect(r.titlePage.author).toBe('Ada Brook');
    expect(r.blocks.some((b) => /^\d+\.$/.test(b.text))).toBe(false);
    const first = kinds(r.blocks).slice(0, 10);
    expect(first).toEqual([
      'scene: INT. ROOM 1 - NIGHT',
      'action: The lamp flickers once and then holds, and the room settles around it again.',
      'character: LENA',
      'dialogue: I heard it too.',
      'action: She waits for an answer that does not come, and the house creaks above her head.',
      'character: LENA',
      'dialogue: Hello?',
      'action: A long silence. Somewhere a door closes, softly, deliberately, and then nothing.',
      'action: Footsteps cross the hall and stop just outside the door.',
      'character: OWEN',
    ]);
    expect(r.continueds).toBe(4);
  });

  it("a treatment: read as Fountain text would be, Word's italics kept", async () => {
    const body = ['The Keeper', 'A Treatment by', 'Ada Brook', 'Iris is a mess: divorced, broke, and *still* funny.']
      .map((t, i) => `<w:p w14:paraId="${pid()}"><w:r>${i === 3 ? '<w:rPr><w:i/></w:rPr>' : ''}<w:t>${t}</w:t></w:r></w:p>`)
      .join('');
    const r = await readDocx(await docx(body));
    expect(r.shape).toBe('plain');
    expect(kinds(r.blocks)).toEqual(['action: The Keeper', 'action: A Treatment by', 'action: Ada Brook', 'action: Iris is a mess: divorced, broke, and still funny.']);
  });

  it("(CONT'D) comes off only where an app sets it: the same person again, in the same scene", () => {
    const b = (kind: ScriptBlock['kind'], text: string): ScriptBlock => ({ kind, text });
    const { blocks, count } = foldContinueds([
      b('scene', 'INT. A - DAY'),
      b('character', "ANA (CONT'D)"),
      b('dialogue', 'One.'),
      b('action', 'She turns.'),
      b('character', "ANA (CONT'D)"),
      b('dialogue', 'Two.'),
      b('character', 'BEN'),
      b('dialogue', 'Three.'),
      b('character', "ANA (CONT'D)"),
      b('dialogue', 'Four.'),
    ]);
    expect(count).toBe(1);
    expect(blocks.filter((x) => x.kind === 'character').map((x) => x.text)).toEqual(["ANA (CONT'D)", 'ANA', 'BEN', "ANA (CONT'D)"]);
  });
});

describe('nothing is added to the words', () => {
  it('a Parenthetical-style paragraph not wholly in parentheses is a line of the speech, as the file has it', async () => {
    const bytes = await docx(
      P('SceneHeading', 'INT. DINER - NIGHT') +
        P('Action', 'Rain on the glass.') +
        P('Character', 'MARA') +
        P('Parenthetical', 'quietly') +
        P('Dialogue', 'You came.') +
        P('Character', 'OTTO') +
        P('Parenthetical', '(laughing) That is so weird.') +
        P('Dialogue', 'Sit.'),
      STYLES,
    );
    const r = await readDocx(bytes);
    expect(kinds(r.blocks)).toEqual([
      'scene: INT. DINER - NIGHT',
      'action: Rain on the glass.',
      'character: MARA',
      'dialogue: quietly',
      'dialogue: You came.',
      'character: OTTO',
      'dialogue: (laughing) That is so weird.',
      'dialogue: Sit.',
    ]);
  });
});

describe('a Fountain script typed into Word, one line a paragraph', () => {
  it('reads its empty paragraphs as the blank lines, so a cue stays above its speech', async () => {
    const lines = ['INT. KITCHEN - NIGHT', '', 'Mara pours two cups.', '', 'MARA', 'Sit down.', '', 'OTTO', '(quietly)', 'I would rather stand.', '', 'He stays where he is.'];
    const body = lines.map((t) => (t ? `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>` : '<w:p/>')).join('');
    const r = await readDocx(await docx(body));
    expect(r.shape).toBe('plain');
    expect(kinds(r.blocks)).toEqual([
      'scene: INT. KITCHEN - NIGHT',
      'action: Mara pours two cups.',
      'character: MARA',
      'dialogue: Sit down.',
      'character: OTTO',
      'parenthetical: (quietly)',
      'dialogue: I would rather stand.',
      'action: He stays where he is.',
    ]);
  });
});
