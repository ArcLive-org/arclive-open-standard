#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The service, started from settings. For a host that wants it as it is; a host with its own key store and its own
// way to reach a model calls createService (service.ts) from its own code instead.
//
//   ARCLIVE_ISSUER_ID, ARCLIVE_ISSUER_NAME, ARCLIVE_ENVOY             the issuer (3.5)
//   ARCLIVE_TEST_ISSUER_ID                                            the issuer for test keys
//   ARCLIVE_KEYS_FILE    a JSON file: { "<key>": { "account": "...", "test": false, "noticeSecret": "whsec_..." } }
//   ARCLIVE_READ_WITH    a command that reads the prompt on standard input and writes the answer on standard output;
//                        it may write {"cost": {...}} as its last line on standard error, and that is reported
//   ARCLIVE_ADDRESS      optional: the service's own address, put in each notice so the caller knows where to fetch
//   PORT                 default 8080

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { signNotice } from './notice.ts';
import { createService, type Caller, type ReadingCost } from './service.ts';

const need = (name: string): string => process.env[name] ?? (console.error(`${name} is not set`), process.exit(1));

const issuerId = need('ARCLIVE_ISSUER_ID');
const host = issuerId.replace(/^https:\/\//, '').replace(/\/+$/, '');
const keys = JSON.parse(readFileSync(need('ARCLIVE_KEYS_FILE'), 'utf8')) as Record<string, Caller>;
for (const [i, c] of Object.values(keys).entries()) {
  try {
    signNotice(c.noticeSecret, 'msg_check', 0, '');
  } catch (e) {
    console.error(`key ${i + 1} in ARCLIVE_KEYS_FILE: ${(e as Error).message}`);
    process.exit(1);
  }
}
const command = need('ARCLIVE_READ_WITH');

const readWith = (prompt: string): Promise<{ text: string; cost?: ReadingCost }> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, { shell: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    child.stderr.setEncoding('utf8').on('data', (d) => (err += d));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`the reading command ended with code ${code}`));
      const last = err.trim().split('\n').pop() ?? '';
      let cost: ReadingCost | undefined;
      try {
        cost = (JSON.parse(last) as { cost?: ReadingCost }).cost;
      } catch {
        cost = undefined;
      }
      resolve({ text: out, ...(cost ? { cost } : {}) });
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(prompt);
  });

const { server } = createService({
  authorize: async (k) => keys[k] ?? null,
  readWith,
  issuer: { id: issuerId, ...(process.env.ARCLIVE_ISSUER_NAME ? { name: process.env.ARCLIVE_ISSUER_NAME } : {}), envoy: process.env.ARCLIVE_ENVOY ?? `envoy:${host}/reading` },
  testIssuer: { id: need('ARCLIVE_TEST_ISSUER_ID'), envoy: `envoy:${host}/test` },
  ...(process.env.ARCLIVE_ADDRESS ? { address: process.env.ARCLIVE_ADDRESS } : {}),
  onDone: (j) => console.log(JSON.stringify({ job: j.id, account: j.account, test: j.test, status: j.status, scenes: j.scenes, cost: j.cost })),
});
server.listen(Number(process.env.PORT ?? 8080), () => console.log(`ARCLIVE issuer service on port ${process.env.PORT ?? 8080}`));
