// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE BASELINE ISSUER AS A WEB SERVICE: a job for each script, and a notice when it is done.
//
// It runs the issuer in ../issuer unchanged, so an Atlas made here and an Atlas made with the command-line tool are
// the same thing. The host supplies three things this file does not choose:
//
//   authorize(key)   who the caller is, whether the key is a test key, and the secret that signs the caller's notices
//   readWith         what turns the reading's prompt into an answer, and what that cost
//   issuer           the issuer's id, name and envoy name (ARCLIVE 0.2.0 draft, 3.5)
//
// WHAT IS KEPT. Nothing is written to disk. A job's pages, parent and key file are held in memory while the job
// runs and dropped when it ends. The result is held in memory for the caller to fetch, for at most `holdMinutes`, and
// then dropped. The caller may drop it sooner. The notice (notice.ts) says only that the result is ready: it never holds
// the Atlas, the key file, a title or a word of the pages.
//
// TEST MODE. A test key runs the job with no reading at all: the Atlas holds what code reads off the pages (the
// people who speak, the places the headings name, who is in each scene). It costs nothing, its issuer id is the
// host's test id, and every notice says `test: true`.

import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import { parseFountain } from '../issuer/src/fountain.ts';
import { parseFdx } from '../issuer/src/fdx.ts';
import { finish, prepare, type AddedName, type ConfirmedName, type Issued, type IssueInput, type Script } from '../issuer/src/issue.ts';
import { SectionReading } from '../issuer/src/sections.ts';
import type { ScriptBlock } from '../issuer/src/blocks.ts';
import { applyLayout, type PdfLayout } from '../issuer/src/layout.ts';
import type { Atlas, Issuer } from '../issuer/src/atlas.ts';
import { documentPrint } from '../issuer/src/hash.ts';
import { newNoticeId, sendNotice, signNotice, type NoticeBody } from './notice.ts';

export interface Caller {
  /** the host's account for the key, for its own records */
  account: string;
  test: boolean;
  /** signs this caller's notices: `whsec_` and 24 to 64 bytes in base64 (notice.ts) */
  noticeSecret: string;
}

export interface ReadingCost {
  /** whatever units the host bills in; reported to the caller as given */
  [unit: string]: number;
}

export interface ServiceOptions {
  authorize: (key: string) => Promise<Caller | null>;
  readWith: (prompt: string, n: number) => Promise<{ text: string; cost?: ReadingCost }>;
  issuer: Issuer;
  /** the issuer used for test keys; its id must differ from `issuer.id` */
  testIssuer: Issuer;
  /** largest request body, in bytes. Default 20 MB. A PDF or Word file is sent as base64, a third larger than the file. */
  maxBody?: number;
  /** turns a PDF or Word file into Fountain. Default: the converter add-on (kit/convert), when it is installed. */
  convert?: Convert;
  /** jobs run at once. Default 2. */
  concurrency?: number;
  /** how long a result is held for the caller to fetch. Default 60. */
  holdMinutes?: number;
  /** how long a finished job's record (status, counts and cost, never the pages) answers a status request. Default 24. */
  recordHours?: number;
  /** the service's own address, such as https://atlas.example. With it, a notice carries the address of its result. */
  address?: string;
  /** the waits between tries of a notice, in seconds. Default 5, 300 and 1800: four tries, all while the result is held. */
  notifyWaits?: readonly number[];
  /** told of each job's end, before its notice goes out, for the host's own cost and usage records */
  onDone?: (job: JobRecord) => void;
  /** time, for tests */
  now?: () => number;
  fetchImpl?: typeof fetch;
  waitImpl?: (ms: number) => Promise<void>;
}

/** What is known about a job. The pages are never in it. */
export interface JobRecord {
  id: string;
  account: string;
  test: boolean;
  status: 'queued' | 'reading' | 'done' | 'failed';
  submitted: string;
  finished?: string;
  /** the notice: still being tried, taken by the caller, or given up on */
  notice?: 'sending' | 'delivered' | 'undelivered';
  /** the result: held for a fetch, or dropped when its time was up or the caller asked */
  held?: 'held' | 'dropped';
  error?: string;
  cost?: ReadingCost;
  scenes?: number;
  /** a PDF or Word script: what it was, and what the converter noticed (about the layout, never the pages' words) */
  converted?: Converted;
}

/** What the converter add-on gives back (kit/convert/src/convert.ts). */
export interface Conversion {
  format: string;
  fountain: string;
  title?: string;
  refused?: string;
  notes?: string[];
  /** a PDF's page labels, revision marks and measured lengths (kit/convert's layout) */
  layout?: PdfLayout;
}
export type Convert = (bytes: Uint8Array, filename: string) => Promise<Conversion>;
export interface Converted {
  from: 'pdf' | 'docx';
  notes: string[];
}

// The converter add-on has its own dependencies, so the core kit installs none: it is loaded by a path held in a
// variable, the first time a job sends a PDF or a Word file, as the run command loads it.
const addOn = '../convert/src/convert.ts';
let converter: Promise<Convert | null> | undefined;
const loadConverter = (): Promise<Convert | null> =>
  (converter ??= import(addOn).then((m: { convert: Convert }) => m.convert, () => null));

interface Job extends JobRecord {
  input: IssueInput | null;
  readings: 1 | 2;
  join: 'union' | 'agreed';
  notify: { url: string };
  secret: string;
  result: Result | null;
  heldUntil?: number;
}

/** What a notice says of a job (notice.ts gives the message around it). Its `type` is `job.done` or `job.failed`. */
export interface JobNotice {
  job: string;
  test: boolean;
  /** where the result is, when the host gave the service's address */
  url?: string;
  /** a job that is done: the Atlas's identifier, its version and its fingerprint (3.4) */
  atlas?: string;
  version?: string;
  fingerprint?: string;
}

/** A job's result, as the caller fetches it. */
export interface Result {
  job: string;
  status: 'done' | 'failed';
  test: boolean;
  atlas?: Atlas;
  /** the writer's key file, as text: private, for the writer and the next issuer only */
  key?: string;
  report?: Issued['report'] & { cost?: ReadingCost };
  /** a PDF or Word script: what it was, and what the converter noticed */
  converted?: Converted;
  error?: string;
}

const KINDS = ['feature', 'short', 'series', 'micro-series', 'episode', 'other'] as const;

class Refused extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

/** A file sent as base64 in `data`. */
function bytesOf(s: Record<string, unknown>, what: string): Uint8Array {
  if (typeof s.data !== 'string' || !s.data || !/^[A-Za-z0-9+/\r\n]+={0,2}\s*$/.test(s.data)) throw new Refused(400, `${what} needs data: the file, in base64`);
  return new Uint8Array(Buffer.from(s.data, 'base64'));
}

/** The earlier names somebody confirmed, out of a request. */
function renamedOf(v: unknown): ConfirmedName[] {
  const text = (x: unknown): x is string => typeof x === 'string' && !!x.trim();
  const ok = (c: ConfirmedName) => text(c?.element) && text(c.from) && ['writer', 'production'].includes(c.confirmed_by) && (c.at === undefined || (text(c.at?.atlas) && text(c.at.atlas_version)));
  if (!Array.isArray(v) || !v.every(ok)) throw new Refused(400, 'renamed needs a list of { element, from, confirmed_by }, where confirmed_by is writer or production, and at { atlas, atlas_version } for an earlier version');
  return v.map((c: ConfirmedName) => ({ element: c.element, from: c.from, confirmed_by: c.confirmed_by, ...(c.at ? { at: { atlas: c.at.atlas, atlas_version: c.at.atlas_version } } : {}) }));
}

/** The names the writer adds, out of a request. */
function addedOf(v: unknown): AddedName[] {
  const kinds = ['character', 'thing', 'clothing', 'group'];
  if (!Array.isArray(v) || v.some((a) => typeof a?.name !== 'string' || !a.name.trim() || !kinds.includes(a.kind))) throw new Refused(400, `added needs a list of { name, kind }, where kind is one of ${kinds.join(', ')}`);
  return v.map((a) => ({ name: a.name, kind: a.kind }));
}

/** The script out of a request. */
async function scriptOf(body: Record<string, unknown>, convert: Convert | undefined): Promise<{ script: Script; converted?: Converted }> {
  const s = body.script as Record<string, unknown> | undefined;
  if (!s || typeof s !== 'object') throw new Refused(400, 'script is required');
  let blocks: ScriptBlock[];
  let title = typeof s.title === 'string' ? s.title : undefined;
  let pagesState: Script['pagesState'] = null;
  let converted: Converted | undefined;
  if (s.format === 'pdf' || s.format === 'docx') {
    // A PDF or a Word file is turned into Fountain by the converter, then read like any Fountain script, so the same
    // page rules apply. A scan, or a file that is not what it was sent as, is refused with the converter's sentence.
    const from = s.format;
    const what = from === 'pdf' ? 'a PDF' : 'a Word file';
    const bytes = bytesOf(s, what);
    const run = convert ?? (await loadConverter());
    if (!run) throw new Refused(501, 'this service does not read PDF or Word files: its converter add-on (kit/convert) is not installed');
    let out: Conversion;
    try {
      out = await run(bytes, `script.${from}`);
    } catch (e) {
      throw new Refused(422, e instanceof Error ? e.message : String(e));
    }
    if (out.format !== from) throw new Refused(422, `the file sent as ${what} is ${out.format === 'fdx' ? 'a Final Draft file' : out.format === 'docx' ? 'a Word file' : out.format === 'pdf' ? 'a PDF' : 'a text file'}; send it with that format`);
    if (out.refused) throw new Refused(422, out.refused);
    const read = parseFountain(out.fountain);
    blocks = read.blocks;
    if (out.layout) {
      // a PDF's printed page labels, revision marks and measured lengths, as the command line takes them
      const laid = applyLayout(blocks, out.layout);
      blocks = laid.blocks;
      pagesState = laid.pagesState;
    }
    title ??= out.title ?? read.meta.title;
    converted = { from, notes: out.notes ?? [] };
  } else if (s.format === 'fountain') {
    if (typeof s.text !== 'string') throw new Refused(400, 'a fountain script needs text');
    const read = parseFountain(s.text);
    blocks = read.blocks;
    title ??= read.meta.title;
  } else if (s.format === 'fdx') {
    // the file's text, or the file itself in base64; either way the kit's own reader keeps the state of its pages
    const text = typeof s.text === 'string' ? s.text : typeof s.data === 'string' ? new TextDecoder().decode(bytesOf(s, 'a Final Draft script')) : null;
    if (text === null) throw new Refused(400, 'a Final Draft script needs text, or data: the file in base64');
    let read;
    try {
      read = parseFdx(text);
    } catch {
      throw new Refused(422, 'that is not a Final Draft file');
    }
    blocks = read.blocks;
    pagesState = read.pagesState;
    title ??= read.meta.title;
  } else if (s.format === 'paragraphs') {
    if (!Array.isArray(s.blocks) || s.blocks.some((b) => typeof b?.text !== 'string' || typeof b?.kind !== 'string')) throw new Refused(400, 'paragraphs need a list of { kind, text }');
    blocks = s.blocks as ScriptBlock[];
  } else throw new Refused(400, 'script.format must be fountain, fdx, pdf, docx or paragraphs');
  if (!blocks.some((b) => b.kind === 'scene')) throw new Refused(422, 'the script has no scene headings');
  const kind = (s.kind ?? 'feature') as Script['kind'];
  if (!KINDS.includes(kind)) throw new Refused(400, `script.kind must be one of ${KINDS.join(', ')}`);
  const script: Script = { title: title ?? 'Untitled', kind, language: typeof s.language === 'string' ? s.language : 'en', draft: typeof s.draft === 'number' ? s.draft : typeof s.draft === 'string' && s.draft.trim() ? s.draft.trim() : null, blocks, ...(pagesState && Object.keys(pagesState).length ? { pagesState } : {}) };
  return { script, ...(converted ? { converted } : {}) };
}

export function createService(o: ServiceOptions): { server: Server; jobs: Map<string, Job> } {
  if (o.testIssuer.id === o.issuer.id) throw new Error('the test issuer needs an id of its own');
  const now = o.now ?? Date.now;
  const fetchImpl = o.fetchImpl ?? fetch;
  const wait = o.waitImpl ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const jobs = new Map<string, Job>();
  const queue: Job[] = [];
  let running = 0;
  const limit = o.concurrency ?? 2;
  const holdMs = (o.holdMinutes ?? 60) * 60_000;
  const waits = (o.notifyWaits ?? [5, 300, 1800]).map((s) => s * 1000);

  const record = (j: Job): JobRecord => {
    const { input: _i, readings: _r, join: _j, notify: _n, secret: _s, result: _x, heldUntil: _h, ...rest } = j;
    return rest;
  };

  /** THE NOTICE, tried while the result is held. One id for every try, so a caller that took it twice can tell. */
  async function deliver(j: Job, result: Result): Promise<void> {
    const notice: NoticeBody<JobNotice> = {
      type: `job.${result.status}`,
      timestamp: j.finished as string,
      data: {
        job: j.id,
        test: j.test,
        ...(o.address ? { url: `${o.address.replace(/\/+$/, '')}/v1/jobs/${j.id}` } : {}),
        ...(result.atlas ? { atlas: result.atlas.id, version: result.atlas.version, fingerprint: documentPrint(result.atlas) } : {}),
      },
    };
    const id = newNoticeId();
    const body = JSON.stringify(notice);
    for (let i = 0; i <= waits.length; i++) {
      const sent = await sendNotice(j.notify.url, j.secret, id, body, { now: now(), fetchImpl });
      if (sent.outcome === 'delivered') {
        j.notice = 'delivered';
        return;
      }
      const pause = Math.max(waits[i] ?? 0, sent.retryAfter ?? 0);
      if (sent.outcome === 'gone' || i === waits.length || now() + pause > (j.heldUntil as number)) break;
      await wait(pause);
    }
    j.notice = 'undelivered';
  }

  async function run(j: Job): Promise<void> {
    const input = j.input as IssueInput;
    let result: Result;
    try {
      j.status = 'reading';
      const prepared = prepare(input);
      const n = prepared.prompt === null || j.test ? 0 : j.readings;
      const answers: string[] = [];
      const cost: ReadingCost = {};
      const ask = async (prompt: string, i: number): Promise<string> => {
        const got = await o.readWith(prompt, i);
        for (const [unit, v] of Object.entries(got.cost ?? {})) cost[unit] = (cost[unit] ?? 0) + v;
        return got.text;
      };
      // a first version of more than 30 scenes is read in sections of about 25, as the kit's run command reads it
      const inSections = !input.parent && prepared.toRead.length > 30;
      // the readings run side by side: each is a chain of its own, and the answers keep the readings' order
      const one = async (i: number): Promise<string> => {
        if (!inSections)
          return ask(prepared.prompt as string, i + 1);
        const s = new SectionReading(input.script.blocks, { title: input.script.title, ...(input.people ? { people: input.people } : {}) }, 25);
        for (let k = 0; k < s.sections.length; k++) s.add(await ask(s.prompt(k), i + 1));
        return s.answer();
      };
      answers.push(...(await Promise.all(Array.from({ length: n }, (_, i) => one(i)))));
      const made = finish(input, answers, j.join);
      if (made.report.guard.length) throw new Error(`the Atlas failed the issuer's own check in ${made.report.guard.length} place(s)`);
      j.cost = cost;
      j.scenes = made.report.read.scenes;
      j.status = 'done';
      result = { job: j.id, status: 'done', test: j.test, atlas: made.atlas, key: made.key, report: { ...made.report, cost }, ...(j.converted ? { converted: j.converted } : {}) };
    } catch (e) {
      j.status = 'failed';
      j.error = e instanceof Error ? e.message : String(e);
      result = { job: j.id, status: 'failed', test: j.test, error: j.error };
    } finally {
      // the pages, the parent and the key file are not kept past the job
      j.input = null;
    }
    j.finished = new Date(now()).toISOString();
    j.result = result;
    j.heldUntil = now() + holdMs;
    j.held = 'held';
    j.notice = 'sending';
    o.onDone?.(record(j));
    // the next job does not wait for this one's notice
    void deliver(j, result);
  }

  function pump(): void {
    while (running < limit && queue.length) {
      const j = queue.shift() as Job;
      running++;
      void run(j).finally(() => {
        running--;
        pump();
      });
    }
  }

  const recordMs = (o.recordHours ?? 24) * 3_600_000;
  function sweep(): void {
    for (const j of jobs.values()) {
      if (j.finished && !j.result && Date.parse(j.finished) + recordMs < now()) {
        jobs.delete(j.id);
        continue;
      }
      if (j.result && j.heldUntil !== undefined && j.heldUntil < now()) {
        j.result = null;
        j.held = 'dropped';
      }
    }
  }

  const readBody = (req: IncomingMessage): Promise<string> =>
    new Promise((resolve, reject) => {
      let size = 0;
      const parts: Buffer[] = [];
      req.on('data', (c: Buffer) => {
        size += c.length;
        if (size > (o.maxBody ?? 20_000_000)) {
          reject(new Refused(413, 'the request is too large'));
          req.destroy();
        } else parts.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
      req.on('error', reject);
    });

  const send = (res: ServerResponse, code: number, body: unknown) => {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  const server = createServer(async (req, res) => {
    try {
      sweep();
      const key = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
      const caller = key ? await o.authorize(key) : null;
      if (!caller) throw new Refused(401, 'a valid key is required');
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'POST' && url.pathname === '/v1/jobs') {
        let body: Record<string, unknown>;
        try {
          body = JSON.parse(await readBody(req)) as Record<string, unknown>;
        } catch (e) {
          if (e instanceof Refused) throw e;
          throw new Refused(400, 'the body is not JSON');
        }
        const notify = body.notify as { url?: unknown } | undefined;
        if (typeof notify?.url !== 'string' || !/^https:\/\//.test(notify.url)) throw new Refused(400, 'notify.url must be an https address');
        signNotice(caller.noticeSecret, 'msg_check', 0, ''); // a host's malformed secret stops the job here, before anything is read
        // two readings unless the caller asks for one; with one, every condition comes back marked to confirm
        const readings = body.readings === 1 ? 1 : 2;
        const join = body.join === 'agreed' ? 'agreed' : 'union';
        const { script, converted } = await scriptOf(body, o.convert);
        const input: IssueInput = {
          script,
          issuer: caller.test ? o.testIssuer : o.issuer,
          parent: (body.parent as Atlas | undefined) ?? null,
          key: typeof body.key === 'string' ? body.key : null,
          ...(Array.isArray(body.people) ? { people: body.people as IssueInput['people'] } : {}),
          ...(Array.isArray(body.rejections) ? { rejections: body.rejections as string[] } : {}),
          ...(body.added !== undefined ? { added: addedOf(body.added) } : {}),
          ...(body.renamed !== undefined ? { renamed: renamedOf(body.renamed) } : {}),
          // a job choice, off by default: an Atlas without quotes (5.2)
          ...(body.quotes === false ? { quotes: false } : {}),
        };
        // a parent and key that do not belong together are refused now, not after the job has queued
        try {
          prepare(input);
        } catch (e) {
          throw new Refused(422, e instanceof Error ? e.message : String(e));
        }
        const j: Job = { id: `job_${randomUUID()}`, account: caller.account, test: caller.test, status: 'queued', submitted: new Date(now()).toISOString(), input, readings, join, notify: { url: notify.url }, secret: caller.noticeSecret, result: null, ...(converted ? { converted } : {}) };
        jobs.set(j.id, j);
        queue.push(j);
        pump();
        return send(res, 202, { job: j.id, status: j.status, test: j.test, ...(converted ? { converted } : {}) });
      }
      const m = url.pathname.match(/^\/v1\/jobs\/(job_[0-9a-f-]+)$/);
      if ((req.method === 'GET' || req.method === 'DELETE') && m) {
        const j = jobs.get(m[1]);
        if (!j || j.account !== caller.account) throw new Refused(404, 'no such job');
        if (req.method === 'DELETE') {
          if (!j.finished) throw new Refused(409, 'the job is not finished');
          if (j.result) {
            j.result = null;
            j.held = 'dropped';
          }
          return send(res, 200, record(j));
        }
        return send(res, 200, { ...record(j), ...(j.result ? { result: j.result } : {}) });
      }
      throw new Refused(404, 'not found');
    } catch (e) {
      if (e instanceof Refused) return send(res, e.code, { error: e.message });
      return send(res, 500, { error: 'the service failed' });
    }
  });
  return { server, jobs };
}
