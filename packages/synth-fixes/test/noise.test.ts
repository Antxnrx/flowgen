import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIGMA_FALLBACK_DIV } from '@flowgen/attach-core';
import { generate, standStill, schedule, type FixRow } from '../src/index.ts';
import { summarise, RAYLEIGH_D90 } from '../../../apps/survey/survey-math.js';
import { ANCHOR, local, sigmaFrom } from './support.ts';

/**
 * σ recovery: a long stationary run's measured scatter must give back the σ it was asked
 * for. Measured two ways that share no code with the generator — doc 02's `sigmaFrom`
 * over this package's projection, and **M0's own survey instrument** (`summarise` in
 * `apps/survey/survey-math.js`), which projects lat/lon with its own copy of WGS84. If the
 * generator and the instrument that will measure the real thing disagree about synthetic
 * σ, one of them is wrong before any hardware is involved.
 */

const LONG = standStill({ durationS: 20000 }); // 20 001 fixes at 1 Hz

function survey(fixes: readonly FixRow[]) {
  const s = summarise(fixes.map((f) => ({ lat: f.lat, lon: f.lon, accuracy_m: f.accuracyM })));
  assert.ok(s);
  return s;
}

const near = (got: number, want: number, rel: number, what: string) =>
  assert.ok(Math.abs(got / want - 1) < rel, `${what}: got ${got.toFixed(4)}, want ${want} ±${rel * 100}%`);

test('isotropic Gaussian: measured σ is the requested σ, by both instruments', () => {
  for (const sigma of [1, 3, 8]) {
    const r = generate({ path: LONG, anchor: ANCHOR, seed: sigma, sigma });
    // relative SE of sigmaFrom at n = 20 001 is ~0.35%; 2% is ~6 SE
    near(sigmaFrom(local(r.fixes)), sigma, 0.02, `sigmaFrom at σ=${sigma}`);
    const s = survey(r.fixes);
    near(s.sigma, sigma, 0.02, `survey at σ=${sigma}`);
    // isotropic, and Rayleigh-shaped — doc 02 falsification test 7 passes on its own model
    assert.ok(s.axisRatio < 1.05, `axis ratio ${s.axisRatio}`);
    near(s.d90OverSigma, RAYLEIGH_D90, 0.03, `d90/σ at σ=${sigma}`);
  }
});

test('accuracy_m is claimed in the platform convention, not as σ', () => {
  const w3c = generate({ path: standStill({ durationS: 3000 }), anchor: ANCHOR, seed: 1, sigma: 4 });
  const s = survey(w3c.fixes);
  // the survey's own "is this the W3C 95% radius?" check lands on 2.45
  near(s.accOverSigma, SIGMA_FALLBACK_DIV, 0.03, 'W3C accuracy / measured σ');
  assert.equal(w3c.fixes[0]?.accuracyM, 4 * SIGMA_FALLBACK_DIV);

  const android = generate({
    path: standStill({ durationS: 10 }),
    anchor: ANCHOR,
    seed: 1,
    sigma: 4,
    accuracyConvention: 'android68',
  });
  assert.equal(android.fixes[0]?.accuracyM, 4);

  // and a platform that lies: the label moves, the scatter does not
  const liar = generate({
    path: standStill({ durationS: 3000 }),
    anchor: ANCHOR,
    seed: 1,
    sigma: 4,
    accuracyMisreport: 0.5,
  });
  assert.equal(liar.fixes[0]?.accuracyM, 2 * SIGMA_FALLBACK_DIV);
  assert.deepEqual(
    liar.fixes.map((f) => f.lat),
    w3c.fixes.map((f) => f.lat),
  );
});

test('σ varies within a run, and each segment measures as its own σ', () => {
  // 10 min open sky at 2 m, a 1 min ramp, 10 min under trees at 6 m, ramp back, 10 min at 2
  const sig: [number, number][] = [
    [0, 2],
    [600, 2],
    [660, 6],
    [1260, 6],
    [1320, 2],
  ];
  const r = generate({ path: standStill({ durationS: 1920 }), anchor: ANCHOR, seed: 4, sigma: sig });
  const pts = local(r.fixes);
  const seg = (a: number, b: number) => sigmaFrom(pts.slice(a, b));
  near(seg(0, 600), 2, 0.08, 'open sky before');
  near(seg(660, 1260), 6, 0.08, 'under trees');
  near(seg(1320, 1921), 2, 0.08, 'open sky after');
  // the schedule is what truth reports, and accuracy follows it
  assert.equal(r.truth[900]?.sigmaM, 6);
  assert.equal(r.truth[630]?.sigmaM, 4); // halfway up the ramp
  assert.equal(r.fixes[900]?.accuracyM, 6 * SIGMA_FALLBACK_DIV);
});

test('the schedule interpolates, holds at both ends, and allows a step', () => {
  const f = schedule([
    [10, 2],
    [20, 4],
    [20, 9],
  ]);
  assert.equal(f(0), 2);
  assert.equal(f(15), 3);
  assert.equal(f(20), 9);
  assert.equal(f(99), 9);
  assert.equal(schedule(3)(123), 3);
});

test('correlated noise: marginal σ unchanged, lag-1 autocorrelation is exp(-dt/τ)', () => {
  const tau = 30;
  const r = generate({
    path: standStill({ durationS: 100000 }),
    anchor: ANCHOR,
    seed: 7,
    sigma: 3,
    noise: { correlationS: tau },
  });
  // effective n is ~n(1-ρ)/(1+ρ) ≈ 1 650 here, so the tolerance is wider than the iid case
  near(sigmaFrom(local(r.fixes)), 3, 0.06, 'correlated σ over a long run');
  const ex = r.truth.map((t) => t.ex);
  const mean = ex.reduce((a, b) => a + b, 0) / ex.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < ex.length; i++) {
    den += (ex[i]! - mean) ** 2;
    if (i > 0) num += (ex[i]! - mean) * (ex[i - 1]! - mean);
  }
  assert.ok(Math.abs(num / den - Math.exp(-1 / tau)) < 0.01, `lag-1 ρ = ${num / den}`);
});

test('correlated noise makes a short stationary window read σ low — the trap for sigmaFrom', () => {
  // Doc 02's sigmaFrom accepts >= 8 stationary fixes. Independent fixes, that is fine
  // (7% low, from the centroid). Real GNSS error wanders, and a short window samples one
  // stretch of the wander, not its spread. Averaged over 400 windows at σ = 3:
  const mean = (tau: number, n: number) => {
    let acc = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const r = generate({
        path: standStill({ durationS: n - 1 }),
        anchor: ANCHOR,
        seed,
        sigma: 3,
        noise: { correlationS: tau },
      });
      acc += sigmaFrom(local(r.fixes));
    }
    return acc / 400 / 3;
  };
  const iid8 = mean(0, 8);
  const tau30n8 = mean(30, 8);
  const tau30n600 = mean(30, 600);
  // Measured: 0.931, 0.275, 0.943. The iid figure is the centroid bias, √(7/8) = 0.935.
  // The middle one is the finding: with a 30 s error wander, eight fixes read σ as about a
  // quarter of itself — an agent four times too confident, so `mode()` says `auto` where
  // it should say `picker`. Whether real GNSS wanders like this is M0's question; FG-38's
  // sigmaFrom should not assume it does not.
  assert.ok(iid8 > 0.9 && iid8 < 0.96, `iid, 8 fixes: ${iid8.toFixed(3)} of σ`);
  assert.ok(tau30n8 < 0.35, `τ = 30 s, 8 fixes: ${tau30n8.toFixed(3)} of σ`);
  assert.ok(tau30n600 > 0.9 && tau30n600 < 0.98, `τ = 30 s, 600 fixes: ${tau30n600.toFixed(3)} of σ`);
});

test('elliptical noise: σ still recovered, and the ellipse is visible to the survey', () => {
  const r = generate({
    path: LONG,
    anchor: ANCHOR,
    seed: 11,
    sigma: 3,
    noise: { axisRatio: 2, axisBearingDeg: 60 },
  });
  const s = survey(r.fixes);
  near(s.sigma, 3, 0.02, 'σ under an ellipse');
  near(s.axisRatio, 2, 0.04, 'axis ratio');
  // doc 02 test 7's kill condition is "axis ratio past ~1.5": this run would trip it
  assert.ok(s.axisRatio > 1.5);
});

test('outliers: σ inflates as √(1 − p + p·s²), and the tail outgrows Rayleigh', () => {
  const p = 0.05;
  const k = 5;
  const r = generate({
    path: LONG,
    anchor: ANCHOR,
    seed: 13,
    sigma: 2,
    noise: { outlierProb: p, outlierScale: k },
  });
  const frac = r.truth.filter((t) => t.outlier).length / r.truth.length;
  assert.ok(Math.abs(frac - p) < 0.005, `outlier fraction ${frac}`);
  const s = survey(r.fixes);
  near(s.sigma, 2 * Math.sqrt(1 - p + p * k * k), 0.05, 'inflated σ');
  // the platform still claims the core σ — multipath is invisible to coords.accuracy
  assert.equal(r.fixes[0]?.accuracyM, 2 * SIGMA_FALLBACK_DIV);
  // and the shape check notices: max error relative to σ is far past what Rayleigh gives
  const dMax = s.dMax ?? 0;
  assert.ok(dMax / s.sigma > 5, `dMax/σ ${dMax / s.sigma}`);
});
