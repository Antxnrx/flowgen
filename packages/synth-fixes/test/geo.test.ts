import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toLatLon, toLocal, polar } from '../src/index.ts';
import { projectorAt } from '../../../apps/survey/survey-math.js';
import { ANCHOR } from './support.ts';

/**
 * `geo.ts` carries a second copy of the WGS84 tangent-plane projection that
 * `apps/survey/survey-math.js` already ships (the survey is plain JS for the browser and
 * cannot import this). Doc 08 Invariant C: a value in two places is pinned by a test. This
 * is that test — it projects with this package and un-projects with the survey's, so if
 * either copy's ellipsoid constants or formula drift, the round trip opens up.
 */

const ANCHORS = [ANCHOR, { lat: 0.0001, lon: 100 }, { lat: -33.8568, lon: 151.2153 }, { lat: 64.1, lon: -21.9 }];

test('round trip through the survey instrument closes to under a millimetre', () => {
  for (const a of ANCHORS) {
    const survey = projectorAt(a.lat, a.lon);
    for (const p of [polar(0, 0), polar(8, 45), polar(40, 200), polar(250, 300)]) {
      const q = toLatLon(a, p);
      const back = survey(q.lat, q.lon);
      assert.ok(Math.hypot(back.x - p.x, back.y - p.y) < 1e-3, `${a.lat},${a.lon}: ${JSON.stringify(back)} vs ${JSON.stringify(p)}`);
    }
  }
});

test('toLocal inverts toLatLon', () => {
  for (const a of ANCHORS) {
    const p = { x: -37.25, y: 12.5 };
    const back = toLocal(a, toLatLon(a, p));
    // degrees near 151 carry ~3e-14° of rounding, a few nanometres; a micrometre is ample
    assert.ok(Math.abs(back.x - p.x) < 1e-6 && Math.abs(back.y - p.y) < 1e-6);
  }
});

test('polar is compass bearing: 0 is north, 90 is east', () => {
  const n = polar(10, 0);
  const e = polar(10, 90);
  assert.ok(Math.abs(n.x) < 1e-12 && Math.abs(n.y - 10) < 1e-12);
  assert.ok(Math.abs(e.x - 10) < 1e-12 && Math.abs(e.y) < 1e-12);
  // and north really is +latitude
  assert.ok(toLatLon(ANCHOR, n).lat > ANCHOR.lat);
});
