// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// A SMALL `expect` OVER node:assert, so the converter's cases read the way they were first written, with nothing to
// install. Only the matchers the tests use.

import assert from 'node:assert/strict';

interface Matchers {
  toBe(want: unknown): void;
  toEqual(want: unknown): void;
  toHaveLength(n: number): void;
  toContain(item: unknown): void;
  toMatch(re: RegExp | string): void;
  toBeCloseTo(want: number, digits?: number): void;
  toBeGreaterThan(n: number): void;
  toBeGreaterThanOrEqual(n: number): void;
  toBeLessThan(n: number): void;
  toBeLessThanOrEqual(n: number): void;
  toBeNull(): void;
  toBeUndefined(): void;
  toBeDefined(): void;
  toBeTruthy(): void;
  toBeFalsy(): void;
}

/** undefined fields are not fields, as in the usual `toEqual`; sets and maps are compared as sets and maps */
function clean(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(clean);
  if (v instanceof Set) return new Set([...v].map(clean));
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, clean(x)]));
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = clean(x);
    return out;
  }
  return v;
}

function matchers(got: unknown, negate: boolean): Matchers {
  const check = (pass: boolean, message: string) => {
    if (pass === negate) assert.fail(`${negate ? 'not: ' : ''}${message}`);
  };
  const show = (v: unknown) => {
    try {
      return v instanceof Set ? `Set ${JSON.stringify([...v])}` : JSON.stringify(v);
    } catch {
      return String(v);
    }
  };
  const deepEqual = (a: unknown, b: unknown) => {
    try {
      assert.deepStrictEqual(a, b);
      return true;
    } catch {
      return false;
    }
  };
  return {
    toBe: (want) => check(Object.is(got, want), `expected ${show(got)} to be ${show(want)}`),
    toEqual: (want) => {
      check(deepEqual(clean(got), clean(want)), `expected ${show(got)} to equal ${show(want)}`);
    },
    toHaveLength: (n) => check((got as { length: number }).length === n, `expected length ${(got as { length: number }).length} to be ${n}`),
    toContain: (item) => {
      const pass = typeof got === 'string' ? got.includes(item as string) : (got as unknown[]).some((x) => deepEqual(x, item));
      check(pass, `expected ${show(got)} to contain ${show(item)}`);
    },
    toMatch: (re) => check(typeof re === 'string' ? String(got).includes(re) : re.test(String(got)), `expected ${show(got)} to match ${String(re)}`),
    toBeCloseTo: (want, digits = 2) => check(Math.abs((got as number) - want) < 10 ** -digits / 2, `expected ${show(got)} to be close to ${want}`),
    toBeGreaterThan: (n) => check((got as number) > n, `expected ${show(got)} > ${n}`),
    toBeGreaterThanOrEqual: (n) => check((got as number) >= n, `expected ${show(got)} >= ${n}`),
    toBeLessThan: (n) => check((got as number) < n, `expected ${show(got)} < ${n}`),
    toBeLessThanOrEqual: (n) => check((got as number) <= n, `expected ${show(got)} <= ${n}`),
    toBeNull: () => check(got === null, `expected ${show(got)} to be null`),
    toBeUndefined: () => check(got === undefined, `expected ${show(got)} to be undefined`),
    toBeDefined: () => check(got !== undefined, `expected a value`),
    toBeTruthy: () => check(Boolean(got), `expected ${show(got)} to be truthy`),
    toBeFalsy: () => check(!got, `expected ${show(got)} to be falsy`),
  };
}

export function expect(got: unknown): Matchers & {
  not: Matchers;
  rejects: { toThrow(re?: RegExp): Promise<void> };
} {
  return {
    ...matchers(got, false),
    not: matchers(got, true),
    rejects: {
      async toThrow(re?: RegExp) {
        await assert.rejects(got as Promise<unknown>, (err: unknown) => {
          if (re && !re.test(err instanceof Error ? err.message : String(err))) return false;
          return true;
        });
      },
    },
  };
}
