// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The service, end to end: a real server on a spare port, and a stand-in for the caller's notice address.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';

import { createService, signNotice, type Notice } from './service.ts';

const here = new URL('.', import.meta.url).pathname;
const fountain = readFileSync(here + '../issuer/test/fixtures/night-shift.fountain', 'utf8');
const reading = readFileSync(here + '../issuer/test/fixtures/night-shift.reading.txt', 'utf8');

const keys: Record<string, { account: string; test: boolean; noticeSecret: string }> = {
  live_abc: { account: 'acct-1', test: false, noticeSecret: 'live-secret' },
  test_abc: { account: 'acct-1', test: true, noticeSecret: 'test-secret' },
  live_xyz: { account: 'acct-2', test: false, noticeSecret: 'other-secret' },
};

function start(opts: { failNotices?: boolean } = {}) {
  const notices: Array<{ body: string; signature: string }> = [];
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
    notifyTries: 2,
    waitImpl: async () => undefined,
    fetchImpl: (async (_url: string, init: { body: string; headers: Record<string, string> }) => {
      if (opts.failNotices) return new Response('no', { status: 503 });
      notices.push({ body: init.body, signature: init.headers['arclive-signature'] });
      return new Response('ok');
    }) as unknown as typeof fetch,
  });
  return new Promise<{ base: string; notices: typeof notices; jobs: typeof jobs; reads: () => number; most: () => number; close: () => void }>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve({ base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, notices, jobs, reads: () => readingCalls, most: () => most, close: () => server.close() })),
  );
}

const submit = (base: string, key: string, body: unknown) => fetch(`${base}/v1/jobs`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const job = (extra: Record<string, unknown> = {}) => ({ script: { format: 'fountain', text: fountain, kind: 'short' }, notify: { url: 'https://caller.example/hook' }, ...extra });
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ok(), 'timed out');
};

test('a job: submitted, read, and the Atlas delivered in a signed notice', async () => {
  const s = await start();
  try {
    const r = await submit(s.base, 'live_abc', job());
    assert.equal(r.status, 202);
    const { job: id } = (await r.json()) as { job: string };
    await until(() => s.notices.length === 1);
    const n = JSON.parse(s.notices[0].body) as Notice;
    assert.equal(n.job, id);
    assert.equal(n.status, 'done');
    assert.equal(n.test, false);
    assert.equal(n.atlas?.issuer?.id, 'https://atlas.example');
    assert.equal(n.report?.guard.length, 0);
    assert.deepEqual(n.report?.cost, { input_tokens: 2000, output_tokens: 400 }, 'two readings, each reporting its cost');
    assert.equal(s.most(), 2, 'the two readings run side by side');
    const t = Number(s.notices[0].signature.match(/^t=(\d+)/)?.[1]);
    assert.equal(s.notices[0].signature, signNotice('live-secret', s.notices[0].body, t));
    // the pages are not kept once the job is over
    await until(() => s.jobs.get(id)?.input === null);
    assert.equal(JSON.stringify([...s.jobs.values()]).includes('Rain sheets off the bay doors'), false);
  } finally {
    s.close();
  }
});

test('the next draft with the last Atlas and its key: the same Atlas id, the next version, nothing read', async () => {
  const s = await start();
  try {
    await submit(s.base, 'live_abc', job());
    await until(() => s.notices.length === 1);
    const first = JSON.parse(s.notices[0].body) as Notice;
    await submit(s.base, 'live_abc', job({ parent: first.atlas, key: first.key }));
    await until(() => s.notices.length === 2);
    const next = JSON.parse(s.notices[1].body) as Notice;
    assert.equal(next.atlas?.id, first.atlas?.id);
    assert.equal(next.atlas?.version, '2');
    assert.deepEqual(next.atlas?.world.elements.map((e) => e.id), first.atlas?.world.elements.map((e) => e.id));
    assert.equal(next.report?.read.scenesCarried, 4);
    assert.equal(s.reads(), 2, 'two readings of the first draft, by default, and none of the second');
  } finally {
    s.close();
  }
});

test('a test key: no reading, no cost, the test issuer, and test: true', async () => {
  const s = await start();
  try {
    await submit(s.base, 'test_abc', job());
    await until(() => s.notices.length === 1);
    const n = JSON.parse(s.notices[0].body) as Notice;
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

test('a notice that cannot be delivered: the result is held, fetched once, then gone', async () => {
  const s = await start({ failNotices: true });
  try {
    const { job: id } = (await (await submit(s.base, 'live_abc', job())).json()) as { job: string };
    await until(() => s.jobs.get(id)?.delivery === 'held');
    const get = () => fetch(`${s.base}/v1/jobs/${id}`, { headers: { authorization: 'Bearer live_abc' } });
    const once = (await (await get()).json()) as { result?: Notice; delivery: string };
    assert.equal(once.result?.status, 'done');
    const twice = (await (await get()).json()) as { result?: Notice; delivery: string };
    assert.equal(twice.result, undefined);
    assert.equal(twice.delivery, 'fetched');
    // another account cannot see the job
    assert.equal((await fetch(`${s.base}/v1/jobs/${id}`, { headers: { authorization: 'Bearer live_xyz' } })).status, 404);
  } finally {
    s.close();
  }
});

test('refusals, in plain words', async () => {
  const s = await start();
  try {
    assert.equal((await submit(s.base, 'nope', job())).status, 401);
    assert.equal((await submit(s.base, 'live_abc', job({ notify: { url: 'http://caller.example' } }))).status, 400);
    assert.equal((await submit(s.base, 'live_abc', { ...job(), script: { format: 'fountain', text: 'Just a line.' } })).status, 422);
    await submit(s.base, 'live_abc', job());
    await submit(s.base, 'live_abc', job());
    await until(() => s.notices.length === 2);
    const [a, b] = s.notices.map((n) => JSON.parse(n.body) as Notice);
    const r = await submit(s.base, 'live_abc', job({ parent: a.atlas, key: b.key }));
    assert.equal(r.status, 422);
    assert.match(((await r.json()) as { error: string }).error, /different Atlas/);
  } finally {
    s.close();
  }
});
