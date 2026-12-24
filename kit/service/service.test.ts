// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The service, end to end: a real server on a spare port, and a stand-in for the caller's notice address.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';

import { documentPrint } from '../issuer/src/hash.ts';
import { checkNotice, newSecret, type NoticeBody } from './notice.ts';
import { createService, type JobNotice, type JobRecord, type Result } from './service.ts';

const here = new URL('.', import.meta.url).pathname;
const fountain = readFileSync(here + '../issuer/test/fixtures/night-shift.fountain', 'utf8');
const reading = readFileSync(here + '../issuer/test/fixtures/night-shift.reading.txt', 'utf8');

const secret = newSecret();
const keys: Record<string, { account: string; test: boolean; noticeSecret: string }> = {
  live_abc: { account: 'acct-1', test: false, noticeSecret: secret },
  test_abc: { account: 'acct-1', test: true, noticeSecret: newSecret() },
  live_xyz: { account: 'acct-2', test: false, noticeSecret: newSecret() },
};

type Sent = { body: string; headers: Record<string, string>; redirect?: string };
const read = (n: Sent) => JSON.parse(n.body) as NoticeBody<JobNotice>;

function start(opts: { answer?: () => Response } = {}) {
  const notices: Sent[] = [];
  const waited: number[] = [];
  let readingCalls = 0;
  let open = 0;
  let most = 0;
  const { server, jobs } = createService({
    authorize: async (k) => keys[k] ?? null,
    readWith: async () => {
      readingCalls++;
      most = Math.max(most, ++open);
      await new Promise((r) => setTimeout(r, 5));
      open--;
      return { text: reading, cost: { input_tokens: 1000, output_tokens: 200 } };
    },
    issuer: { id: 'https://atlas.example', name: 'Atlas service', envoy: 'envoy:atlas.example/reading' },
    testIssuer: { id: 'https://atlas.example/test', name: 'Atlas service (test)', envoy: 'envoy:atlas.example/test' },
    address: 'https://atlas.example',
    waitImpl: async (ms) => void waited.push(ms),
    fetchImpl: (async (_url: string, init: Sent) => {
      notices.push({ body: init.body, headers: init.headers, redirect: init.redirect });
      return opts.answer?.() ?? new Response('ok');
    }) as unknown as typeof fetch,
  });
  return new Promise<{ base: string; notices: typeof notices; waited: number[]; jobs: typeof jobs; reads: () => number; most: () => number; close: () => void }>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve({ base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, notices, waited, jobs, reads: () => readingCalls, most: () => most, close: () => server.close() })),
  );
}

const submit = (base: string, key: string, body: unknown) => fetch(`${base}/v1/jobs`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const fetched = async (base: string, key: string, id: string) => (await (await fetch(`${base}/v1/jobs/${id}`, { headers: { authorization: `Bearer ${key}` } })).json()) as JobRecord & { result: Result };
const job = (extra: Record<string, unknown> = {}) => ({ script: { format: 'fountain', text: fountain, kind: 'short' }, notify: { url: 'https://caller.example/hook' }, ...extra });
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ok(), 'timed out');
};

test('a job: submitted, read, a small signed notice, and the result fetched with the key', async () => {
  const s = await start();
  try {
    const r = await submit(s.base, 'live_abc', job());
    assert.equal(r.status, 202);
    const { job: id } = (await r.json()) as { job: string };
    await until(() => s.jobs.get(id)?.notice === 'delivered');
    assert.equal(s.notices.length, 1);
    const { result, ...record } = await fetched(s.base, 'live_abc', id);
    assert.equal(record.held, 'held');
    assert.equal(result.atlas?.issuer?.id, 'https://atlas.example');
    assert.equal(result.report?.guard.length, 0);
    assert.deepEqual(result.report?.cost, { input_tokens: 2000, output_tokens: 400 }, 'two readings, each reporting its cost');
    assert.equal(s.most(), 2, 'the two readings run side by side');
    // the notice names the version and where to fetch it, and nothing of the script
    const [sent] = s.notices;
    const n = read(sent);
    assert.equal(n.type, 'job.done');
    assert.equal(n.timestamp, record.finished);
    assert.deepEqual(n.data, { job: id, test: false, url: `https://atlas.example/v1/jobs/${id}`, atlas: result.atlas?.id, version: '1', fingerprint: documentPrint(result.atlas) });
    assert.equal(sent.redirect, 'manual', 'a redirect is not followed');
    assert.ok(checkNotice(secret, (h) => sent.headers[h], sent.body), 'the caller can check it');
    // the pages are not kept once the job is over
    assert.equal(s.jobs.get(id)?.input, null);
    assert.equal(JSON.stringify([...s.jobs.values()].map((j) => ({ ...j, result: null }))).includes('Rain sheets off the bay doors'), false);
  } finally {
    s.close();
  }
});

test('the next draft with the last Atlas, its key and a name the writer added: the same Atlas id, nothing read', async () => {
  const s = await start();
  try {
    const one = (await (await submit(s.base, 'live_abc', job())).json()) as { job: string };
    await until(() => s.notices.length === 1);
    const first = (await fetched(s.base, 'live_abc', one.job)).result;
    const two = (await (await submit(s.base, 'live_abc', job({ parent: first.atlas, key: first.key, added: [{ name: 'stretcher', kind: 'thing' }] }))).json()) as { job: string };
    await until(() => s.notices.length === 2);
    const next = (await fetched(s.base, 'live_abc', two.job)).result;
    assert.equal(next.atlas?.id, first.atlas?.id);
    assert.equal(next.atlas?.version, '2');
    const was = first.atlas?.world.elements.map((e) => e.id) ?? [];
    assert.deepEqual(next.atlas?.world.elements.map((e) => e.id).filter((id) => was.includes(id)), was);
    assert.deepEqual(next.atlas?.world.elements.filter((e) => !was.includes(e.id)).map((e) => [e.names[0], e.by]), [['stretcher', 'writer']]);
    assert.equal(next.report?.read.scenesCarried, 4);
    assert.equal(s.reads(), 2, 'two readings of the first draft, by default, and none of the second');
  } finally {
    s.close();
  }
});

test('a test key: no reading, no cost, the test issuer, and test: true', async () => {
  const s = await start();
  try {
    const { job: id } = (await (await submit(s.base, 'test_abc', job())).json()) as { job: string };
    await until(() => s.notices.length === 1);
    assert.equal(read(s.notices[0]).data.test, true);
    const n = (await fetched(s.base, 'test_abc', id)).result;
    assert.equal(n.test, true);
    assert.equal(n.atlas?.issuer?.id, 'https://atlas.example/test');
    assert.deepEqual(n.report?.cost, {});
    assert.equal(s.reads(), 0);
    // what code reads off the pages is there: the two who speak, and the places the headings name
    assert.equal(n.report?.counts.elements.character, 2);
    assert.equal(n.report?.counts.elements.place, 3);
  } finally {
    s.close();
  }
});

test('a notice nobody takes: tried four times with one id, and the result still waits', async () => {
  const s = await start({ answer: () => new Response('no', { status: 503 }) });
  try {
    const { job: id } = (await (await submit(s.base, 'live_abc', job())).json()) as { job: string };
    await until(() => s.jobs.get(id)?.notice === 'undelivered');
    assert.deepEqual(s.waited, [5_000, 300_000, 1_800_000]);
    assert.equal(s.notices.length, 4);
    assert.equal(new Set(s.notices.map((n) => n.headers['webhook-id'])).size, 1);
    assert.equal((await fetched(s.base, 'live_abc', id)).result.status, 'done');
    // it can be fetched again, until its time is up or the caller drops it
    assert.equal((await fetched(s.base, 'live_abc', id)).result.status, 'done');
    // another account can neither see the job nor drop its result
    for (const method of ['GET', 'DELETE']) assert.equal((await fetch(`${s.base}/v1/jobs/${id}`, { method, headers: { authorization: 'Bearer live_xyz' } })).status, 404);
    await fetch(`${s.base}/v1/jobs/${id}`, { method: 'DELETE', headers: { authorization: 'Bearer live_abc' } });
    const after = await fetched(s.base, 'live_abc', id);
    assert.equal(after.result, undefined);
    assert.equal(after.held, 'dropped');
  } finally {
    s.close();
  }
});

test('410 stops the notices, a redirect counts as a failure, and a receiver may ask for a longer wait', async () => {
  for (const [answer, waited] of [
    [() => new Response(null, { status: 410 }), []],
    [() => new Response(null, { status: 302, headers: { location: 'https://elsewhere.example' } }), [5_000, 300_000, 1_800_000]],
    [() => new Response(null, { status: 429, headers: { 'retry-after': '60' } }), [60_000, 300_000, 1_800_000]],
  ] as Array<[() => Response, number[]]>) {
    const s = await start({ answer });
    try {
      const { job: id } = (await (await submit(s.base, 'live_abc', job())).json()) as { job: string };
      await until(() => s.jobs.get(id)?.notice === 'undelivered');
      assert.deepEqual(s.waited, waited);
    } finally {
      s.close();
    }
  }
});

test('refusals, in plain words', async () => {
  const s = await start();
  try {
    assert.equal((await submit(s.base, 'nope', job())).status, 401);
    assert.equal((await submit(s.base, 'live_abc', job({ notify: { url: 'http://caller.example' } }))).status, 400);
    assert.equal((await submit(s.base, 'live_abc', { ...job(), script: { format: 'fountain', text: 'Just a line.' } })).status, 422);
    assert.equal((await submit(s.base, 'live_abc', job({ added: [{ name: 'stretcher', kind: 'furniture' }] }))).status, 400);
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) ids.push(((await (await submit(s.base, 'live_abc', job())).json()) as { job: string }).job);
    await until(() => s.notices.length === 2);
    const [a, b] = await Promise.all(ids.map(async (id) => (await fetched(s.base, 'live_abc', id)).result));
    const r = await submit(s.base, 'live_abc', job({ parent: a.atlas, key: b.key }));
    assert.equal(r.status, 422);
    assert.match(((await r.json()) as { error: string }).error, /different Atlas/);
  } finally {
    s.close();
  }
});
