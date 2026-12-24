// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A notice, checked against the example Standard Webhooks publishes, and refused when anything about it is off.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { checkNotice, newNoticeId, newSecret, signNotice } from './notice.ts';

const body = JSON.stringify({ type: 'atlas.version_created', timestamp: '2026-12-24T09:00:00.000Z', data: { atlas: 'urn:uuid:0', version: '2' } });
const at = Date.parse('2026-12-24T09:00:01.000Z');
const from = (h: Record<string, string>) => (name: string) => h[name];

test('the signature is the one the standard gives for its own example', () => {
  const h = signNotice('whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw', 'msg_p5jXN8AQM9LWM0D4loKWxJek', 1614265330, '{"test": 2432232314}');
  assert.equal(h['webhook-signature'], 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=');
});

test('a good notice is read; a changed one, an old one and one signed with another secret are not', () => {
  const secret = newSecret();
  const id = newNoticeId();
  const h = signNotice(secret, id, Math.floor(at / 1000), body);
  assert.deepEqual(checkNotice(secret, from(h), body, at), { id, notice: JSON.parse(body) });
  assert.equal(checkNotice(secret, from(h), body.replace('"2"', '"3"'), at), null);
  assert.equal(checkNotice(secret, from({ ...h, 'webhook-id': newNoticeId() }), body, at), null);
  assert.equal(checkNotice(secret, from(h), body, at + 301_000), null);
  assert.equal(checkNotice(secret, from(h), body, at - 301_000), null);
  assert.equal(checkNotice(newSecret(), from(h), body, at), null);
  assert.equal(checkNotice(secret, () => null, body, at), null);
});

test('a sender that is changing its secret signs with both', () => {
  const [was, is] = [newSecret(), newSecret()];
  const [a, b] = [was, is].map((s) => signNotice(s, 'msg_1', Math.floor(at / 1000), body));
  const both = { ...a, 'webhook-signature': `${a['webhook-signature']} ${b['webhook-signature']}` };
  assert.ok(checkNotice(was, from(both), body, at));
  assert.ok(checkNotice(is, from(both), body, at));
});

test('a secret of another form is refused', () => {
  for (const s of ['live-secret', 'whsec_c2hvcnQ=', '']) assert.throws(() => signNotice(s, 'msg_1', 0, body), /whsec_/);
});
