#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// Scores an Atlas against a key for the same script (issuer/src/score.ts): found, wrong and twice, by kind, and the
// scenes each found element is placed in.
//
//   arclive-score <atlas.json> <key.json> [--json]
//
// The key is another Atlas (one made by hand and checked, for one) or a key file: { "arclive-key": 1, "elements":
// [ { "kind", "names", "scenes" } ] }. With --json the whole score is printed, with the elements on each side that the
// other lacks.

import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { keyOfAtlas, score, type Key } from '../src/score.ts';

const fail = (why: string): never => {
  process.stderr.write(`arclive-score: ${why}\n`);
  process.exit(2);
};
const { values, positionals } = parseArgs({ allowPositionals: true, options: { json: { type: 'boolean' } } });
const [a, k] = positionals;
if (!a || !k) fail('usage: arclive-score <atlas.json> <key.json> [--json]');
const atlas = JSON.parse(readFileSync(a, 'utf8'));
const raw = JSON.parse(readFileSync(k, 'utf8'));
const truth: Key = raw['arclive-key'] ? raw : raw.world ? keyOfAtlas(raw) : fail(`${k} is neither an Atlas nor a key file`);
const s = score(atlas, truth);
if (values.json) process.stdout.write(JSON.stringify(s, null, 1) + '\n');
else {
  const pct = (n: number, d: number): string => (d ? `${Math.round((100 * n) / d)}%` : '-');
  const line = (label: string, r: { key: number; found: number; wrong: number; twice: number }): string =>
    `${label.padEnd(12)} ${String(r.key).padStart(5)} ${String(r.found).padStart(6)} ${pct(r.found, r.key).padStart(5)} ${String(r.wrong).padStart(6)} ${String(r.twice).padStart(6)}\n`;
  process.stdout.write(`${'kind'.padEnd(12)} ${'key'.padStart(5)} ${'found'.padStart(6)} ${''.padStart(5)} ${'wrong'.padStart(6)} ${'twice'.padStart(6)}\n`);
  for (const [kind, r] of Object.entries(s.byKind).sort()) process.stdout.write(line(kind, r));
  process.stdout.write(line('all', s.elements));
  process.stdout.write(`placements: ${s.placements.found} of the key's ${s.placements.key} found; ${s.placements.onlyInAtlas} only in the Atlas\n`);
  process.stdout.write(`${s.unmatched.length} Atlas elements list nothing in the key (wrong, or missing from the key); --json lists them.\n`);
}
