import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceM, T_STILL } from '@flowgen/attach-core';
import { ingest, initial, tickFor } from '../src/index.ts';
import type { PipelineState } from '../src/index.ts';
import { fixAt, noise, ORIGIN, replay } from './track.ts';

/**
 * G1 — the stationary freeze — and the bookkeeping around it. The end-to-end claim (166 -> 0
 * transitions through `attach-state`) lives in `attach-state/test/reducer.test.ts`, where
 * FG-16's stand-in was; this file localises failures in the pieces.
 */

test('G1: frozen after T_STILL of no steps, and the position is the mean, not a fix', () => {
  const g = noise(31);
  const fixes = Array.from({ length: 60 }, (_, i) => fixAt(i * 1000, 3 + g() * 2, g() * 2, 2));
  const r = replay(fixes);
  const still = r.estimates.map((e) => e.still);
  // the clock starts at the first zero-step fix, so at 1 Hz the fourth fix is frozen
  const firstFrozen = still.indexOf('frozen');
  assert.equal(firstFrozen, T_STILL / 1000);
  assert.ok(still.slice(0, firstFrozen).every((s) => s === 'settling'));
  assert.ok(still.slice(firstFrozen).every((s) => s === 'frozen'));

  // the mean converges on the truth; a latched fix would not
  const truth = fixAt(0, 3, 0, 2);
  const last = r.estimates.at(-1);
  assert.ok(last);
  assert.ok(distanceM(truth, last) < 0.6, `mean is ${distanceM(truth, last).toFixed(2)} m off`);
});

test('G1: the frozen mean beats latching one fix — what "freeze the mean" buys', () => {
  // FG-38's brief: the stand-in latches a single fix, "which is strictly worse". Measured:
  // mean distance from the truth over the frozen stretch, eight seeds.
  let meanErr = 0;
  let latchErr = 0;
  let n = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const g = noise(seed);
    const fixes = Array.from({ length: 300 }, (_, i) => fixAt(i * 1000, 3 + g() * 2, g() * 2, 2));
    const truth = fixAt(0, 3, 0, 2);
    const r = replay(fixes);
    const latched = fixes[0];
    assert.ok(latched);
    for (const e of r.estimates.slice(10)) {
      meanErr += distanceM(truth, e);
      latchErr += distanceM(truth, latched);
      n++;
    }
  }
  assert.ok(meanErr / n < latchErr / n / 3, `mean ${meanErr / n} vs latch ${latchErr / n}`);
});

test('G1: a genuine walk is never frozen, and the position follows it', () => {
  const g = noise(32);
  const fixes = Array.from({ length: 60 }, (_, i) =>
    fixAt(i * 1000, 1.4 * i + g() * 2, g() * 2, 2, { speedMps: 1.4, stepsSincePrev: 2 }),
  );
  const r = replay(fixes);
  assert.equal(r.rejected.length, 0);
  assert.ok(r.estimates.every((e) => e.still === 'moving'));
  // each estimate is its own fix, so the track ends ~83 m out
  const end = r.estimates.at(-1);
  assert.ok(end);
  assert.ok(Math.abs(distanceM(ORIGIN, end) - 1.4 * 59) < 6);
});

test('G1: one step unfreezes; stopping again starts a fresh window', () => {
  const g = noise(33);
  const fixes = [
    ...Array.from({ length: 10 }, (_, i) => fixAt(i * 1000, g(), g(), 1)),
    fixAt(10000, 8, 0, 1, { stepsSincePrev: 3 }), // steps, and a new place 8 m away
    ...Array.from({ length: 10 }, (_, i) => fixAt(11000 + i * 1000, 8 + g(), g(), 1)),
  ];
  const r = replay(fixes);
  assert.equal(r.rejected.length, 0);
  assert.equal(r.estimates[9]?.still, 'frozen');
  assert.equal(r.estimates[10]?.still, 'moving');
  assert.ok(distanceM(fixAt(0, 8, 0, 1), r.estimates[10]!) < 1e-6, 'moving should be the fix itself');
  assert.equal(r.estimates[11]?.still, 'settling');
  const last = r.estimates.at(-1);
  assert.equal(last?.still, 'frozen');
  // the new window does not remember the old place
  assert.ok(distanceM(fixAt(0, 8, 0, 1), last!) < 1.5, 'the old window leaked into the new mean');
});

test('missing step counts: G1 does not engage, and says why', () => {
  // `null` is "no pedometer", not "standing still". Freezing on it would pin a walking user
  // to where they were when the pedometer disappeared.
  const g = noise(34);
  const fixes = Array.from({ length: 30 }, (_, i) =>
    fixAt(i * 1000, 1.4 * i + g(), g(), 1, { stepsSincePrev: null, speedMps: 1.4 }),
  );
  const r = replay(fixes);
  assert.ok(r.estimates.every((e) => e.still === 'unknown'));
  assert.ok(r.estimates.every((e) => e.stepsKnown === false && e.stepsSincePrev === 0));
  assert.ok(r.estimates.every((e) => e.sigmaSource === 'fallback'));
  assert.ok(distanceM(ORIGIN, r.estimates.at(-1)!) > 35, 'the walker was frozen');
});

test('missing step counts in the fix table look like standing still — the hazard', () => {
  // `fix.steps_since_prev` is `not null default 0`. A walk recorded without a pedometer is
  // therefore stored as a walk with zero steps, and replays (FG-20) as a stationary user.
  // This test is the reason the README asks for that column to become nullable.
  const g = noise(35);
  const walk = (steps: number | null) =>
    Array.from({ length: 30 }, (_, i) =>
      fixAt(i * 1000, 1.4 * i + g(), g(), 1, { stepsSincePrev: steps, speedMps: 1.4 }),
    );
  const honest = replay(walk(null)).estimates.at(-1)!;
  const defaulted = replay(walk(0)).estimates.at(-1)!;
  assert.equal(defaulted.still, 'frozen');
  assert.ok(distanceM(ORIGIN, honest) > 35);
  assert.ok(distanceM(ORIGIN, defaulted) < 25, 'a zero-step walk should be dragged back by the mean');
});

test('steps on a fix G0 discarded are carried to the next estimate', () => {
  // G5 needs the steps that walked the user out; a burst of spikes must not eat them
  const fixes = [
    fixAt(0, 0, 0, 1, { stepsSincePrev: 0 }),
    fixAt(1000, 500, 0, 1, { stepsSincePrev: 2 }), // spike, rejected, but 2 real steps
    fixAt(2000, 2.8, 0, 1, { stepsSincePrev: 2 }),
  ];
  const r = replay(fixes);
  assert.equal(r.rejected.length, 1);
  assert.equal(r.estimates[1]?.stepsSincePrev, 4);
  assert.equal(r.estimates[1]?.stepsKnown, true);
});

test('a rejected fix with no step count makes the next estimate\'s count a lower bound', () => {
  const r = replay([
    fixAt(0, 0, 0, 1),
    fixAt(1000, 500, 0, 1, { stepsSincePrev: null }),
    fixAt(2000, 0.5, 0, 1, { stepsSincePrev: 1 }),
  ]);
  assert.equal(r.estimates[1]?.stepsSincePrev, 1);
  assert.equal(r.estimates[1]?.stepsKnown, false);
});

test('tickFor is distance in the agent\'s plane, and passes the rest through', () => {
  const e = replay([fixAt(5000, 3, 4, 2, { speedMps: 0.4, stepsSincePrev: 1 })]).estimates[0]!;
  const tick = tickFor(e, ORIGIN);
  assert.ok(Math.abs(tick.d - 5) < 1e-6);
  assert.equal(tick.t, 5000);
  assert.equal(tick.sigma, 2);
  assert.equal(tick.speed, 0.4);
  assert.equal(tick.stepsSincePrev, 1);
});

test('the state is plain data: a JSON round trip mid-track changes nothing', () => {
  // phase 2 restores this from storage; FG-20 replays through it
  const g = noise(36);
  const fixes = Array.from({ length: 40 }, (_, i) => fixAt(i * 1000, g() * 2, g() * 2, 2));
  const straight = replay(fixes).estimates;

  let state: PipelineState = initial();
  const viaJson = [];
  for (const f of fixes) {
    const r = ingest(JSON.parse(JSON.stringify(state)) as PipelineState, f);
    state = r.state;
    if (r.estimate) viaJson.push(r.estimate);
  }
  assert.deepEqual(viaJson, straight);
});

test('deterministic: the same fixes give the same estimates', () => {
  const g1 = noise(37);
  const g2 = noise(37);
  const a = Array.from({ length: 50 }, (_, i) => fixAt(i * 1000, g1() * 2, g1() * 2, 2));
  const b = Array.from({ length: 50 }, (_, i) => fixAt(i * 1000, g2() * 2, g2() * 2, 2));
  assert.deepEqual(replay(a), replay(b));
});

test('a malformed fix throws rather than producing a position', () => {
  const ok = fixAt(1000, 0, 0, 2);
  const s = ingest(initial(), ok).state;
  assert.throws(() => ingest(s, { ...ok, t: 500 }), /backwards/);
  assert.throws(() => ingest(initial(), { ...ok, t: NaN }), RangeError);
  assert.throws(() => ingest(initial(), { ...ok, lat: 91 }), RangeError);
  assert.throws(() => ingest(initial(), { ...ok, lon: NaN }), RangeError);
  assert.throws(() => ingest(initial(), { ...ok, accuracyM: -1 }), RangeError);
  assert.throws(() => ingest(initial(), { ...ok, speedMps: -1 }), RangeError);
  assert.throws(() => ingest(initial(), { ...ok, stepsSincePrev: 1.5 }), RangeError);
  assert.throws(
    () => ingest(initial(), { ...ok, accuracyConvention: 'ios' as never }),
    /accuracyConvention/,
  );
});
