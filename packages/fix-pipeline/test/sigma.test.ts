import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  minRadiusFor,
  N_SCATTER_MIN,
  P_ACCURACY_ANDROID,
  P_ACCURACY_W3C,
  SIGMA_FALLBACK_DIV,
} from '@flowgen/attach-core';
import { accuracyDivisor, DEFAULT_CONFIG, sigmaFromAccuracy } from '../src/index.ts';
import { fixAt, noise, replay } from './track.ts';

/**
 * Sigma from scatter where there is scatter, from the normalised fallback where there is
 * not, and the convention recorded either way. FG-38 §Done-when, third bullet.
 */

test('SIGMA_FALLBACK_DIV is the 95% Rayleigh quantile, rounded — Invariant C', () => {
  // 2.45 is stated in constants.ts, in agent_bubble, and in doc 02; 0.95 is what it means.
  // This pins the meaning to the number, so neither can move alone.
  const exact = minRadiusFor(P_ACCURACY_W3C, 1);
  assert.ok(Math.abs(exact - 2.4477) < 1e-4, `the 95% quantile is ${exact}`);
  assert.equal(Math.round(exact * 100) / 100, SIGMA_FALLBACK_DIV);
});

test('the two platform conventions differ by the ~1.6x doc 02 warns about', () => {
  const w3c = accuracyDivisor('w3c', SIGMA_FALLBACK_DIV);
  const android = accuracyDivisor('android', SIGMA_FALLBACK_DIV);
  assert.equal(android, minRadiusFor(P_ACCURACY_ANDROID, 1));
  assert.ok(Math.abs(android - 1.5096) < 1e-4, `android divisor ${android}`);
  assert.ok(Math.abs(w3c / android - 1.62) < 0.01, `ratio ${w3c / android}`);
  assert.equal(accuracyDivisor('sigma', SIGMA_FALLBACK_DIV), 1);

  // the same 10 m, read three ways
  assert.ok(Math.abs(sigmaFromAccuracy(10, 'w3c', SIGMA_FALLBACK_DIV) - 4.08) < 0.01);
  assert.ok(Math.abs(sigmaFromAccuracy(10, 'android', SIGMA_FALLBACK_DIV) - 6.62) < 0.01);
  assert.equal(sigmaFromAccuracy(10, 'sigma', SIGMA_FALLBACK_DIV), 10);
});

test('the W3C divisor is the config value, so a calibration can move it', () => {
  assert.equal(accuracyDivisor('w3c', 3), 3);
  const r = replay([fixAt(0, 0, 0, 2)], { ...DEFAULT_CONFIG, sigmaFallbackDiv: 4.9 });
  assert.equal(r.estimates[0]?.sigmaM, 1); // accuracy 4.9 m / 4.9
});

test('every estimate records the convention its fallback came from', () => {
  const r = replay([
    fixAt(0, 0, 0, 2),
    fixAt(1000, 0, 0, 2, { accuracyM: 5, accuracyConvention: 'android' }),
    fixAt(2000, 0, 0, 2, { accuracyM: 5, accuracyConvention: 'sigma' }),
  ]);
  assert.deepEqual(
    r.estimates.map((e) => e.accuracyConvention),
    ['w3c', 'android', 'sigma'],
  );
  assert.deepEqual(
    r.estimates.map((e) => e.sigmaSource),
    ['fallback', 'fallback', 'fallback'],
  );
});

test('sigma is the fallback until N_SCATTER_MIN stationary fixes, then the scatter', () => {
  // the platform claims sigma = 6 m; the truth is 2 m. The scatter should overrule it.
  const g = noise(21);
  const fixes = Array.from({ length: 40 }, (_, i) =>
    fixAt(i * 1000, g() * 2, g() * 2, 6, { stepsSincePrev: 0 }),
  );
  const r = replay(fixes);
  const firstMeasured = r.estimates.findIndex((e) => e.sigmaSource === 'scatter');
  assert.equal(firstMeasured, N_SCATTER_MIN - 1, 'scatter used before eight fixes, or not at all');
  for (const e of r.estimates.slice(0, firstMeasured)) {
    assert.equal(e.sigmaSource, 'fallback');
    assert.ok(Math.abs(e.sigmaM - 6) < 1e-9);
  }
  const last = r.estimates.at(-1);
  assert.ok(last);
  assert.equal(last.sigmaSource, 'scatter');
  assert.equal(last.nScatter, 40);
  assert.ok(Math.abs(last.sigmaM - 2) < 0.5, `scatter sigma ${last.sigmaM}`);
});

test('the scatter sigma is doc 02 sigmaFrom exactly, over a long window', () => {
  // sqrt(ss / n / 2) against a 20-minute stationary track of known sigma, eight seeds
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const g = noise(seed);
    const fixes = Array.from({ length: 1200 }, (_, i) => fixAt(i * 1000, g() * 2, g() * 2, 2));
    const last = replay(fixes).estimates.at(-1);
    assert.ok(last);
    assert.ok(Math.abs(last.sigmaM - 2) < 0.1, `seed ${seed}: sigma ${last.sigmaM.toFixed(3)}`);
  }
});

test('walking discards the scatter: sigma returns to the fallback', () => {
  const g = noise(22);
  const still = Array.from({ length: 20 }, (_, i) => fixAt(i * 1000, g() * 2, g() * 2, 3));
  const walk = Array.from({ length: 5 }, (_, i) =>
    fixAt(20000 + i * 1000, 1.4 * i, 0, 3, { stepsSincePrev: 2, speedMps: 1.4 }),
  );
  const r = replay([...still, ...walk]);
  assert.equal(r.estimates[19]?.sigmaSource, 'scatter');
  for (const e of r.estimates.slice(20)) {
    assert.equal(e.sigmaSource, 'fallback');
    assert.equal(e.nScatter, 0);
  }
});
