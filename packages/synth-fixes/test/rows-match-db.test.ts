import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  generate,
  standStill,
  straightApproach,
  tangentialPass,
  boundaryLoiter,
  walkAwayAndReturn,
  toSql,
  violation,
  FIX_COLUMNS,
  SESSION_COLUMNS,
  SESSION_UNWRITTEN,
  WALK_MPS,
} from '../src/index.ts';
import { ANCHOR } from './support.ts';

/**
 * FG-17: *writes real `fix` rows with `source = 'synthetic'` — no separate code path.*
 *
 * The rows are checked against `db/001_phase1.up.sql` read as **text**, as
 * `attach-core/test/constants-match-db.test.ts` does for `agent_bubble`. No driver, no
 * running database: the claim is that two source files agree, so the test passes on a
 * laptop with Docker off — which is how this ticket was built. Applying `toSql`'s output to
 * the live PostGIS harness is the next step and is in the README, not asserted here.
 */

const MIGRATION = join(import.meta.dirname, '..', '..', '..', 'db', '001_phase1.up.sql');
const SQL = readFileSync(MIGRATION, 'utf8');

/** Column names of `create table <name> (...)`, in order. */
function columns(table: string): string[] {
  const open = SQL.indexOf(`create table ${table} (`);
  assert.ok(open >= 0, `create table ${table} not found`);
  const close = SQL.indexOf('\n);', open);
  const block = SQL.slice(open, close);
  const out: string[] = [];
  for (const line of block.split('\n').slice(1)) {
    const m = /^\s{2}(\w+)\s+(?:uuid|text|timestamptz|double precision|real|int|bigserial)\b/.exec(line);
    if (m?.[1]) out.push(m[1]);
  }
  return out;
}

test('the parser still reads the migration the way this test assumes', () => {
  assert.ok(columns('fix').length >= 9, `fix: ${columns('fix')}`);
  assert.ok(columns('session').length >= 7, `session: ${columns('session')}`);
});

test('FIX_COLUMNS is every fix column but the bigserial id, in both directions', () => {
  const table = columns('fix').filter((c) => c !== 'id');
  assert.deepEqual([...Object.values(FIX_COLUMNS)].sort(), [...table].sort());
});

test('SESSION_COLUMNS plus the written-off phase-3 columns is every session column', () => {
  const table = columns('session');
  const covered = [...Object.values(SESSION_COLUMNS), ...Object.keys(SESSION_UNWRITTEN)];
  assert.deepEqual([...covered].sort(), [...table].sort());
  for (const [c, why] of Object.entries(SESSION_UNWRITTEN)) assert.ok(why.length > 20, `no reason for ${c}`);
});

test("the CHECK constraints violation() mirrors are still the migration's", () => {
  // if one of these moves, violation() is checking a rule the table no longer has
  for (const check of [
    'check (lat between -90 and 90)',
    'check (lon between -180 and 180)',
    'check (accuracy_m >= 0)',
    'check (speed_mps is null or speed_mps >= 0)',
    "check (source in ('synthetic', 'replay', 'live'))",
    'check (steps_since_prev >= 0)',
  ]) {
    assert.ok(SQL.includes(check), `fix lost: ${check}`);
  }
});

test('every pattern, under every noise option, yields rows the table would accept', () => {
  const paths = [
    standStill({ durationS: 60 }),
    straightApproach(),
    tangentialPass(),
    boundaryLoiter({ radiusM: 8, sigmaM: 2, durationS: 60, wanderM: 2 }),
    walkAwayAndReturn(),
  ];
  for (const path of paths) {
    const r = generate({
      path,
      anchor: ANCHOR,
      seed: 3,
      sigma: [
        [0, 2],
        [20, 12],
      ],
      noise: { correlationS: 10, axisRatio: 2, outlierProb: 0.1 },
      speedNullProb: 0.3,
    });
    for (const f of r.fixes) {
      assert.equal(violation(f), null, `${path.pattern}: ${violation(f)}`);
      assert.equal(f.source, 'synthetic');
    }
    assert.ok(r.fixes.some((f) => f.stepsSincePrev > 0) || path.pattern === 'standing_still');
  }
});

test('violation() catches what the table would reject', () => {
  const ok = generate({ path: standStill({ durationS: 0 }), anchor: ANCHOR, seed: 1, sigma: 1 }).fixes[0]!;
  assert.equal(violation(ok), null);
  assert.match(violation({ ...ok, lat: 91 }) ?? '', /lat/);
  assert.match(violation({ ...ok, accuracyM: -1 }) ?? '', /accuracy/);
  assert.match(violation({ ...ok, speedMps: -0.1 }) ?? '', /speed/);
  assert.match(violation({ ...ok, stepsSincePrev: 1.5 }) ?? '', /steps/);
});

test('toSql writes one session and its fixes, through the pinned column map', () => {
  const r = generate({ path: straightApproach({ fromM: 3, dwellS: 2 }), anchor: ANCHOR, seed: 2, sigma: 2, speedNullProb: 0.5, label: "o'brien" });
  const sql = toSql(r);
  assert.match(sql, /^begin;\n/);
  assert.match(sql, /\ncommit;\n$/);
  assert.ok(sql.includes(`insert into session (id, source, label, started_at)`));
  assert.ok(sql.includes(`insert into fix (${Object.values(FIX_COLUMNS).join(', ')})`));
  assert.ok(sql.includes("'o''brien'"), 'label quote not escaped');
  assert.ok(sql.includes("'2026-01-01T00:00:00.000Z'::timestamptz"));
  assert.equal(sql.match(/^ {2}\(/gm)?.length, r.fixes.length);
  assert.ok(/, null, 'synthetic', /.test(sql), 'a null speed was not written as SQL null');
  // a row from another session is refused rather than silently re-parented
  const stray = { ...r, fixes: [{ ...r.fixes[0]!, sessionId: 'other' }] };
  assert.throws(() => toSql(stray), /belongs to session/);
});

test('WALK_MPS is doc 06 G2’s walking pace', () => {
  // doc 08 Invariant C: the prose number and the constant are pinned together
  const doc06 = readFileSync(join(import.meta.dirname, '..', '..', '..', 'docs', '06-ambient-presence-and-earcons.md'), 'utf8');
  assert.ok(doc06.includes(`${WALK_MPS} m/s walking pace`), 'doc 06 no longer says 1.4 m/s walking pace');
});
