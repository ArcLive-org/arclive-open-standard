// The ARCLIVE 0.2.0 fingerprint recipe (SPEC.md 3.4), in JavaScript.
// The same three fingerprints as fingerprint.py, written separately so the two can be compared.
// Run:  node tools/fingerprint.mjs vectors/fingerprint-vectors.in.json
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

const KINDS = ['heading', 'action', 'character', 'parenthetical', 'dialogue', 'transition', 'other'];

export function words(text) {
  const t = text.normalize('NFKC').toLowerCase().normalize('NFKC');
  return t.replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

export function block(kind, text, saltHex) {
  if (!KINDS.includes(kind)) throw new Error('unknown kind: ' + kind);
  return 'hmac-sha256:' + createHmac('sha256', Buffer.from(saltHex, 'hex')).update(kind + '\n' + words(text), 'utf8').digest('hex');
}

export function scene(blockPrints) {
  return 'sha256:' + createHash('sha256').update(blockPrints.join('\n'), 'utf8').digest('hex');
}

export function canonical(value) {
  if (value === null) return 'null';
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) throw new Error('a fraction has no fixed form here; claims and briefs hold whole numbers only');
    return String(value);
  }
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}

// The document as its fingerprint reads it (3.4): no `seal`, `structures` or `detached` at the top, and no
// `extensions` member anywhere. What is added under a label never changes the fingerprint.
const LEFT_OUT_AT_TOP = new Set(['seal', 'structures', 'detached']);
export function withoutLabels(value, top = true) {
  if (Array.isArray(value)) return value.map((v) => withoutLabels(v, false));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) if (k !== 'extensions' && !(top && LEFT_OUT_AT_TOP.has(k))) out[k] = withoutLabels(v, false);
    return out;
  }
  return value;
}

export function document(doc) {
  return 'sha256:' + createHash('sha256').update(canonical(withoutLabels(doc)), 'utf8').digest('hex');
}

const cases = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const out = { salt: cases.salt, blocks: [], scenes: [], documents: [] };
for (const b of cases.blocks) out.blocks.push({ ...b, words: words(b.text), print: block(b.kind, b.text, cases.salt) });
for (const s of cases.scenes) {
  const prints = s.blocks.map((b) => block(b.kind, b.text, cases.salt));
  out.scenes.push({ ...s, block_prints: prints, print: scene(prints) });
}
for (const d of cases.documents) {
  out.documents.push({ ...d, canonical: canonical(withoutLabels(d.doc)), print: document(d.doc) });
}
console.log(JSON.stringify(out, null, 1));
