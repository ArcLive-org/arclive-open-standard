#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// The demands list, as a reading of its own (demands.ts). It never runs with the Atlas reading.
//
//   arclive-demands prepare <script>                                   prints the demands prompt
//   arclive-demands finish  <script> --atlas FILE --answer FILE [--out FILE]
//                                                                      adds the demands to the Atlas, in their namespace
//
// <script> is the same script the Atlas was made from: Fountain (.fountain, .txt) or Final Draft (.fdx).

import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parseFountain } from '../issuer/src/fountain.ts';
import { parseFdx } from '../issuer/src/fdx.ts';
import { addDemands, buildDemandsPrompt } from './demands.ts';

const fail = (why: string): never => {
  process.stderr.write(`arclive-demands: ${why}\n`);
  process.exit(2);
};
const { values, positionals } = parseArgs({ allowPositionals: true, options: { atlas: { type: 'string' }, answer: { type: 'string' }, out: { type: 'string' } } });
const [command, file] = positionals;
if (!command || !file || !['prepare', 'finish'].includes(command)) fail('usage: arclive-demands prepare|finish <script> [--atlas FILE --answer FILE --out FILE]');
const text = readFileSync(file, 'utf8');
const blocks = /\.fdx$/i.test(file) ? parseFdx(text).blocks : parseFountain(text).blocks;

if (command === 'prepare') {
  process.stdout.write(buildDemandsPrompt(blocks));
} else {
  const atlas = JSON.parse(readFileSync(values.atlas ?? fail('--atlas is required'), 'utf8'));
  const answer = readFileSync(values.answer ?? fail('--answer is required'), 'utf8');
  const { atlas: out, added, dropped } = addDemands(atlas, blocks, answer);
  writeFileSync(values.out ?? values.atlas!, JSON.stringify(out, null, 2) + '\n');
  process.stderr.write(`${added} demands added, ${dropped.length} dropped.\n`);
  for (const d of dropped) process.stderr.write(`  dropped: D ${d.line.kind} at=${d.line.at}: ${d.why}\n`);
}
