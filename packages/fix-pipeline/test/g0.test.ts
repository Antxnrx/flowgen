import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceM, fromLocal, minRadiusFor, P_FIX_NOISE, V_FIX_MAX, V_STEPLESS_MAX } from '@flowgen/attach-core';
import { DEFAULT_CONFIG, plausible, plausibleAsWritten } from '../src/index.ts';
import type { Anchor } from '../src/index.ts';
import { fixAt, noise, ORIGIN, replay } from './track.ts';

/**
 * G0's done-when: it rejects a teleport and does not reject a sprint. And, because doc 02's
 * `plausible` turned out to reject most of an honest stationary stream, the measurement that
 * justifies not shipping it as written.
 */

const at = (t: number, x: number, y: number, sigmaM: number): Anchor => ({
  t,
  ...fromLocal(ORIGIN, { x, y }),
  sigmaM,
});

test('a 300 m teleport is rejected, and the fix after it is not', () => {
  const g = noise(11);
  const fixes = Array.from({ length: 20 }, (_, i) => fixAt(i * 1000, g() * 2, g() * 2, 2));
  const spike = fixes[10];
  assert.ok(spike);
  fixes[10] = fixAt(spike.t, 300, 0, 2);

  const r = replay(fixes);
  assert.equal(r.rejected.length, 1, `rejected ${r.rejected.length} fixes`);
  assert.equal(r.rejected[0]?.t, 10000);
  assert.equal(r.rejected[0]?.reason, 'impossible');
  assert.equal(r.estimates.length, 19, 'the spike took good fixes down with it');
  for (const e of r.estimates) assert.ok(distanceM(ORIGIN, e) < 15, 'a spike leaked into the position');
});

test('a sprint is not rejected', () => {
  // 8 m/s with a real cadence — a fast human, well above any walk. Noise of sigma = 2 m on
  // every fix, so some fix-to-fix gaps read faster than 10 m/s before the allowance.
  const g = noise(12);
  const fixes = Array.from({ length: 30 }, (_, i) =>
    fixAt(i * 1000, 8 * i + g() * 2, g() * 2, 2, { speedMps: 8, stepsSincePrev: 3 }),
  );
  const r = replay(fixes);
  assert.deepEqual(r.rejected, [], 'G0 rejected a sprinter');

  // and doc 02's form, for contrast: raw gaps of 8 m +- noise cross 10 m/s routinely
  let literal = 0;
  for (let i = 1; i < fixes.length; i++) {
    const [a, b] = [fixes[i - 1]!, fixes[i]!];
    if (!plausibleAsWritten({ ...b, sigmaM: 2 }, { ...a, sigmaM: 2 }, 3)) literal++;
  }
  assert.ok(literal > 0, 'the as-written form should reject some of this sprint');
});

test('stepless motion faster than 3 m/s is rejected; the same motion with steps is not', () => {
  const prev = at(0, 0, 0, 0.5);
  const next = at(1000, 6, 0, 0.5); // 6 m in 1 s, allowance ~2.6 m, ~3.4 m/s left over
  const v = plausible(next, prev, 0, DEFAULT_CONFIG);
  assert.equal(v.ok, false);
  assert.equal(v.reason, 'stepless');
  assert.ok(v.vMps > V_STEPLESS_MAX && v.vMps < V_FIX_MAX);

  assert.equal(plausible(next, prev, 4, DEFAULT_CONFIG).ok, true, 'steps should license it');
});

test('a missing step count disables the stepless rule, not the ceiling', () => {
  // no pedometer is not evidence of standing still, so G0 must not treat it as zero
  const prev = at(0, 0, 0, 0.5);
  assert.equal(plausible(at(1000, 6, 0, 0.5), prev, null, DEFAULT_CONFIG).ok, true);
  const v = plausible(at(1000, 40, 0, 0.5), prev, null, DEFAULT_CONFIG);
  assert.equal(v.ok, false);
  assert.equal(v.reason, 'impossible');
});

test('the allowance is the P_FIX_NOISE quantile of the pair, and nothing else', () => {
  const v = plausible(at(1000, 0, 0, 3), at(0, 0, 0, 4), 0, DEFAULT_CONFIG);
  assert.equal(v.allowanceM, minRadiusFor(P_FIX_NOISE, 5));
});

test('doc 02 G0 as written rejects most of an honest stationary stream — measured', () => {
  // The finding that made G0 a correction rather than a transcription. A user standing
  // still, eight 20-minute tracks per sigma, every consecutive pair judged.
  const rates = [2, 5, 10].map((sigma) => {
    let literal = 0;
    let ours = 0;
    let pairs = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const g = noise(seed);
      let prev: Anchor | null = null;
      for (let i = 0; i < 1200; i++) {
        const a = at(i * 1000, 3 + g() * sigma, g() * sigma, sigma);
        if (prev) {
          pairs++;
          if (!plausibleAsWritten(a, prev, 0)) literal++;
          if (!plausible(a, prev, 0, DEFAULT_CONFIG).ok) ours++;
        }
        prev = a;
      }
    }
    return { sigma, literal: literal / pairs, ours: ours / pairs };
  });

  // 57.2%, 91.7%, 98.0% as written. 0.00%, 0.05%, 0.07% corrected.
  const [two, five, ten] = rates;
  assert.ok(two && five && ten);
  assert.ok(two.literal > 0.5, `sigma 2: as written rejects ${two.literal}`);
  assert.ok(five.literal > 0.9, `sigma 5: as written rejects ${five.literal}`);
  assert.ok(ten.literal > 0.95, `sigma 10: as written rejects ${ten.literal}`);
  for (const r of rates) {
    assert.ok(r.ours <= 1 - P_FIX_NOISE, `sigma ${r.sigma}: corrected rejects ${r.ours}`);
  }
});

test('and what it rejects biases sigma low — the overconfident direction', () => {
  // G0 as written keeps the fixes that happened to land close to their predecessor, so the
  // survivors are a truncated sample. Measured on the scatter they leave behind.
  const sigma = 5;
  const g = noise(1);
  let prev: Anchor | null = null;
  const kept: Anchor[] = [];
  for (let i = 0; i < 1200; i++) {
    const a = at(i * 1000, g() * sigma, g() * sigma, sigma);
    if (plausibleAsWritten(a, prev, 0)) {
      kept.push(a);
      prev = a;
    }
  }
  const c = {
    lat: kept.reduce((s, k) => s + k.lat, 0) / kept.length,
    lon: kept.reduce((s, k) => s + k.lon, 0) / kept.length,
  };
  const ss = kept.reduce((s, k) => s + distanceM(c, k) ** 2, 0);
  const measured = Math.sqrt(ss / kept.length / 2);
  assert.ok(kept.length < 600, `kept ${kept.length} of 1200`);
  assert.ok(measured < 0.8 * sigma, `sigma measured as ${measured.toFixed(2)} of a true ${sigma}`);
});
