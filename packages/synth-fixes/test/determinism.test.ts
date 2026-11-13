import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generate,
  standStill,
  straightApproach,
  tangentialPass,
  boundaryLoiter,
  walkAwayAndReturn,
  substream,
  type GenerateOptions,
} from '../src/index.ts';
import { ANCHOR } from './support.ts';

/**
 * FG-17 §Done when: *deterministic from a seed, so a failing case is reproducible.* Not
 * "usually the same" — bit-identical, across every pattern and every noise option, because
 * FG-20's replay and FG-19's scrubbable timeline both compare runs by equality.
 */

const ALL = [
  standStill({ durationS: 120 }),
  straightApproach(),
  tangentialPass(),
  boundaryLoiter({ radiusM: 8, sigmaM: 2, durationS: 120, wanderM: 1.5 }),
  walkAwayAndReturn(),
];

const NOISY: Partial<GenerateOptions> = {
  noise: { correlationS: 20, axisRatio: 1.8, axisBearingDeg: 30, outlierProb: 0.05 },
  speedNullProb: 0.2,
  sigma: [
    [0, 2],
    [30, 6],
    [60, 2],
  ],
};

test('same seed, same options: identical rows and identical truth', () => {
  for (const path of ALL) {
    for (const extra of [{}, NOISY]) {
      const o: GenerateOptions = { path, anchor: ANCHOR, seed: 42, sigma: 2, ...extra };
      assert.deepEqual(generate(o), generate(o), `${path.name} is not reproducible`);
    }
  }
});

test('a different seed gives a different track, and the same truth', () => {
  const a = generate({ path: straightApproach(), anchor: ANCHOR, seed: 1, sigma: 2 });
  const b = generate({ path: straightApproach(), anchor: ANCHOR, seed: 2, sigma: 2 });
  assert.notDeepEqual(
    a.fixes.map((f) => f.lat),
    b.fixes.map((f) => f.lat),
  );
  assert.notEqual(a.session.id, b.session.id);
  // the walk is the walk; only the noise depends on the seed
  assert.deepEqual(
    a.truth.map((t) => [t.x, t.y]),
    b.truth.map((t) => [t.x, t.y]),
  );
  assert.deepEqual(
    a.fixes.map((f) => f.stepsSincePrev),
    b.fixes.map((f) => f.stepsSincePrev),
  );
});

test('common random numbers: doubling σ exactly doubles every error vector', () => {
  // what lets FG-19 drag a σ slider and see the *same* walk widen, rather than a new one
  const path = tangentialPass();
  const a = generate({ path, anchor: ANCHOR, seed: 9, sigma: 2 });
  const b = generate({ path, anchor: ANCHOR, seed: 9, sigma: 4 });
  a.truth.forEach((t, i) => {
    const u = b.truth[i]!;
    assert.ok(Math.abs(u.ex - 2 * t.ex) < 1e-12 && Math.abs(u.ey - 2 * t.ey) < 1e-12, `fix ${i}`);
  });
});

test('an unrelated knob does not reshuffle the position noise', () => {
  // each concern has its own stream (rng.ts). Nulling speeds must not move a single fix.
  const path = straightApproach();
  const base = generate({ path, anchor: ANCHOR, seed: 5, sigma: 2 });
  const nulls = generate({ path, anchor: ANCHOR, seed: 5, sigma: 2, speedNullProb: 0.5 });
  const quiet = generate({ path, anchor: ANCHOR, seed: 5, sigma: 2, speedSdMps: 0 });
  for (const other of [nulls, quiet]) {
    assert.deepEqual(
      other.fixes.map((f) => [f.lat, f.lon]),
      base.fixes.map((f) => [f.lat, f.lon]),
    );
  }
  assert.ok(nulls.fixes.some((f) => f.speedMps === null));
});

test('the session id is a reproducible v4-shaped UUID, and every fix points at it', () => {
  const a = generate({ path: standStill({ durationS: 5 }), anchor: ANCHOR, seed: 3, sigma: 1 });
  const b = generate({ path: standStill({ durationS: 5 }), anchor: ANCHOR, seed: 3, sigma: 1 });
  assert.match(a.session.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(a.session.id, b.session.id);
  assert.equal(a.session.source, 'synthetic');
  for (const f of a.fixes) assert.equal(f.sessionId, a.session.id);

  const named = generate({
    path: standStill({ durationS: 5 }),
    anchor: ANCHOR,
    seed: 3,
    sigma: 1,
    sessionId: '00000000-0000-4000-8000-000000000000',
  });
  assert.equal(named.fixes[0]?.sessionId, '00000000-0000-4000-8000-000000000000');
});

test('sub-streams for neighbouring seeds and labels are not the same stream', () => {
  const first = (seed: number, label: string) => substream(seed, label)();
  const seen = new Set<number>();
  for (let s = 0; s < 50; s++) {
    for (const l of ['noise', 'speed', 'outlier']) seen.add(first(s, l));
  }
  assert.equal(seen.size, 150);
});

test('time is monotonic and on the tick grid', () => {
  const r = generate({ path: walkAwayAndReturn(), anchor: ANCHOR, seed: 1, sigma: 2, tickHz: 0.2 });
  for (let i = 1; i < r.fixes.length; i++) {
    assert.equal(r.fixes[i]!.t - r.fixes[i - 1]!.t, 5000);
  }
  assert.equal(r.fixes[0]?.t, r.session.startedAt);
});

test('bad options throw rather than producing plausible rows', () => {
  const path = standStill({ durationS: 5 });
  const base = { path, anchor: ANCHOR, seed: 1, sigma: 2 };
  assert.throws(() => generate({ ...base, seed: 1.5 }), RangeError);
  assert.throws(() => generate({ ...base, sigma: -1 }), RangeError);
  assert.throws(() => generate({ ...base, sigma: [] }), RangeError);
  assert.throws(() => generate({ ...base, sigma: [[5, 1], [2, 1]] }), RangeError);
  assert.throws(() => generate({ ...base, tickHz: 0 }), RangeError);
  assert.throws(() => generate({ ...base, noise: { axisRatio: 0.5 } }), RangeError);
  assert.throws(() => generate({ ...base, noise: { outlierProb: 1 } }), RangeError);
  assert.throws(() => generate({ ...base, speedNullProb: 2 }), RangeError);
  assert.throws(() => generate({ ...base, anchor: { lat: 90, lon: 0 } }), RangeError);
});
