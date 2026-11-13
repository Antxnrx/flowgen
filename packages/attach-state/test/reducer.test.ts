import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  containment,
  reachOf,
  P_ATTACH,
  P_DETACH,
  P_NOTIFY,
  FLOOR,
  EXIT_RATIO,
  T_DWELL,
  T_EXIT,
  T_COOL,
  V_ATTACH,
  STEPS_TO_BREAK,
  SIGMA_FALLBACK_DIV,
  SIGMA_MAX_M,
  TICK_HZ_ACTIVE,
  TICK_HZ_IDLE,
  fromLocal,
  T_STILL as T_STILL_MS,
} from '@flowgen/attach-core';
import { ingest, initial as pipelineInitial, tickFor } from '@flowgen/fix-pipeline';
import type { RawFix } from '@flowgen/fix-pipeline';
import { step, initial } from '../src/reducer.ts';
import type { Agent, AttachState, State, Tick, Tunables } from '../src/types.ts';

/**
 * What proving this machine means, per FG-16 §Done-when:
 *
 * - a stationary user with noisy GPS produces **zero** transitions once settled, and
 * - a user who genuinely walks away produces **exactly one** detach.
 *
 * Those are the two tests at the bottom, and everything above them exists to localise the
 * failure when one of them goes red. The per-transition tests are scaffolding; the two
 * track tests are the claim.
 */

/** The `agent_bubble` defaults, as the row the simulator will actually pass in. */
const DEFAULTS: Tunables = {
  floorRatio: FLOOR,
  exitRatio: EXIT_RATIO,
  dwellMs: T_DWELL,
  exitMs: T_EXIT,
  cooldownMs: T_COOL,
  vAttachMps: V_ATTACH,
  stepsBreak: STEPS_TO_BREAK,
  sigmaFallbackDiv: SIGMA_FALLBACK_DIV,
  sigmaMaxM: SIGMA_MAX_M,
  tickHzActive: TICK_HZ_ACTIVE,
  tickHzIdle: TICK_HZ_IDLE,
  notifyThreshold: P_NOTIFY,
};

/**
 * An agent comfortably above the floor: sigma = 2 m, R = 8 m, so `R/sigma = 4`. Doc 02 G3's
 * own worked example, chosen here for the same reason it was chosen there — it is the
 * regime a city street actually looks like. `floor.test.ts` covers what changes at 2.15.
 */
const AGENT: Agent = { id: 'a1', radiusM: 8 };
const SIGMA = 2;

const TICK_MS = 1000 / TICK_HZ_ACTIVE;

function tick(t: number, d: number, over: Partial<Tick> = {}): Tick {
  return { t, d, sigma: SIGMA, speed: 0, stepsSincePrev: 0, ...over };
}

/** Drive a sequence of ticks, returning the final state and every event emitted. */
function run(from: AttachState, ticks: Tick[], agent = AGENT, tunables = DEFAULTS) {
  let state = from;
  const events = [];
  for (const k of ticks) {
    const r = step(state, k, agent, tunables);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events, path: events.map((e) => `${e.fromState}->${e.toState}`) };
}

/** `n` ticks at `TICK_MS`, at a constant distance. The common shape of every case below. */
function hold(t0: number, n: number, d: number, over: Partial<Tick> = {}): Tick[] {
  return Array.from({ length: n }, (_, i) => tick(t0 + i * TICK_MS, d, over));
}

/** Put the machine in `state` the short way, so a test can start where it means to. */
function at(state: State, t = 0): AttachState {
  return { state, since: t, heldSince: null, stepsHeld: 0 };
}

// ---------------------------------------------------------------------------------------
// The edges, in metres, so the cases below sit where they claim to
// ---------------------------------------------------------------------------------------

const ATTACH_EDGE = reachOf(P_ATTACH, AGENT.radiusM, SIGMA); // containment(d, R) = 0.90
const NOTIFY_EDGE = reachOf(P_NOTIFY, AGENT.radiusM, SIGMA); // = 0.35
const DETACH_EDGE = reachOf(P_DETACH, EXIT_RATIO * AGENT.radiusM, SIGMA); // = 0.10 at 1.6R

test('the three decision edges are ordered, and the cases below sit between them', () => {
  // if this ever fails, every distance in this file means something other than it says.
  //
  // Note where the earcon sits: **outside** the radius, at 8.53 m for an 8 m agent. That
  // is not a mistake and it is not tuning — 0.35 confidence of being inside is reached
  // before you are inside, because the uncertainty blob overlaps the agent while its
  // centre does not. The chime is an approach signal by construction. Doc 02 G3's chart
  // draws the earcon mark inside the bar only because the bar is scaled to the break
  // distance; the number there is the same 8.53.
  assert.ok(ATTACH_EDGE < AGENT.radiusM, `attach ${ATTACH_EDGE} < R ${AGENT.radiusM}`);
  assert.ok(AGENT.radiusM < NOTIFY_EDGE, `R ${AGENT.radiusM} < notify ${NOTIFY_EDGE}`);
  assert.ok(NOTIFY_EDGE < DETACH_EDGE, `notify ${NOTIFY_EDGE} < detach ${DETACH_EDGE}`);
  // doc 02 G3's published table for this agent: 5.12 m, 8.53 m, 15.22 m
  assert.ok(Math.abs(ATTACH_EDGE - 5.12) < 0.005, `attach edge ${ATTACH_EDGE.toFixed(3)}`);
  assert.ok(Math.abs(NOTIFY_EDGE - 8.53) < 0.005, `notify edge ${NOTIFY_EDGE.toFixed(3)}`);
  assert.ok(Math.abs(DETACH_EDGE - 15.22) < 0.005, `detach edge ${DETACH_EDGE.toFixed(3)}`);
});

// ---------------------------------------------------------------------------------------
// G2 — pulling
// ---------------------------------------------------------------------------------------

test('G2: idle -> pulling the moment containment reaches the notify threshold', () => {
  const inside = run(at('idle'), [tick(0, NOTIFY_EDGE - 0.1)]);
  assert.deepEqual(inside.path, ['idle->pulling']);
  assert.equal(inside.events[0]?.gate, 'G2');

  const outside = run(at('idle'), [tick(0, NOTIFY_EDGE + 0.1)]);
  assert.deepEqual(outside.path, []);
  assert.equal(outside.state.state, 'idle');
});

test('G2: the earcon fires in picker mode too', () => {
  // R = 8, sigma = 4 puts R/sigma at 2.0, below the 2.15 floor — auto-attach does not
  // exist here. Doc 06 still wants the chime: an agent being present is true regardless
  // of whether we are confident enough to attach to it without asking.
  const sigma = 4;
  const d = reachOf(P_NOTIFY, AGENT.radiusM, sigma) - 0.1;
  const r = run(at('idle'), [{ t: 0, d, sigma, speed: 0, stepsSincePrev: 0 }]);
  assert.deepEqual(r.path, ['idle->pulling']);
  assert.equal(r.events[0]?.mode, 'picker');
});

test('G2: pulling -> idle when the candidate is lost', () => {
  const r = run(at('pulling'), [tick(0, NOTIFY_EDGE + 0.1)]);
  assert.deepEqual(r.path, ['pulling->idle']);
  assert.equal(r.events[0]?.gate, 'G2');
});

// ---------------------------------------------------------------------------------------
// G3 — attach
// ---------------------------------------------------------------------------------------

test('G3: attaching needs the dwell, not one lucky fix', () => {
  const d = ATTACH_EDGE - 0.5;
  const early = run(at('pulling'), hold(0, 2, d)); // 0 ms and 1000 ms
  assert.deepEqual(early.path, [], 'attached before dwellMs elapsed');

  const n = Math.ceil(T_DWELL / TICK_MS) + 1;
  const late = run(at('pulling'), hold(0, n, d));
  assert.deepEqual(late.path, ['pulling->attached']);
  assert.equal(late.events[0]?.gate, 'G3');
});

test('G3: one bad tick mid-dwell restarts the dwell, it does not pause it', () => {
  // doc 02: "satisfied by the predicate holding across every tick in the window, not by
  // one sample at the end". A count would pass this; a continuous run must not.
  const good = ATTACH_EDGE - 0.5;
  const bad = ATTACH_EDGE + 0.5;
  const ticks = [
    ...hold(0, 3, good), // 0, 1000, 2000 — one short of the 2500 ms dwell
    tick(3000, bad), // the fix that breaks the run
    ...hold(4000, 3, good), // 4000, 5000, 6000 — restarting from 4000
  ];
  const r = run(at('pulling'), ticks);
  assert.deepEqual(r.path, [], 'the dwell survived a tick on which the predicate failed');

  const more = run(r.state, hold(7000, 1, good));
  assert.deepEqual(more.path, ['pulling->attached'], 'and then never completed either');
});

test('G3: the attach gate is confidence, not distance', () => {
  // the whole point of the FG-16 correction. `d = 6` is inside R = 8 and inside doc 02's
  // superseded margin `d <= R - 1.28 sigma` = 5.44... no: 6 > 5.44, so pick a d that the
  // margin admits and the confidence test does not. ATTACH_EDGE is 5.12, the margin 5.44.
  const d = 5.3;
  assert.ok(d <= AGENT.radiusM - 1.28 * SIGMA, 'd is inside the superseded distance margin');
  assert.ok(containment(d, AGENT.radiusM, SIGMA) < P_ATTACH, 'and outside the real gate');

  const r = run(at('pulling'), hold(0, 20, d));
  assert.deepEqual(r.path, [], 'attached on the margin the correction removed');
});

test('G3: walking past does not attach, however long the walk', () => {
  const r = run(at('pulling'), hold(0, 60, ATTACH_EDGE - 1, { speed: V_ATTACH + 0.4 }));
  assert.deepEqual(r.path, [], 'the speed gate let a walker attach');
});

test('G3: unknown speed does not attach', () => {
  // conservative, and load-bearing enough to pin: a gate that cannot be evaluated has not
  // been passed. If this ever flips to permissive it must be a decision, not a diff.
  const r = run(at('pulling'), hold(0, 20, ATTACH_EDGE - 1, { speed: null }));
  assert.deepEqual(r.path, [], 'attached without knowing whether the user was moving');
});

test('G3: picker mode never auto-attaches, even standing on the anchor', () => {
  const sigma = 4; // R/sigma = 2.0, below FLOOR
  const ticks = hold(0, 20, 0).map((k) => ({ ...k, sigma }));
  const r = run(at('pulling'), ticks);
  assert.deepEqual(
    r.path,
    [],
    'auto-attached below the feasibility floor — doc 02 G2 routes this to the picker',
  );
});

// ---------------------------------------------------------------------------------------
// G4 — stretch, and the asymmetric band
// ---------------------------------------------------------------------------------------

test('G4: attached -> stretching at the plain radius', () => {
  assert.deepEqual(run(at('attached'), [tick(0, 8.1)]).path, ['attached->stretching']);
  assert.deepEqual(run(at('attached'), [tick(0, 7.9)]).path, []);
});

test('G4: coming back requires the attach edge, not the radius', () => {
  // the band that costs no thirteenth tunable: out at d > R = 8, back at d <= 5.12
  const notEnough = run(at('stretching'), [tick(0, 7.0)]);
  assert.deepEqual(notEnough.path, [], 'returned to attached on a distance inside R');

  const enough = run(at('stretching'), [tick(0, ATTACH_EDGE - 0.1)]);
  assert.deepEqual(enough.path, ['stretching->attached']);
  assert.equal(enough.events[0]?.gate, 'G4');
});

test('G4: the band absorbs a wobble a symmetric rule would flip on', () => {
  // a user at d = R crossing the radius repeatedly by less than the band width (2.88 m)
  const wobble = [8.3, 7.7, 8.4, 7.6, 8.2, 7.8, 8.5, 7.5, 8.1, 7.9];
  const ticks = wobble.map((d, i) => tick(i * TICK_MS, d));
  const r = run(at('attached'), ticks);
  assert.deepEqual(
    r.path,
    ['attached->stretching'],
    `the asymmetric band failed: ${r.path.join(', ')}`,
  );
  // a `d <= R` return rule would have produced nine transitions on the same ten fixes
  assert.equal(wobble.filter((d) => d <= 8).length, 5);
});

// ---------------------------------------------------------------------------------------
// G5 — break
// ---------------------------------------------------------------------------------------

test('G5: breaking needs confidence, dwell and steps, and drops any one of them', () => {
  const far = DETACH_EDGE + 1;
  const n = Math.ceil(T_EXIT / TICK_MS) + 1;
  const walking = { stepsSincePrev: 2 }; // 2 steps/s, so 8 steps arrives inside the 5 s

  const all = run(at('stretching'), hold(0, n, far, walking));
  assert.deepEqual(all.path, ['stretching->cooldown']);
  assert.equal(all.events[0]?.gate, 'G5');

  const noSteps = run(at('stretching'), hold(0, n * 4, far, { stepsSincePrev: 0 }));
  assert.deepEqual(noSteps.path, [], 'broke on drift — no steps were taken');

  const tooClose = run(at('stretching'), hold(0, n * 4, DETACH_EDGE - 0.5, walking));
  assert.deepEqual(tooClose.path, [], 'broke before the exit-ring confidence was reached');

  const tooBrief = run(at('stretching'), hold(0, 2, far, { stepsSincePrev: 8 }));
  assert.deepEqual(tooBrief.path, [], 'broke before exitMs elapsed');
});

test('G5: steps accumulate only while the break predicate holds', () => {
  const far = DETACH_EDGE + 1;
  const near = 9; // stretching, but nowhere near the exit ring
  const ticks = [
    ...hold(0, 4, far, { stepsSincePrev: 2 }), // 8 steps banked
    tick(4000, near, { stepsSincePrev: 2 }), // predicate fails — bank is cleared
    ...hold(5000, 4, far, { stepsSincePrev: 1 }), // restart: 5 s needs re-serving
  ];
  const r = run(at('stretching'), ticks);
  assert.deepEqual(r.path, [], 'the step bank survived a tick where the predicate failed');
  assert.equal(r.state.stepsHeld, 4);
});

test('G5: drift alone never breaks an attachment', () => {
  // doc 02 calls G1 the highest-value gate for exactly this. G1 is upstream and not in this
  // package, so the step floor is the only defence here — and it has to be enough on its
  // own, because a stationary user whose sigma grows will be pushed past the exit ring.
  const ticks = hold(0, 600, 30, { stepsSincePrev: 0 }); // 10 minutes, 30 m out, no steps
  const r = run(at('stretching'), ticks);
  assert.deepEqual(r.path, []);
});

// ---------------------------------------------------------------------------------------
// G6 — cooldown
// ---------------------------------------------------------------------------------------

test('G6: cooldown expires on the clock and returns to idle', () => {
  const early = run(at('cooldown'), [tick(T_COOL - 1, 0)]);
  assert.deepEqual(early.path, []);

  const due = run(at('cooldown'), [tick(T_COOL, 0)]);
  assert.deepEqual(due.path, ['cooldown->idle']);
  assert.equal(due.events[0]?.gate, 'G6');
});

test('G6: cooldown suppresses re-attach for its whole window', () => {
  // standing on the anchor the entire time — the strongest possible pull
  const n = Math.floor(T_COOL / TICK_MS);
  const r = run(at('cooldown'), hold(0, n, 0));
  assert.deepEqual(r.path, [], 'something re-attached inside the cooldown window');
});

// ---------------------------------------------------------------------------------------
// The unavailable arm
// ---------------------------------------------------------------------------------------

test('unavailable freezes the machine rather than detaching', () => {
  // G4's stated failure to prevent is "conversations severed by noise". Weather is noise.
  const lost = hold(0, 60, 8).map((k) => ({ ...k, sigma: SIGMA_MAX_M + 10 }));
  const r = run(at('attached'), lost);
  assert.deepEqual(r.path, []);
  assert.equal(r.state.state, 'attached');
});

test('unavailable clears the pending dwell instead of letting wall time serve it', () => {
  const d = ATTACH_EDGE - 0.5;
  const ticks = [
    ...hold(0, 2, d), // dwell starts at t = 0
    { ...tick(2000, d), sigma: SIGMA_MAX_M + 10 }, // one unusable fix
    tick(3000, d), // 3000 - 0 > 2500, so a frozen timer would fire here
  ];
  const r = run(at('pulling'), ticks);
  assert.deepEqual(r.path, [], 'a dwell was served by elapsed time with no evidence in it');
  assert.equal(r.state.heldSince, 3000, 'and the restart is timed from the first good fix');
});

test('cooldown still expires while unavailable — it reads no position', () => {
  const r = run(at('cooldown'), [{ ...tick(T_COOL, 0), sigma: SIGMA_MAX_M + 10 }]);
  assert.deepEqual(r.path, ['cooldown->idle']);
});

// ---------------------------------------------------------------------------------------
// Event rows
// ---------------------------------------------------------------------------------------

test('every event carries what attach_event cannot reconstruct later', () => {
  const r = run(at('idle'), [tick(0, 6, { speed: 0.3, stepsSincePrev: 1 })]);
  const e = r.events[0];
  assert.ok(e);
  assert.equal(e.agentId, 'a1');
  assert.equal(e.dM, 6);
  assert.equal(e.rM, 8);
  assert.equal(e.sigmaM, SIGMA);
  assert.equal(e.speedMps, 0.3);
  assert.equal(e.mode, 'auto');
  assert.equal(e.thermalState, null);
  // sigma in particular comes from a rolling window of fixes that is gone by the time
  // anyone queries the row, which is why doc 02 put it on the table in the first place
  assert.equal(e.pContainment, containment(6, 8, SIGMA));
  assert.deepEqual(e.tunables, DEFAULTS);
});

test('p_containment is measured at R in every row, including a G5 break', () => {
  const far = DETACH_EDGE + 1;
  const n = Math.ceil(T_EXIT / TICK_MS) + 1;
  const r = run(at('stretching'), hold(0, n, far, { stepsSincePrev: 2 }));
  const e = r.events[0];
  assert.ok(e);
  assert.equal(e.gate, 'G5');
  assert.equal(e.pContainment, containment(far, AGENT.radiusM, SIGMA));
  assert.notEqual(e.pContainment, containment(far, EXIT_RATIO * AGENT.radiusM, SIGMA));
});

test('no event is a self-transition — attach_event has a CHECK that would reject it', () => {
  // `check (from_state <> to_state)` in db/001_phase1.up.sql. A reducer that emitted a row
  // for "still attached" would pass every test here and fail on the first insert.
  const ticks = [
    ...hold(0, 6, 1, { speed: 0 }),
    ...hold(6000, 10, 40, { stepsSincePrev: 3 }),
    ...hold(16000, 40, 0, { speed: 0 }),
  ];
  const r = run(initial(0), ticks);
  assert.ok(r.events.length >= 4, `only ${r.events.length} events — did the track stop working?`);
  for (const e of r.events) assert.notEqual(e.fromState, e.toState);
});

test('at most one transition per tick', () => {
  // two rows at one instant for one user would be unorderable by any reader of the table
  const ticks = [
    ...hold(0, 6, 1, { speed: 0 }), // idle -> pulling -> attached
    ...hold(6000, 10, 40, { stepsSincePrev: 3 }), // -> stretching -> cooldown
    ...hold(16000, 40, 0, { speed: 0 }), // cooldown -> idle -> pulling -> attached
  ];
  let state = initial(0);
  for (const k of ticks) {
    const r = step(state, k, AGENT, DEFAULTS);
    assert.ok(r.events.length <= 1, `${r.events.length} events at t = ${k.t}`);
    state = r.state;
  }
});

// ---------------------------------------------------------------------------------------
// Argument checking
// ---------------------------------------------------------------------------------------

test('time going backwards throws rather than silently stalling', () => {
  // every gate is a subtraction against `since`; a clock step back returns negative
  // durations and the machine just looks sleepy, which is the worst kind of wrong
  assert.throws(() => step(at('idle', 5000), tick(4000, 1), AGENT, DEFAULTS), /backwards/);
});

test('an impossible tick throws rather than producing a plausible row', () => {
  assert.throws(() => step(at('idle'), tick(NaN, 1), AGENT, DEFAULTS), RangeError);
  assert.throws(() => step(at('idle'), tick(0, -1), AGENT, DEFAULTS), RangeError);
  assert.throws(() => step(at('idle'), tick(0, 1, { speed: -1 }), AGENT, DEFAULTS), RangeError);
  assert.throws(
    () => step(at('idle'), tick(0, 1, { stepsSincePrev: -2 }), AGENT, DEFAULTS),
    RangeError,
  );
  assert.throws(() => step(at('idle'), tick(0, 1), { id: 'x', radiusM: 0 }, DEFAULTS), RangeError);
});

test('initial needs a timestamp, and says why if it does not get one', () => {
  assert.equal(initial(1000).since, 1000);
  assert.equal(initial(1000).state, 'idle');
  assert.throws(() => initial(NaN), RangeError);
});

// ---------------------------------------------------------------------------------------
// Tunables are read, not imported
// ---------------------------------------------------------------------------------------

test('a per-agent row actually changes the decision', () => {
  // the failure FG-16 §Done-when names: a reducer that imported constants.ts would read
  // the defaults for every agent and quietly ignore agent_bubble. Every tunable the
  // reducer consumes gets moved here, so an import would have to fail at least one.
  const d = ATTACH_EDGE - 0.5;
  const patient: Tunables = { ...DEFAULTS, dwellMs: 20000 };
  const eager: Tunables = { ...DEFAULTS, dwellMs: 0 };

  assert.deepEqual(run(at('pulling'), hold(0, 6, d), AGENT, patient).path, []);
  assert.deepEqual(run(at('pulling'), hold(0, 1, d), AGENT, eager).path, ['pulling->attached']);

  // containment(12, 8, 2) is 0.0178 — well under the 0.35 default, over a 0.01 row
  const chatty: Tunables = { ...DEFAULTS, notifyThreshold: 0.01 };
  assert.deepEqual(run(at('idle'), [tick(0, 12)], AGENT, DEFAULTS).path, []);
  assert.deepEqual(run(at('idle'), [tick(0, 12)], AGENT, chatty).path, ['idle->pulling']);

  const fast: Tunables = { ...DEFAULTS, vAttachMps: 5 };
  const walk = hold(0, 6, d, { speed: 2 });
  assert.deepEqual(run(at('pulling'), walk, AGENT, DEFAULTS).path, []);
  assert.deepEqual(run(at('pulling'), walk, AGENT, fast).path, ['pulling->attached']);

  const brief: Tunables = { ...DEFAULTS, cooldownMs: 0 };
  assert.deepEqual(run(at('cooldown'), [tick(0, 0)], AGENT, brief).path, ['cooldown->idle']);

  const loose: Tunables = { ...DEFAULTS, exitRatio: 1.01, exitMs: 0, stepsBreak: 1 };
  assert.deepEqual(run(at('stretching'), [tick(0, 30, { stepsSincePrev: 4 })], AGENT, loose).path, [
    'stretching->cooldown',
  ]);

  const sloppy: Tunables = { ...DEFAULTS, floorRatio: 100 };
  assert.deepEqual(run(at('pulling'), hold(0, 6, 0), AGENT, sloppy).path, [], 'floorRatio ignored');

  const blind: Tunables = { ...DEFAULTS, sigmaMaxM: 0.5 };
  assert.deepEqual(run(at('idle'), [tick(0, 0)], AGENT, blind).path, [], 'sigmaMaxM ignored');

  const steppy: Tunables = { ...DEFAULTS, stepsBreak: 1000 };
  const far = hold(0, 20, DETACH_EDGE + 1, { stepsSincePrev: 2 });
  assert.deepEqual(run(at('stretching'), far, AGENT, steppy).path, []);

  const slow: Tunables = { ...DEFAULTS, exitMs: 600000 };
  assert.deepEqual(run(at('stretching'), far, AGENT, slow).path, []);
});

// ---------------------------------------------------------------------------------------
// The two that are the actual claim
// ---------------------------------------------------------------------------------------

/** Deterministic normal noise. mulberry32 + Box-Muller, as `rice.test.ts` uses. */
function noise(seed: number): () => number {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return () => {
    const r = Math.sqrt(-2 * Math.log(1 - u()));
    return r * Math.cos(2 * Math.PI * u());
  };
}

/**
 * A user standing still at `trueD`, observed through 2-D Gaussian noise of width `sigma`.
 * The observed `d` is the distance from a jittered estimate to the centre — which is the
 * quantity the reducer is handed, and the quantity that wanders even though the user does
 * not. G1 would damp this upstream; here it arrives raw, on purpose.
 */
function stationaryTrack(trueD: number, n: number, seed: number): Tick[] {
  const g = noise(seed);
  return Array.from({ length: n }, (_, i) => {
    const x = trueD + g() * SIGMA;
    const y = g() * SIGMA;
    return tick(i * TICK_MS, Math.hypot(x, y), { speed: 0, stepsSincePrev: 0 });
  });
}

/** The agent's anchor, for the tracks that arrive as raw fixes rather than as `d`. */
const ANCHOR = { lat: 12.9716, lon: 77.5946 };

/**
 * {@link stationaryTrack}, as the raw fixes it came from: same seed, same draws in the same
 * order, so the raw and filtered runs below are the same eight users. W3C accuracy that
 * normalises to exactly `SIGMA`, so the pipeline's fallback sigma is the raw track's sigma.
 */
function stationaryFixes(
  trueD: number,
  n: number,
  seed: number,
  steps: number | null = 0,
): RawFix[] {
  const g = noise(seed);
  return Array.from({ length: n }, (_, i) => {
    const x = trueD + g() * SIGMA;
    const y = g() * SIGMA;
    return {
      t: i * TICK_MS,
      ...fromLocal(ANCHOR, { x, y }),
      accuracyM: SIGMA * SIGMA_FALLBACK_DIV,
      accuracyConvention: 'w3c',
      speedMps: 0,
      stepsSincePrev: steps,
    };
  });
}

/**
 * Raw fixes through `@flowgen/fix-pipeline` (G0, G1) and into this reducer — the order doc
 * 02 G6 draws. `tickFor`'s output goes straight into `step`, so `tsc` fails here if the
 * pipeline's tick shape and {@link Tick} ever diverge.
 */
function runFiltered(from: AttachState, fixes: RawFix[], agent = AGENT) {
  let p = pipelineInitial();
  const ticks: Tick[] = [];
  for (const f of fixes) {
    const r = ingest(p, f);
    p = r.state;
    if (r.estimate) ticks.push(tickFor(r.estimate, ANCHOR));
  }
  return run(from, ticks, agent);
}

test('a stationary user never detaches, wherever they are standing', () => {
  // FG-16's first done-when, corrected. It was written as "zero transitions", and that is
  // not something this package can deliver — see the next test. What it *can* deliver, and
  // what matters to a user mid-sentence, is that nobody is ever hung up on for standing
  // still. 8 seeds x 20 minutes x 5 distances, raw fixes, no step filter in front: zero.
  for (const trueD of [0, 1, 3, 5, AGENT.radiusM]) {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const r = run(at('attached'), stationaryTrack(trueD, 1200, seed));
      const detaches = r.path.filter((p) => p === 'stretching->cooldown');
      assert.deepEqual(detaches, [], `d = ${trueD} m, seed ${seed} detached on drift`);
    }
  }
});

test('the reducer alone cannot make a stationary user quiet — G1 is what does that', () => {
  // Doc 02 calls G1 the highest-value gate. This is the number behind that sentence, and
  // it is the reason FG-16's "zero transitions" done-when was asking the wrong component.
  //
  // A user standing 3 m off-centre in an 8 m agent, sigma = 2 m. The *user* never moves;
  // the estimate does, and 2.5-sigma excursions past the radius are routine over 20
  // minutes. Each one thins the audio and brings it back.
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
  const raw = SEEDS.reduce(
    (n, seed) => n + run(at('attached'), stationaryTrack(3, 1200, seed)).events.length,
    0,
  );

  // The same eight users through the real fix pipeline (FG-38): G0, then G1 freezing the
  // stationary *mean* and measuring sigma from the scatter. This replaced a three-line
  // stand-in that latched a single fix.
  const filtered = SEEDS.reduce(
    (n, seed) => n + runFiltered(at('attached'), stationaryFixes(3, 1200, seed)).events.length,
    0,
  );

  // The counterfactual stays asserted, exactly, so that if G1 ever stops working this test
  // says what it cost rather than just going red: 166 transitions, every one of them audio
  // thinning and recovering for a user who did not move.
  assert.equal(raw, 166, `the raw stream changed — was 166 transitions, now ${raw}`);
  assert.equal(filtered, 0, `the stationary freeze no longer silences the drift: ${filtered}`);

  // And with no pedometer the freeze cannot engage — `stepsSincePrev: null` is "unknown",
  // not "still" — so the same users cost exactly what G1 saves. That is the price of a
  // platform without a step source, and why doc 02 resolved to native pedometers.
  const blind = SEEDS.reduce(
    (n, seed) =>
      n + runFiltered(at('attached'), stationaryFixes(3, 1200, seed, null)).events.length,
    0,
  );
  assert.equal(blind, raw, `no pedometer cost ${blind} transitions, not the raw ${raw}`);
});

test('through the pipeline, what is left is the settling window, and it is measured', () => {
  // The grid FG-16 ran for detaches, run for *transitions*, raw against filtered. G1 only
  // engages once no steps have been counted for T_STILL — doc 02 G6's "steps in last 3 s",
  // which covers pedometer latency — so the first three fixes of a track pass through raw.
  // Every filtered transition below the radius is in that window; none after it.
  //
  //   d      raw    filtered   last filtered transition
  //   0 m       6      0       —
  //   1 m      20      0       —
  //   3 m     166      0       —
  //   5 m    1409      4       inside the first T_STILL
  //   7 m    1888      6       inside the first T_STILL
  //   8 m     910     10       t = 301 s — the mean converges on d = R, a coin toss by definition
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
  const expected: Array<[number, number]> = [[0, 0], [1, 0], [3, 0], [5, 4], [AGENT.radiusM - 1, 6]];
  for (const [trueD, want] of expected) {
    let total = 0;
    for (const seed of SEEDS) {
      let p = pipelineInitial();
      let state = at('attached');
      for (const f of stationaryFixes(trueD, 1200, seed)) {
        const r = ingest(p, f);
        p = r.state;
        if (!r.estimate) continue;
        const k = tickFor(r.estimate, ANCHOR);
        const out = step(state, k, AGENT, DEFAULTS);
        state = out.state;
        total += out.events.length;
        if (k.t >= T_STILL_MS) {
          assert.deepEqual(out.events, [], `d = ${trueD} m, seed ${seed}: transition at t = ${k.t} after G1 engaged`);
        }
      }
    }
    assert.equal(total, want, `d = ${trueD} m: ${total} filtered transitions, measured ${want}`);
  }

  // on the radius itself: 910 raw, 10 filtered. Not zero, and not claimed to be.
  const onRadius = SEEDS.reduce(
    (n, seed) => n + runFiltered(at('attached'), stationaryFixes(AGENT.radiusM, 1200, seed)).events.length,
    0,
  );
  assert.equal(onRadius, 10);
});

test('through the pipeline, a user who walks away still detaches exactly once', () => {
  // G1 must not freeze a walker. The same walk as below, as raw fixes with a cadence.
  const g = noise(99);
  const walk: RawFix[] = Array.from({ length: 60 }, (_, i) => ({
    t: i * TICK_MS,
    ...fromLocal(ANCHOR, { x: 1.4 * i + g() * SIGMA, y: g() * SIGMA }),
    accuracyM: SIGMA * SIGMA_FALLBACK_DIV,
    accuracyConvention: 'w3c',
    speedMps: 1.4,
    stepsSincePrev: 2,
  }));
  const r = runFiltered(at('attached'), walk);
  assert.deepEqual(r.path, ['attached->stretching', 'stretching->cooldown', 'cooldown->idle']);
});

test('the asymmetric band cuts boundary flips several-fold, and does not remove them', () => {
  // What the band is worth, measured, so the claim in `reducer.ts` is not just a story.
  // It does not make the boundary quiet — it makes it ~5x quieter for free, and moves the
  // worst case inward from `d = R` to the attach edge. Only G1 above makes it quiet.
  let asymmetric = 0;
  let symmetric = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const ticks = stationaryTrack(AGENT.radiusM, 1200, seed);
    asymmetric += run(at('attached'), ticks).events.length;

    // the same track against a `d <= R` return rule, which is what the band replaced
    let attached = true;
    for (const k of ticks) {
      if (attached ? k.d > AGENT.radiusM : k.d <= AGENT.radiusM) {
        attached = !attached;
        symmetric++;
      }
    }
  }
  const ratio = symmetric / asymmetric;
  assert.ok(ratio > 4, `the band is only worth ${ratio.toFixed(2)}x — has P_ATTACH moved?`);
  assert.ok(asymmetric > 0, 'the band silenced the boundary, which would be too good to be true');
});

test('a user who walks away produces exactly one detach', () => {
  // FG-16's second done-when. Start attached at the centre, walk out at 1.4 m/s with a
  // real cadence, for a full minute — long enough to clear the exit ring, serve the exit
  // dwell, and then sit out the cooldown, which is why `cooldown -> idle` is in the path.
  const g = noise(99);
  const walk: Tick[] = Array.from({ length: 60 }, (_, i) => {
    const trueD = 1.4 * i;
    const x = trueD + g() * SIGMA;
    const y = g() * SIGMA;
    return tick(i * TICK_MS, Math.hypot(x, y), { speed: 1.4, stepsSincePrev: 2 });
  });

  const r = run(at('attached'), walk);
  assert.deepEqual(r.path, ['attached->stretching', 'stretching->cooldown', 'cooldown->idle']);
  assert.equal(r.events.filter((e) => e.gate === 'G5').length, 1, 'more than one detach');
  assert.equal(r.state.state, 'idle', 'and it did not re-attach from 80 m away');

  // and the detach lands where the geometry says it should: past the exit ring, not at R
  const broke = r.events[1];
  assert.ok(broke);
  assert.ok(broke.dM > DETACH_EDGE, `broke at ${broke.dM.toFixed(1)} m, ring is ${DETACH_EDGE}`);
  assert.ok(containment(broke.dM, EXIT_RATIO * AGENT.radiusM, SIGMA) <= P_DETACH);
});

test('a full approach, stay and departure walks the whole machine once', () => {
  // the shape the simulator will replay, end to end, with no state pre-set
  const approach = Array.from({ length: 20 }, (_, i) =>
    tick(i * TICK_MS, Math.max(0, 25 - 1.4 * i), { speed: i < 18 ? 1.4 : 0, stepsSincePrev: 2 }),
  );
  const stay = hold(20000, 10, 1, { speed: 0, stepsSincePrev: 0 });
  const leave = Array.from({ length: 30 }, (_, i) =>
    tick(30000 + i * TICK_MS, 1 + 1.4 * i, { speed: 1.4, stepsSincePrev: 2 }),
  );
  const done = hold(60000, Math.ceil(T_COOL / TICK_MS) + 1, 60, { speed: 0 });

  const r = run(initial(0), [...approach, ...stay, ...leave, ...done]);
  assert.deepEqual(r.path, [
    'idle->pulling',
    'pulling->attached',
    'attached->stretching',
    'stretching->cooldown',
    'cooldown->idle',
  ]);
  assert.deepEqual(
    r.events.map((e) => e.gate),
    ['G2', 'G3', 'G4', 'G5', 'G6'],
  );
});
