import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LADDER } from '../src/select.ts';
import type { EarconEvent, Outcome, SuppressedBy } from '../src/types.ts';

/**
 * `types.ts` restates `earcon_event`'s shape and both of its CHECK constraints. Doc 08
 * Invariant C: a value stated in two places is pinned by a test, or it is stated in one
 * place. The migration is read as **text** — no driver, no database running.
 */

const MIGRATION = join(import.meta.dirname, '..', '..', '..', 'db', '001_phase1.up.sql');

function earconBlock(): string {
  const sql = readFileSync(MIGRATION, 'utf8');
  const open = sql.indexOf('create table earcon_event (');
  assert.ok(open >= 0, 'create table earcon_event not found in the migration');
  const close = sql.indexOf('\n);', open);
  assert.ok(close > open, 'unterminated earcon_event block');
  return sql.slice(open, close);
}

/** The quoted values of `<column> text null check (<column> in (...))`. */
function checkValues(column: string): string[] {
  const m = new RegExp(`${column}\\s+text null check \\(${column} in\\s*\\(([^)]*)\\)`).exec(
    earconBlock(),
  );
  assert.ok(m && m[1] !== undefined, `earcon_event.${column} CHECK not found`);
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]!).sort();
}

// Compile-time halves: each list below must name every member of its union, or tsc fails.
type Exhaustive<U, L extends readonly U[]> = [Exclude<U, L[number]>] extends [never] ? true : never;
const OUTCOMES = ['attached', 'approached', 'ignored', 'exited'] as const satisfies readonly Outcome[];
const SUPPRESSED = [
  'cooldown', 'rearm', 'greeted', 'ignored', 'budget', 'quiet_mode',
] as const satisfies readonly SuppressedBy[];
const outcomesExhaustive: Exhaustive<Outcome, typeof OUTCOMES> = true;
const suppressedExhaustive: Exhaustive<SuppressedBy, typeof SUPPRESSED> = true;

test('SuppressedBy is exactly earcon_event.suppressed_by\'s CHECK', () => {
  assert.ok(suppressedExhaustive);
  assert.deepEqual([...SUPPRESSED].sort(), checkValues('suppressed_by'));
});

test('the ladder names every suppression reason exactly once', () => {
  // a reason the schema allows but the ladder never checks is a rule doc 06 specified and
  // nobody built; a reason checked twice is an ordering nobody can explain
  assert.deepEqual([...LADDER].sort(), checkValues('suppressed_by'));
  assert.equal(new Set(LADDER).size, LADDER.length);
});

test('Outcome is exactly earcon_event.outcome\'s CHECK', () => {
  assert.ok(outcomesExhaustive);
  assert.deepEqual([...OUTCOMES].sort(), checkValues('outcome'));
});

test('EarconEvent carries every earcon_event column except the two the caller owns', () => {
  const columns = [...earconBlock().matchAll(/^\s{2}(\w+)\s+(?:bigserial|uuid|timestamptz|real|text)\b/gm)]
    .map((m) => m[1]!)
    .filter((c) => c !== 'id' && c !== 'session_id')
    .sort();
  const sample: Record<keyof EarconEvent, true> = {
    agentId: true, firedAt: true, pContainment: true, sigmaM: true, suppressedBy: true, outcome: true,
  };
  const snake = Object.keys(sample)
    .map((k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`))
    .sort();
  assert.ok(columns.length >= 6, `only parsed ${columns.length} earcon_event columns`);
  assert.deepEqual(snake, columns);
});
