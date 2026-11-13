import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { containment, P_ATTACH, P_NOTIFY } from '@flowgen/attach-core';
import {
  generate,
  standStill,
  straightApproach,
  tangentialPass,
  boundaryLoiter,
  walkAwayAndReturn,
  durationS,
  truthAt,
  WALK_MPS,
  PATTERNS,
  PATTERN_IDS,
  type Path,
} from '../src/index.ts';
import { ANCHOR } from './support.ts';

/**
 * Each pattern's geometry, read from the ground truth `generate` returns, plus the step
 * counts it writes into `steps_since_prev`. These are the claims a reader of the pattern
 * names would assume; the reducer test is where they meet the state machine.
 */

const run = (path: Path, seed = 1, sigma = 2) => generate({ path, anchor: ANCHOR, seed, sigma });
const totalSteps = (r: ReturnType<typeof run>) => r.fixes.reduce((a, f) => a + f.stepsSincePrev, 0);

test('standing still: one true position, no steps, no true speed', () => {
  const r = run(standStill({ distanceM: 5, bearingDeg: 90, durationS: 300 }));
  assert.equal(r.fixes.length, 301);
  for (const t of r.truth) {
    assert.ok(Math.abs(t.x - 5) < 1e-9 && Math.abs(t.y) < 1e-9);
    assert.equal(t.speedMps, 0);
  }
  assert.equal(totalSteps(r), 0);
  // reported speed is Doppler noise around zero: small, never negative, never the gate
  for (const f of r.fixes) assert.ok(f.speedMps !== null && f.speedMps >= 0 && f.speedMps < 1);
});

test('straight approach: distance never increases, stops where asked, then stands', () => {
  const path = straightApproach({ fromM: 40, stopAtM: 1, dwellS: 60 });
  const r = run(path);
  for (let i = 1; i < r.truth.length; i++) {
    assert.ok(r.truth[i]!.dM <= r.truth[i - 1]!.dM + 1e-9, `moved away at fix ${i}`);
  }
  assert.ok(Math.abs(r.truth.at(-1)!.dM - 1) < 1e-9);
  assert.ok(Math.abs(durationS(path) - (39 / WALK_MPS + 60)) < 1e-9);
  // 39 m at 0.7 m per step: 55 whole steps, and none while standing
  assert.equal(totalSteps(r), Math.floor(39 / 0.7));
  const standing = r.fixes.filter((_, i) => r.truth[i]!.leg === 1);
  assert.ok(standing.length >= 59);
  assert.ok(standing.slice(1).every((f) => f.stepsSincePrev === 0));
  // walking at 1.4 m/s is two steps a second, which is what cadence should read
  const walking = r.fixes.slice(1, 20).map((f) => f.stepsSincePrev);
  assert.ok(walking.every((s) => s === 1 || s === 2 || s === 3), `cadence ${walking}`);
});

test('tangential pass: closest approach is exactly missM, and the walker never stops', () => {
  for (const missM of [0, 3, 7.5]) {
    const path = tangentialPass({ missM, lengthM: 80, headingDeg: 30 });
    // the minimum of the true distance, sampled finely, is the miss distance
    let min = Infinity;
    for (let t = 0; t <= durationS(path); t += 0.01) min = Math.min(min, Math.hypot(truthAt(path, t).x, truthAt(path, t).y));
    assert.ok(Math.abs(min - missM) < 0.01, `miss ${missM}: closest ${min}`);
    const r = run(path);
    // every fix but the arrival is mid-stride
    assert.ok(r.truth.slice(0, -1).every((t) => t.speedMps === WALK_MPS));
    assert.ok(Math.abs(r.truth[0]!.dM - Math.hypot(40, missM)) < 1e-9, 'not centred on the agent');
  }
});

test('boundary loiter: stands where containment is exactly P_ATTACH', () => {
  for (const [R, sigma] of [
    [8, 2],
    [13, 5],
  ] as const) {
    const r = run(boundaryLoiter({ radiusM: R, sigmaM: sigma, durationS: 600 }), 1, sigma);
    const d = r.truth[0]!.dM;
    assert.ok(Math.abs(containment(d, R, sigma) - P_ATTACH) < 1e-6, `R=${R} σ=${sigma}: P=${containment(d, R, sigma)}`);
    assert.ok(r.truth.every((t) => t.dM === d));
    assert.equal(totalSteps(r), 0);
  }
  // doc 02 G3's number for an 8 m agent at σ = 2
  assert.ok(Math.abs(run(boundaryLoiter({ radiusM: 8, sigmaM: 2 })).truth[0]!.dM - 5.12) < 0.005);
  // and any other confidence edge, e.g. the earcon's
  const ear = run(boundaryLoiter({ radiusM: 8, sigmaM: 2, p: P_NOTIFY, durationS: 10 }));
  assert.ok(Math.abs(ear.truth[0]!.dM - 8.53) < 0.005);
});

test('boundary loiter with a shuffle: stays near the edge, and counts steps', () => {
  const still = boundaryLoiter({ radiusM: 8, sigmaM: 2, durationS: 600 });
  const shuffle = boundaryLoiter({ radiusM: 8, sigmaM: 2, durationS: 600, wanderM: 1.5 });
  const r = run(shuffle);
  const c = still.start;
  for (const t of r.truth) assert.ok(Math.hypot(t.x - c.x, t.y - c.y) <= 1.5 + 1e-9);
  assert.ok(totalSteps(r) > 20, `only ${totalSteps(r)} steps — G1 would still freeze this`);
  assert.ok(Math.abs(durationS(shuffle) - 600) < 1e-9, `duration ${durationS(shuffle)}`);
});

test('walk away and return: out to farM, back to nearM, same line both ways', () => {
  const path = walkAwayAndReturn({ nearM: 1, farM: 40, dwellS: 30, pauseS: 15 });
  const r = run(path);
  const ds = r.truth.map((t) => t.dM);
  assert.ok(Math.abs(Math.max(...ds) - 40) < 1e-9);
  assert.ok(Math.abs(ds[0]! - 1) < 1e-9 && Math.abs(ds.at(-1)! - 1) < 1e-9);
  // 39 m out and 39 m back
  assert.equal(totalSteps(r), Math.floor(78 / 0.7));
  assert.deepEqual(
    [...new Set(r.truth.map((t) => t.leg))],
    [0, 1, 2, 3, 4],
  );
});

// ---------------------------------------------------------------------------------------
// Identifiers shared with the field-walk protocol
// ---------------------------------------------------------------------------------------

test('every pattern carries its protocol id and a default variant', () => {
  const cases: [Path, string, string][] = [
    [standStill(), 'standing_still', 'anchor'],
    [straightApproach(), 'straight_approach', 'stop_at_anchor'],
    [tangentialPass(), 'tangential_pass', 'through_centre'],
    [tangentialPass({ missM: 8, variant: 'grazing' }), 'tangential_pass', 'grazing'],
    [boundaryLoiter({ radiusM: 8, sigmaM: 2 }), 'boundary_loiter', 'attach_edge'],
    [boundaryLoiter({ radiusM: 8, sigmaM: 2, p: P_NOTIFY }), 'boundary_loiter', 'earcon_edge'],
    [walkAwayAndReturn(), 'walk_away_return', 'full'],
  ];
  for (const [path, pattern, variant] of cases) {
    assert.equal(path.pattern, pattern);
    assert.equal(path.variant, variant);
  }
  assert.deepEqual(Object.keys(PATTERNS), [...PATTERN_IDS]);
});

test('session.label is the protocol shape: <walk_id>/<pattern>/<variant>/<rep>', () => {
  const r = run(tangentialPass({ missM: 8, variant: 'grazing' }), 17);
  assert.equal(r.session.label, 'synthetic/tangential_pass/grazing/17');
});

const PROTOCOL = join(import.meta.dirname, '..', '..', '..', 'docs', 'protocols', 'field-walk.md');

test(
  'pattern ids match the field-walk protocol, in both directions',
  // FG-31 is unmerged as this lands. The skip lifts itself the moment the file exists,
  // and from then on doc 08 Invariant C holds between the two vocabularies.
  { skip: existsSync(PROTOCOL) ? false : 'docs/protocols/field-walk.md not on this branch yet (FG-31)' },
  () => {
    const md = readFileSync(PROTOCOL, 'utf8');
    // the first table under the heading, and only it — later tables have backticked ids too
    const lines = md.slice(md.indexOf('### Walk patterns')).split('\n');
    const start = lines.findIndex((l) => l.startsWith('|'));
    const end = lines.findIndex((l, i) => i > start && !l.startsWith('|'));
    const table = lines.slice(start, end).join('\n');
    const inDoc = new Set([...table.matchAll(/^\|\s*`(\w+)`\s*\|/gm)].map((m) => m[1]));
    assert.deepEqual([...inDoc].sort(), [...PATTERN_IDS].sort());
  },
);

test('patterns reject nonsense', () => {
  assert.throws(() => straightApproach({ fromM: 5, stopAtM: 10 }), RangeError);
  assert.throws(() => tangentialPass({ speedMps: 0 }), RangeError);
  assert.throws(() => walkAwayAndReturn({ nearM: 10, farM: 5 }), RangeError);
  assert.throws(() => boundaryLoiter({ radiusM: 0, sigmaM: 2 }), RangeError);
  assert.throws(() => standStill({ durationS: -1 }), RangeError);
});
