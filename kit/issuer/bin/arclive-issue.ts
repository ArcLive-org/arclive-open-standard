#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The baseline issuer from the command line.
//
//   arclive-issue prepare  <script> [options]                  prints the reading's prompt
//   arclive-issue finish   <script> --answer FILE [options]    writes the Atlas, the key file and the report
//   arclive-issue run      <script> --read-with "COMMAND" [opts]  both steps; COMMAND gets the prompt on standard input
//                                                                 and writes the answer on standard output
//   arclive-issue count    <script> [options]                  a first Atlas from the count and the rules, with no model
//                                                                 (the count add-on in kit/count)
//   arclive-issue sort     <script> --read-with "COMMAND" [opts]  a first Atlas from the names the count finds, each sorted by
//                                                                 a model (the same add-on)
//
// <script> is a Fountain file (.fountain, .txt), a Final Draft file (.fdx), a PDF (.pdf) or a Word file (.docx) with the
// converter add-on in kit/convert installed, or a JSON list of paragraphs ([{ "kind": "action", "text": "..." }]).

import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { parseFountain } from '../src/fountain.ts';
import { parseFdx } from '../src/fdx.ts';
import { finish, prepare, type Issued, type IssueInput, type Script } from '../src/issue.ts';
import { SectionReading } from '../src/sections.ts';
import type { PagesState, ScriptBlock } from '../src/blocks.ts';
import { applyLayout, type PdfLayout } from '../src/layout.ts';

const HELP = `arclive-issue prepare|finish|run|count|sort <script> [options]

  count makes a first Atlas with no model: the count add-on (kit/count, npm install there) finds the names on the
  pages and joins them by rules. It lists people, places, things, clothing and vehicles, and where their names stand;
  no descriptions, conditions, uses or story order. Its elements are recorded by the envoy .../count-and-rules.

  sort is the step between count and run: the count finds the names, and the model behind --read-with answers one
  short code for each, in several questions. It makes the same sort of list as count, with far fewer mistakes. A first
  version only. Its elements are recorded by the envoy .../sorted-count.

  --title TEXT          the script's title (default: the file's title page, or the file's name when that has none)
  --kind KIND           feature, short, series, micro-series, episode or other (default: feature, whatever the script's length)
  --language TAG        BCP 47 language tag (default: en)
  --draft LABEL         the draft's label, such as 2 or "Blue revision"
  --no-quotes           finish and run: an Atlas without quotes (5.3): each citation carries the span of its words
  --issuer-id URI       the issuer's id: an https address under its own domain, or urn:uuid:... (required)
  --issuer-name TEXT    the issuer's name, for a person to read
  --without-writer      the Atlas is made without the writer taking part (3.5): issuer.with_writer is false
  --envoy NAME          the name the issuer's readings carry (default: envoy:<issuer host>/reading)
  --parent FILE         the Atlas this one starts from
  --key FILE            the writer's key file that came with the parent
  --people FILE         optional: the writer's list of characters, [{ "name": "...", "cues": ["..."] }]
  --made model|person|rules
                        finish and run: what made the reading (3.5). Default model. Say person when a person wrote it.
  --answer FILE         finish: the reading's answer; give it twice to join two readings. With one, every
                        condition is listed in the report for the writer to confirm.
  --join union|agreed   two readings: keep what either found (union) or what both found (agreed). Default union.
  --read-with COMMAND   run and sort: the command that turns the prompt into an answer
  --readings 1|2        run: how many readings to make (default 2). With one, every condition is listed in the
                        report for the writer to confirm; with two, the conditions only one reading found.
  --sections N          run: read the script in sections of about N scenes each, each reading told what the
                        sections before it found; the answers are joined into one. The default for a first version
                        of more than 30 scenes is sections of about 25; --sections 0 reads the script whole. Not with
                        --parent, which reads only the changed scenes.
  --out DIR             where finish and run write their files (default: .)
`;

const fail = (why: string): never => {
  process.stderr.write(`arclive-issue: ${why}\n`);
  process.exit(1);
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    title: { type: 'string' },
    kind: { type: 'string', default: 'feature' },
    language: { type: 'string', default: 'en' },
    draft: { type: 'string' },
    'no-quotes': { type: 'boolean' },
    'issuer-id': { type: 'string' },
    'issuer-name': { type: 'string' },
    'without-writer': { type: 'boolean' },
    envoy: { type: 'string' },
    parent: { type: 'string' },
    key: { type: 'string' },
    people: { type: 'string' },
    made: { type: 'string', default: 'model' },
    answer: { type: 'string', multiple: true },
    join: { type: 'string', default: 'union' },
    'read-with': { type: 'string' },
    readings: { type: 'string', default: '2' },
    sections: { type: 'string' },
    out: { type: 'string', default: '.' },
    help: { type: 'boolean' },
  },
});

const [step, file] = positionals;
if (values.help || !step || !file) {
  process.stdout.write(HELP);
  process.exit(values.help ? 0 : 1);
}

const KINDS = ['feature', 'short', 'series', 'micro-series', 'episode', 'other'] as const;
if (!(KINDS as readonly string[]).includes(values.kind)) fail(`--kind must be one of ${KINDS.join(', ')}`);
if (!['union', 'agreed'].includes(values.join)) fail('--join must be union or agreed');
if (!['model', 'person', 'rules'].includes(values.made)) fail('--made must be model, person or rules');
const issuerId = values['issuer-id'] ?? fail('--issuer-id is required');
if (!/^(https:\/\/|urn:uuid:)/.test(issuerId)) fail('--issuer-id must be an https address or a urn:uuid: identifier');

/** The script, read into paragraphs. */
async function readScript(f: string): Promise<{ blocks: ScriptBlock[]; title?: string; pagesState?: PagesState }> {
  if (/\.(pdf|docx|doc|rtf|celtx|highland)$/i.test(f)) {
    // A PDF or a Word file is turned into Fountain by the converter add-on, which has its own dependencies, so the core
    // kit needs none (kit/convert/README.md). The converter also says, in plain words, why it does not read a .doc, an
    // .rtf, a .celtx or a .highland file. The Fountain is then read here like any Fountain file, so the same page
    // rules apply. Loaded by a path held in a variable, so the core kit's type check does not need the add-on installed.
    const where = '../../convert/src/convert.ts';
    type Conversion = { fountain: string; title?: string; refused?: string; notes?: string[]; layout?: PdfLayout };
    const addOn = (await import(where).catch(() => null)) as { convert(bytes: Uint8Array, filename: string): Promise<Conversion> } | null;
    if (!addOn) return fail('reading a PDF or a Word file needs the converter add-on: run npm install in kit/convert');
    const out = await addOn.convert(new Uint8Array(readFileSync(f)), path.basename(f)).catch((err: Error) => fail(err.message));
    if (out.refused) return fail(`could not read ${path.basename(f)}: ${out.refused}`);
    for (const note of out.notes ?? []) console.error(`Converter: ${note}`);
    const read = parseFountain(out.fountain);
    // the state of a PDF's pages comes from the PDF: its page labels, revision marks and measured lengths, which the
    // converter returns beside the Fountain (src/layout.ts)
    if (out.layout) {
      const laid = applyLayout(read.blocks, out.layout);
      return { blocks: laid.blocks, title: out.title ?? read.meta.title, pagesState: laid.pagesState };
    }
    return { blocks: read.blocks, title: out.title ?? read.meta.title };
  }
  const text = readFileSync(f, 'utf8');
  if (/\.fdx$/i.test(f)) {
    const read = parseFdx(text);
    const asAction = Object.entries(read.readAsAction);
    if (asAction.length) console.error(`Read as action: ${asAction.map(([t, n]) => `${n} ${t}`).join(', ')}.`);
    return { blocks: read.blocks, title: read.meta.title, pagesState: read.pagesState };
  }
  if (/\.json$/i.test(f)) {
    const list = JSON.parse(text) as ScriptBlock[];
    if (!Array.isArray(list) || list.some((b) => typeof b?.text !== 'string' || typeof b?.kind !== 'string')) fail('a JSON script is a list of { "kind", "text" } paragraphs');
    return { blocks: list };
  }
  const read = parseFountain(text);
  return { blocks: read.blocks, title: read.meta.title };
}

const got = await readScript(file);
/** A title with no letter or digit in it ("." on a title page) names nothing, and would name the files ".atlas.json". */
const named = (title?: string): string | undefined => (title && /[\p{L}\p{N}]/u.test(title) ? title.trim() : undefined);
const script: Script = {
  title: named(values.title) ?? named(got.title) ?? path.basename(file).replace(/\.[^.]+$/, ''),
  kind: values.kind as Script['kind'],
  language: values.language,
  draft: values.draft?.trim() || null,
  blocks: got.blocks,
  ...(got.pagesState && Object.keys(got.pagesState).length ? { pagesState: got.pagesState } : {}),
};
const input: IssueInput = {
  script,
  made: { depth: 'states', elements: values.made as 'model' | 'person' | 'rules' },
  ...(values['no-quotes'] ? { quotes: false } : {}),
  issuer: { id: issuerId, ...(values['issuer-name'] ? { name: values['issuer-name'] } : {}), ...(values['without-writer'] ? { with_writer: false as const } : {}), envoy: values.envoy ?? `envoy:${issuerId.replace(/^https:\/\//, '').replace(/^urn:uuid:/, '').replace(/\/+$/, '')}/${step === 'count' ? 'count-and-rules' : step === 'sort' ? 'sorted-count' : 'reading'}` },
  parent: values.parent ? JSON.parse(readFileSync(values.parent, 'utf8')) : null,
  key: values.key ? readFileSync(values.key, 'utf8') : null,
  ...(values.people ? { people: JSON.parse(readFileSync(values.people, 'utf8')) } : {}),
};

/** The answer from the reading command. */
function ask(command: string, prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, { shell: true, stdio: ['pipe', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`the reading command ended with code ${code}`))));
    // a reading command may answer without reading the prompt (an answer written beforehand), and close its input early
    child.stdin.on('error', () => undefined);
    child.stdin.end(prompt);
  });
}

/** POSSIBLY MISSED, where the count add-on is installed (kit/count): what the count reached in three scenes or more
 *  that the Atlas lists under no name. Without the add-on the report has no such list. */
const missedAddOn = '../../count/src/missed.ts';
type MissedAddOn = { possiblyMissed(blocks: readonly ScriptBlock[], atlas: Issued['atlas']): NonNullable<Issued['report']['unsure']['possiblyMissed']> };
const missed = (await import(missedAddOn).catch(() => null)) as MissedAddOn | null;

function write(made: Issued): void {
  mkdirSync(values.out, { recursive: true });
  if (missed && step !== 'count' && step !== 'sort') made.report.unsure.possiblyMissed = missed.possiblyMissed(script.blocks, made.atlas);
  const name = script.title.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Untitled';
  if (made.report.guard.length) {
    writeFileSync(path.join(values.out, `${name}.report.json`), JSON.stringify(made.report, null, 1) + '\n');
    fail(`the Atlas failed its own check in ${made.report.guard.length} place(s), so it was not written. See ${name}.report.json.`);
  }
  writeFileSync(path.join(values.out, `${name}.atlas.json`), JSON.stringify(made.atlas, null, 1) + '\n');
  writeFileSync(path.join(values.out, `${name}.atlas-key.private.json`), made.key, { mode: 0o600 });
  writeFileSync(path.join(values.out, `${name}.report.json`), JSON.stringify(made.report, null, 1) + '\n');
  const r = made.report;
  process.stdout.write(
    `${name}: Atlas ${made.atlas.id} version ${made.atlas.version}\n` +
      `  scenes ${r.read.scenes} (read ${r.read.scenesRead}, carried ${r.read.scenesCarried}); elements ${Object.entries(r.counts.elements).map(([k, n]) => `${k} ${n}`).join(', ')}\n` +
      `  to confirm: ${r.unsure.unconfirmed.length} readings, ${r.unsure.conditions.length} conditions, ${r.unsure.variants.length} variants, ${r.unsure.carried?.length ?? 0} records kept from the version before; conditions with no word: ${r.unsure.unlisted.length}; renamed: ${r.unsure.renamed.length}; lines left out: ${r.unsure.leftOut.length}${r.unsure.possiblyMissed ? `; possibly missed: ${r.unsure.possiblyMissed.length}` : ''}\n` +
      (r.unsure.renamed.length ? `  the reading says these are the same: ${r.unsure.renamed.map((x) => `${x.was} is now ${x.now}`).join('; ')}. A consent follows the record, so check each one\n` : '') +
      `  what is to look at is in ${name}.report.json, under "unsure"\n` +
      `  the key file holds the salt. Keep it private, and give it with the Atlas and the script to the next issuer.\n`,
  );
}

// a refusal from the issuer (a script with no heading, a parent and key that do not belong together) is said plainly
process.on('uncaughtException', (e) => fail(e instanceof Error ? e.message : String(e)));

if (step === 'prepare') {
  const p = prepare(input);
  process.stdout.write(p.prompt === null ? '' : p.prompt + '\n');
  process.stderr.write(p.prompt === null ? 'No scene changed: there is nothing to read. Run finish with no --answer.\n' : `${p.toRead.length} of ${p.scenes} scenes to read.\n`);
} else if (step === 'finish') {
  write(finish(input, (values.answer ?? []).map((f) => readFileSync(f, 'utf8')), values.join as 'union' | 'agreed'));
} else if (step === 'run') {
  const command = values['read-with'] ?? fail('run needs --read-with');
  const p = prepare(input);
  const n = p.prompt === null ? 0 : values.readings === '1' ? 1 : 2;
  // IN SECTIONS BY DEFAULT: a long script read in sections of 20 to 30 scenes, the
  // elements found so far carried forward, finds far more than one reading of the whole
  const size = values.sections !== undefined ? Number(values.sections) : !input.parent && p.toRead.length > 30 ? 25 : 0;
  if (values.sections !== undefined && !(Number.isInteger(size) && size >= 0)) fail('--sections must be a whole number of scenes');
  if (size && input.parent) fail('--sections reads a first version; a later version reads only its changed scenes already');
  const once = async (): Promise<string> => {
    if (!size) return ask(command, p.prompt as string);
    const s = new SectionReading(script.blocks, { title: script.title, ...(input.people ? { people: input.people } : {}) }, size);
    for (let k = 0; k < s.sections.length; k++) s.add(await ask(command, s.prompt(k)));
    return s.answer();
  };
  const answers = await Promise.all(Array.from({ length: n }, once)); // the readings run side by side
  write(finish(input, answers, values.join as 'union' | 'agreed'));
} else if (step === 'count') {
  // AN ATLAS WITH NO MODEL: the count and the rules make the reading, and
  // the issuer's own finish() makes the Atlas from it. The add-on has its own dependency (compromise), so the core kit
  // needs none; it is loaded by a path held in a variable, as the converter is.
  const src = '../../count/src/';
  const addOn = (await import(`${src}reading.ts`).catch(() => null)) as typeof import('../../count/src/reading.ts') | null;
  if (!addOn) fail('count needs the count add-on: run npm install in kit/count');
  let found = addOn!.itemsOf(script.blocks);
  if (input.parent) {
    const { laterDraft } = (await import(`${src}later.ts`)) as typeof import('../../count/src/later.ts');
    const plan = prepare(input);
    found = laterDraft(found, input.parent, plan.toRead, plan.from).found;
  }
  // a speaker with two cues (TOMAS, TOMAS'S VOICE) is one person, unless the writer's own list of people says otherwise
  const people = addOn!.peopleOf(found.items);
  const made = finish({ ...input, ...(input.people?.length ? {} : { people }), made: { depth: 'inventory', elements: 'rules', essential: 'rules' } }, [addOn!.answerOf(found.items, { mentions: new Map(found.mentions.map((m) => [m.id, m] as const)) })]);
  // THE RECORD OF HOW IT WAS READ, in the Atlas itself: an extension block at the top (14), which every Reader may skip
  // and which the document fingerprint leaves out, so it changes no seal
  (made.atlas as { extensions?: Record<string, unknown> }).extensions = {
    'x-arclive-kit': { written_against: { id: made.atlas.id, version: made.atlas.version }, reading: 'count-and-rules', model: 'none', ...addOn!.applied() },
  };
  made.report.notes.unshift('Read by the count and the rules only: no model read the script. The Atlas lists people, places, things, clothing and vehicles, and where their names stand. Its essential tags come from signs on the pages, and a person has not gone through them. It has no descriptions, conditions, uses or story order.');
  write(made);
} else if (step === 'sort') {
  // THE SORTED COUNT: code finds the names, a model gives each a code, and finish() makes the Atlas as it does from any reading
  const command = values['read-with'] ?? fail('sort needs --read-with');
  if (input.parent) fail('sort makes a first version. For a later draft use count, or run, which reads only the scenes that changed');
  const src = '../../count/src/';
  const [sorted, reading] = (await Promise.all([import(`${src}sorted.ts`), import(`${src}reading.ts`)]).catch(() => [null, null])) as [typeof import('../../count/src/sorted.ts') | null, typeof import('../../count/src/reading.ts') | null];
  if (!sorted || !reading) fail('sort needs the count add-on: run npm install in kit/count');
  const list = await sorted!.sortedCount(script.blocks, (question) => ask(command, question));
  const people = reading!.peopleOf(list.items);
  const told = { apart: list.apart, mentions: new Map(list.mentions.map((m) => [m.id, m] as const)) };
  // rules found the names and a model sorted them, so the elements are a mix (3.5); the essential tags are the rules' own
  const made = finish({ ...input, ...(input.people?.length ? {} : { people }), made: { depth: 'inventory', elements: 'mix', essential: 'rules' } }, [reading!.answerOf(list.items, told)]);
  (made.atlas as { extensions?: Record<string, unknown> }).extensions = {
    'x-arclive-kit': { written_against: { id: made.atlas.id, version: made.atlas.version }, reading: 'sorted-count', ...reading!.applied() },
  };
  made.report.notes.unshift(`A sorted count: code found ${list.counts.names} names on the pages, and a model sorted them in ${list.counts.parts} parts. The Atlas lists people, places, things, clothing and vehicles, and where their names stand. Its essential tags come from signs on the pages, and a person has not gone through them. It has no descriptions, conditions, uses or story order.${list.questions.length ? ` The model left ${list.questions.length} pairs open: they may be the same one, and stand as two.` : ''}`);
  write(made);
} else fail(`unknown step "${step}": use prepare, finish, run, count or sort`);
