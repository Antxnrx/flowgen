import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '@flowgen/attach-core';
import { step, initial, type AttachEvent, type Tick, type Tunables } from '@flowgen/attach-state';
import {
  generate,
  standStill,
  straightApproach,
  tangentialPass,
  boundaryLoiter,
  walkAwayAndReturn,
  toLocal,
  type FixRow,
  type GenerateOptions,
  type SyntheticRun,
} from '../src/index.ts';
import { ANCHOR } from './support.ts';

/**
 * Synthetic rows through `attach-state`'s reducer — the integration FG-17 exists for.
 *
 * **No G0 or G1 in front.** That pipeline is FG-38 and is being built in parallel; until it
 * lands, {@link rawTick} below is the thinnest honest bridge from a `fix` row to a `Tick`:
 * distance from the projected fix, σ from the claimed accuracy normalised by its W3C
 * convention, speed and steps passed through. When FG-38 merges, this function should be
 * replaced by its pipeline and every assertion here should still hold — except the loiter
 * count, which G1 exists to collapse.
 */

/** The `agent_bubble` defaults, as the row the simulator passes. Imported, not restated. */
const DEFAULTS: Tunables = {
  floorRatio: C.FLOOR,
  exitRatio: C.EXIT_RATIO,
  dwellMs: C.T_DWELL,
  exitMs: C.T_EXIT,
  cooldownMs: C.T_COOL,
  vAttachMps: C.V_ATTACH,
  stepsBreak: C.STEPS_TO_BREAK,
  sigmaFallbackDiv: C.SIGMA_FALLBACK_DIV,
  sigmaMaxM: C.SIGMA_MAX_M,
  tickHzActive: C.TICK_HZ_ACTIVE,
  tickHzIdle: C.TICK_HZ_IDLE,
  notifyThreshold: C.P_NOTIFY,
};

const AGENT = { id: 'a1', radiusM: 8 };
const SIGMA = 2;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

function rawTick(f: FixRow): Tick {
  const p = toLocal(ANCHOR, f);
  return {
    t: f.t,
    d: Math.hypot(p.x, p.y),
    sigma: f.accuracyM / C.SIGMA_FALLBACK_DIV, // synthetic rows claim W3C 95% by default
    speed: f.speedMps,
    stepsSincePrev: f.stepsSincePrev,
  };
}

type Ev = AttachEvent & { i: number };

function drive(r: SyntheticRun): Ev[] {
  let s = initial(r.fixes[0]!.t);
  const out: Ev[] = [];
  r.fixes.forEach((f, i) => {
    const res = step(s, rawTick(f), AGENT, DEFAULTS);
    s = res.state;
    for (const e of res.events) out.push({ ...e, i });
  });
  return out;
}

const gen = (o: Omit<GenerateOptions, 'anchor' | 'sigma'> & { sigma?: GenerateOptions['sigma'] }) =>
  generate({ anchor: ANCHOR, sigma: SIGMA, ...o });

const chimes = (ev: Ev[]) => ev.filter((e) => e.toState === 'pulling').length;
const attaches = (ev: Ev[]) => ev.filter((e) => e.toState === 'attached' && e.fromState === 'pulling');

test('the passer-by chimes and never attaches; the approacher chimes and attaches', () => {
  // FG-17 §Why the tangential pass matters: the only pattern that drives the earcon path
  // and the attach path apart. If both fire, or neither, one of the two gates is wrong.
  for (const seed of SEEDS) {
    for (const pass of [tangentialPass(), tangentialPass({ missM: 3 })]) {
      const ev = drive(gen({ path: pass, seed }));
      assert.ok(chimes(ev) >= 1, `${pass.variant} seed ${seed}: the passer-by got no earcon`);
      assert.deepEqual(attaches(ev), [], `${pass.variant} seed ${seed}: the passer-by was attached`);
    }

    const path = straightApproach();
    const r = gen({ path, seed });
    const ev = drive(r);
    assert.ok(chimes(ev) >= 1, `approach seed ${seed}: no earcon`);
    const a = attaches(ev);
    assert.ok(a.length >= 1, `approach seed ${seed}: never attached`);
    // and the attach comes after the walker stopped, not as they arrived — the speed gate
    assert.equal(r.truth[a[0]!.i]!.leg, 1, `approach seed ${seed}: attached while still walking`);
    // the earcon came first, by construction (doc 06: same function, lower threshold)
    assert.ok(ev.findIndex((e) => e.toState === 'pulling') < ev.indexOf(a[0]!));
  }
});

test('walk away and return: one detach, a cooldown, and a second greeting', () => {
  for (const seed of SEEDS) {
    const r = gen({ path: walkAwayAndReturn(), seed });
    const ev = drive(r);
    const detaches = ev.filter((e) => e.gate === 'G5');
    assert.equal(detaches.length, 1, `seed ${seed}: ${detaches.length} detaches`);
    assert.equal(r.truth[detaches[0]!.i]!.leg, 1, `seed ${seed}: detached somewhere other than walking out`);
    assert.ok(ev.some((e) => e.gate === 'G6'), `seed ${seed}: cooldown never ended`);
    const greetings = attaches(ev);
    assert.equal(greetings.length, 2, `seed ${seed}: ${greetings.length} attaches`);
    assert.equal(r.truth[greetings[1]!.i]!.leg, 4, `seed ${seed}: re-attached before getting back`);
  }
});

test('boundary loiter is adversarial: the raw stream flickers there, and not at the anchor', () => {
  // 8 × 20 min at σ = 2, from idle. Measured 1 522 transitions at the attach edge against
  // 22 standing on the anchor. G1 (FG-38) is what is meant to make the first number small;
  // this pattern is how FG-38 will show that it does.
  let edge = 0;
  let centre = 0;
  for (const seed of SEEDS) {
    edge += drive(gen({ path: boundaryLoiter({ radiusM: 8, sigmaM: SIGMA }), seed })).length;
    centre += drive(gen({ path: standStill({ durationS: 1200 }), seed })).length;
  }
  assert.ok(edge > 1000, `only ${edge} transitions on the edge — is the loiterer on it?`);
  assert.ok(centre < 50, `${centre} transitions on the anchor`);
  assert.ok(edge > 20 * centre);
});

test('a null speed costs attach latency, and all-null never attaches', () => {
  // attach-state refuses to attach on `speed === null` and asks how common that is in
  // `auto` mode. Synthetic rows cannot answer that — it is a property of real platforms —
  // but they can price it. The dwell needs every tick in a 2.5 s window to pass, so a null
  // anywhere in the window restarts it. README §Measured has the full table.
  const latency = (q: number) => {
    const ls: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const path = straightApproach({ dwellS: 120 });
      const r = gen({ path, seed, speedNullProb: q });
      const a = attaches(drive(r))[0];
      const stopped = r.truth.findIndex((t) => t.leg === 1);
      ls.push(a ? (r.fixes[a.i]!.t - r.fixes[stopped]!.t) / 1000 : Infinity);
    }
    return ls.sort((x, y) => x - y)[20]!; // median
  };
  const l0 = latency(0);
  const l50 = latency(0.5);
  assert.ok(l0 <= 5, `median latency with every speed present: ${l0} s`);
  assert.ok(l50 > 3 * l0, `half-null speeds only moved the median from ${l0} s to ${l50} s`);

  const never = drive(gen({ path: straightApproach({ dwellS: 120 }), seed: 1, speedNullProb: 1 }));
  assert.deepEqual(attaches(never), []);
  assert.ok(chimes(never) >= 1, 'the earcon has no speed gate and should still fire');
});
