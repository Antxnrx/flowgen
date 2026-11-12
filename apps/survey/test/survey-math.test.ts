import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as core from '@flowgen/attach-core';
import {
  FLOOR,
  R_TARGET,
  SIGMA_MAX_M,
  SIGMA_FALLBACK_DIV,
  RAYLEIGH_D90,
  metresPerRadian,
  projectorAt,
  quantile,
  summarise,
  verdict,
} from '../survey-math.js';

/**
 * `survey-math.js` is the first code in this repo that turns latitude and
 * longitude into metres, and it is the code M0's whole number rests on. A wrong
 * projection does not throw — it returns a sigma that is plausibly sized and
 * quietly wrong by a few percent, which is exactly the size of the effect being
 * measured.
 *
 * So nothing here checks the file against itself. The ellipsoid radii are
 * checked against the **published WGS84 degree lengths**, which share no code
 * and no derivation with `metresPerRadian`; `summarise` is checked against a
 * synthetic cloud whose sigma is known by construction; and the four mirrored
 * constants are checked against `attach-core`, per doc 08 Invariant C.
 *
 * The browser loads this same `.js` file, so there is no second implementation
 * that could pass here and differ in the field.
 */

// --- Invariant C ------------------------------------------------------------

test('the four mirrored constants still equal attach-core', () => {
  // A browser cannot import attach-core's .ts sources, so the page carries a
  // second copy of these. Doc 08 Invariant C allows that only with this test.
  assert.equal(FLOOR, core.FLOOR);
  assert.equal(R_TARGET, core.R_TARGET);
  assert.equal(SIGMA_MAX_M, core.SIGMA_MAX_M);
  assert.equal(SIGMA_FALLBACK_DIV, core.SIGMA_FALLBACK_DIV);
});

test('the page loads the module rather than carrying its own copy', () => {
  // the failure this guards against is someone inlining the maths back into the
  // page during a quick fix, at which point the assertions above go vacuous
  const html = readFileSync(join(import.meta.dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /from '\.\/survey-math\.js'/, 'index.html no longer imports survey-math.js');
  assert.match(html, /<script type="module">/, 'the page script is not a module any more');
  assert.doesNotMatch(
    html,
    /^\s*(const|let|var)\s+(FLOOR|R_TARGET|SIGMA_MAX_M|SIGMA_FALLBACK_DIV)\s*=/m,
    'index.html declares a constant that belongs to survey-math.js',
  );
});

test('RAYLEIGH_D90 and FLOOR are the same root from opposite ends', () => {
  // FLOOR inverts the Rayleigh CDF for 90% containment at the centre; this is
  // the 90th percentile of the same distribution. They are the same number, and
  // FLOOR is published rounded up to 2.15.
  assert.ok(Math.abs(RAYLEIGH_D90 - 2.145966) < 1e-5, `RAYLEIGH_D90 is ${RAYLEIGH_D90}`);
  assert.ok(FLOOR >= RAYLEIGH_D90, 'FLOOR must round up, not down — see attach-core floor.test.ts');
  assert.ok(FLOOR - RAYLEIGH_D90 < 0.005, 'FLOOR has drifted away from the value it rounds');
});

// --- the projection, against an independent source --------------------------

/**
 * Published lengths of one degree on the WGS84 ellipsoid, in metres.
 * Standard reference values; not derived from anything in this repo.
 */
const DEGREE_LENGTHS: Array<{ lat: number; north: number; east: number }> = [
  { lat: 0, north: 110574, east: 111320 },
  { lat: 15, north: 110649, east: 107551 },
  { lat: 30, north: 110852, east: 96486 },
  { lat: 45, north: 111132, east: 78847 },
  { lat: 60, north: 111412, east: 55800 },
  { lat: 75, north: 111618, east: 28902 },
];

test('metresPerRadian reproduces the published WGS84 degree lengths', () => {
  for (const { lat, north, east } of DEGREE_LENGTHS) {
    const m = metresPerRadian(lat);
    const perDegNorth = (m.north * Math.PI) / 180;
    const perDegEast = (m.east * Math.PI) / 180;
    // 2 m of tolerance: the published figures are arc lengths *across* a degree,
    // this is the local radius *at* a latitude, and the two differ by the
    // curvature over half a degree. Anything larger is a real error.
    assert.ok(
      Math.abs(perDegNorth - north) < 2,
      `latitude ${lat}: north ${perDegNorth.toFixed(1)} vs published ${north}`,
    );
    assert.ok(
      Math.abs(perDegEast - east) < 2,
      `latitude ${lat}: east ${perDegEast.toFixed(1)} vs published ${east}`,
    );
  }
});

test('the projector is centred, oriented east-north, and metric', () => {
  const lat0 = 12.9716;
  const lon0 = 77.5946; // Bengaluru, which is where the first survey will happen
  const p = projectorAt(lat0, lon0);

  const origin = p(lat0, lon0);
  assert.ok(Math.hypot(origin.x, origin.y) < 1e-9, 'the centre does not project to the origin');

  assert.ok(p(lat0 + 1e-4, lon0).y > 0, 'north is not +y');
  assert.ok(p(lat0, lon0 + 1e-4).x > 0, 'east is not +x');

  // 1e-4 degrees of latitude is ~11.06 m here, and a degree of longitude is
  // shorter than a degree of latitude at every latitude away from the equator.
  const north = p(lat0 + 1e-4, lon0).y;
  const east = p(lat0, lon0 + 1e-4).x;
  assert.ok(Math.abs(north - 11.057) < 0.02, `11.06 m expected, got ${north.toFixed(3)}`);
  assert.ok(east < north, 'a degree of longitude should be the shorter one at this latitude');
});

// --- summarise, against a cloud of known sigma -------------------------------

/** mulberry32 + Box-Muller, as used across this repo's statistical tests. */
function noise(seed: number): () => number {
  let a = seed >>> 0;
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const u = Math.max(next(), 1e-12);
    const v = next();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
}

/** A stationary scatter with per-axis sigma, reported at the W3C 95% radius. */
function cloud(sigma: number, n: number, seed: number) {
  const lat0 = 12.9716;
  const lon0 = 77.5946;
  const { north, east } = metresPerRadian(lat0);
  const g = noise(seed);
  return Array.from({ length: n }, () => ({
    lat: lat0 + ((g() * sigma) / north) * (180 / Math.PI),
    lon: lon0 + ((g() * sigma) / east) * (180 / Math.PI),
    accuracy_m: sigma * SIGMA_FALLBACK_DIV,
  }));
}

test('summarise recovers the sigma it was given', () => {
  for (const sigma of [1, 3, 8]) {
    for (const seed of [1, 2, 3]) {
      const s = summarise(cloud(sigma, 4000, seed))!;
      assert.ok(
        Math.abs(s.sigma - sigma) / sigma < 0.03,
        `sigma ${sigma}, seed ${seed}: recovered ${s.sigma.toFixed(3)}`,
      );
    }
  }
});

test('the two sigma forms differ by exactly the n/(n-1) factor', () => {
  // the biased form is doc 02's, and is normative. The gap is 7% at the n >= 8
  // floor doc 05 puts on placement_survey, which is not nothing — a ten-minute
  // run is the reason it stops mattering, and that is the argument for ten
  // minutes rather than thirty seconds.
  for (const n of [8, 30, 600]) {
    const s = summarise(cloud(4, n, 7))!;
    assert.ok(Math.abs(s.sigmaUnbiased / s.sigma - Math.sqrt(n / (n - 1))) < 1e-12);
  }
  assert.ok(Math.abs(Math.sqrt(8 / 7) - 1.069) < 0.001, 'the 7% claim above');
});

test('a Gaussian cloud is isotropic and lands on the Rayleigh 90th percentile', () => {
  // these are the two live readouts the page shows, and this is the check that
  // they mean what the labels claim. Doc 02 falsification test 7 is the field
  // version of exactly this, run on real fixes instead of synthetic ones.
  for (const seed of [11, 12, 13]) {
    const s = summarise(cloud(5, 6000, seed))!;
    assert.ok(Math.abs(s.axisRatio - 1) < 0.06, `axis ratio ${s.axisRatio.toFixed(3)}`);
    assert.ok(
      Math.abs(s.d90OverSigma - RAYLEIGH_D90) < 0.06,
      `d90/sigma ${s.d90OverSigma.toFixed(3)} vs ${RAYLEIGH_D90.toFixed(3)}`,
    );
    assert.ok(
      Math.abs(s.accOverSigma - SIGMA_FALLBACK_DIV) < 0.1,
      `accuracy/sigma ${s.accOverSigma.toFixed(3)}`,
    );
  }
});

test('a stretched cloud is caught by the axis ratio, and sigma hides it', () => {
  // the failure mode the ratio exists for: pooled sigma is the quadratic mean of
  // the two axes, so a 3:1 ellipse still reports a single sensible-looking sigma
  const lat0 = 12.9716;
  const lon0 = 77.5946;
  const { north, east } = metresPerRadian(lat0);
  const g = noise(99);
  const fixes = Array.from({ length: 6000 }, () => ({
    lat: lat0 + ((g() * 6) / north) * (180 / Math.PI),
    lon: lon0 + ((g() * 2) / east) * (180 / Math.PI),
    accuracy_m: 10,
  }));
  const s = summarise(fixes)!;
  assert.ok(Math.abs(s.axisRatio - 3) < 0.2, `axis ratio ${s.axisRatio.toFixed(2)}`);
  assert.ok(s.axisRatio > 1.5, 'the kill condition did not trip');
  // sqrt((36 + 4) / 2) = 4.47 — a number nobody would question on its own
  assert.ok(Math.abs(s.sigma - Math.sqrt(20)) < 0.15, `pooled sigma ${s.sigma.toFixed(2)}`);
});

test('summarise refuses to summarise one point', () => {
  assert.equal(summarise([]), null);
  assert.equal(summarise([{ lat: 1, lon: 1, accuracy_m: 5 }]), null);
});

test('quantile interpolates and pins its ends', () => {
  const a = [0, 1, 2, 3, 4];
  assert.equal(quantile(a, 0), 0);
  assert.equal(quantile(a, 1), 4);
  assert.equal(quantile(a, 0.5), 2);
  assert.equal(quantile(a, 0.125), 0.5);
  assert.ok(Number.isNaN(quantile([], 0.5)));
});

// --- the verdict ------------------------------------------------------------

test('verdict is doc 02 mode(), and agrees with attach-core where both apply', () => {
  for (const sigma of [0.5, 1, 2, 3.7, 4, 10, 49, 51]) {
    for (const R of [4, 8, 20]) {
      const mine = verdict(R, sigma);
      assert.equal(mine, core.mode(R, sigma), `R=${R}, sigma=${sigma}`);
    }
  }
  assert.equal(verdict(8, 0), 'unknown', 'a sigma of zero is not yet a measurement');
  assert.equal(verdict(8, NaN), 'unknown');
});

test('the 8 m agent the page defaults to needs sigma under 3.72 m', () => {
  // this is doc 02 falsification test 1's kill condition, made concrete, and it
  // is the single number the first afternoon outdoors is looking for
  const ceiling = 8 / FLOOR;
  assert.ok(Math.abs(ceiling - 3.721) < 0.001, `ceiling ${ceiling}`);
  assert.equal(verdict(8, 3.7), 'auto');
  assert.equal(verdict(8, 3.8), 'picker');
});
