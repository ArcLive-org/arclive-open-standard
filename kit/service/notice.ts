// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A NOTICE: a small signed message that says something is ready. The receiver then fetches the document with its own
// key, so what it may see is decided at the fetch.
//
// It follows Standard Webhooks 1.0.0 (https://www.standardwebhooks.com), so any library for that standard can check it:
//
//   webhook-id          one id for one event. Every try of the same notice carries the same id.
//   webhook-timestamp   when this try was sent, in seconds since 1970
//   webhook-signature   `v1,` and the base64 HMAC-SHA-256 of `<id>.<timestamp>.<body>`
//
// The secret is `whsec_` and 24 to 64 random bytes in base64, one for each receiver.
//
// Nothing here is part of the ARCLIVE specification. How a document travels is each implementer's choice.

import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

export interface NoticeBody<T = Record<string, unknown>> {
  /** what happened, as `<thing>.<event>` */
  type: string;
  /** when it happened, in ISO 8601 */
  timestamp: string;
  data: T;
}

export const newSecret = (): string => `whsec_${randomBytes(32).toString('base64')}`;
export const newNoticeId = (): string => `msg_${randomUUID()}`;

function keyOf(secret: string): Buffer {
  const m = secret.match(/^whsec_([A-Za-z0-9+/]+={0,2})$/);
  const key = m ? Buffer.from(m[1], 'base64') : null;
  if (!key || key.length < 24 || key.length > 64) throw new Error('a notice secret is whsec_ and 24 to 64 bytes in base64');
  return key;
}

/** The headers for one try of a notice. `seconds` is when this try is sent. */
export function signNotice(secret: string, id: string, seconds: number, body: string): Record<'webhook-id' | 'webhook-timestamp' | 'webhook-signature', string> {
  const signature = createHmac('sha256', keyOf(secret)).update(`${id}.${seconds}.${body}`).digest('base64');
  return { 'webhook-id': id, 'webhook-timestamp': String(seconds), 'webhook-signature': `v1,${signature}` };
}

/** How far a notice's time may be from the receiver's clock. The standard gives no number; this is the kit's. */
export const TOLERANCE_SECONDS = 300;

/** What a receiver does first: the notice, when its signature and its time check, or null. The receiver then keeps the id
 *  and takes a second notice with the same one as the same event. */
export function checkNotice(secret: string, header: (name: string) => string | null | undefined, body: string, now: number = Date.now()): { id: string; notice: NoticeBody } | null {
  const id = header('webhook-id');
  const at = header('webhook-timestamp');
  const signatures = header('webhook-signature');
  if (!id || !at || !signatures || !/^\d{1,12}$/.test(at) || Math.abs(now / 1000 - Number(at)) > TOLERANCE_SECONDS) return null;
  const want = Buffer.from(signNotice(secret, id, Number(at), body)['webhook-signature']);
  // a sender that is changing its secret signs with both, and separates the two with a space
  const ok = signatures.split(' ').some((s) => {
    const got = Buffer.from(s);
    return got.length === want.length && timingSafeEqual(got, want);
  });
  if (!ok) return null;
  try {
    const notice = JSON.parse(body) as NoticeBody;
    return typeof notice?.type === 'string' && notice.data && typeof notice.data === 'object' ? { id, notice } : null;
  } catch {
    return null;
  }
}

export interface Sent {
  /** `gone`: the receiver answered 410 and wants no more. `failed`: try again later. */
  outcome: 'delivered' | 'gone' | 'failed';
  status?: number;
  /** how long the receiver asked the sender to wait, in milliseconds */
  retryAfter?: number;
}

/** ONE TRY. Any 2xx answer is a delivery. A redirect is a failure and is not followed, so a notice goes only to the address
 *  the receiver gave. A receiver that does not answer in `timeout` milliseconds has not taken it. */
export async function sendNotice(url: string, secret: string, id: string, body: string, o: { now?: number; timeout?: number; fetchImpl?: typeof fetch } = {}): Promise<Sent> {
  try {
    const res = await (o.fetchImpl ?? fetch)(url, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/json', ...signNotice(secret, id, Math.floor((o.now ?? Date.now()) / 1000), body) },
      body,
      signal: AbortSignal.timeout(o.timeout ?? 15_000),
    });
    await res.body?.cancel().catch(() => undefined);
    if (res.status >= 200 && res.status < 300) return { outcome: 'delivered', status: res.status };
    if (res.status === 410) return { outcome: 'gone', status: 410 };
    const wait = Number(res.headers.get('retry-after'));
    return { outcome: 'failed', status: res.status, ...(wait > 0 ? { retryAfter: wait * 1000 } : {}) };
  } catch {
    return { outcome: 'failed' };
  }
}
