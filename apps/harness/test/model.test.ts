import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { containment, fromLocal } from '@flowgen/attach-core';
import type { Tunables } from '@flowgen/attach-state';
import { DEFAULT_POLICY } from '@flowgen/earcon';
import { DEFAULT_CONFIG } from '@flowgen/fix-pipeline';
import {
  DEFAULT_TUNABLES,
  fromSyntheticRun,
  run,
  serializeWalk,
  setup,
  withOverrides,
  type SimFix,
  type TimedTransition,
} from '@flowgen/sim';
import { generate, PATTERN_IDS, type SyntheticRun } from '@flowgen/synth-fixes';
import {
  advance,
  ANCHOR,
  clampIndex,
  frameView,
  indexAtOrBefore,
  KNOBS,
  loadSynthetic,
  loadWalkText,
  markers,
  nearestIndex,
  nextMarker,
  overridesFrom,
  pathFor,
  pExitSeries,
  simulate,
  spans,
  tOfX,
  xOfT,
  type SynthSpec,
} from '../model.ts';

/**
 * The harness's non-drawing half. The test FG-19 asked for by name is the first one: what
 * the harness displays as transitions is exactly what `run()` computes, for a seeded
 * pattern, built here without going through anything the harness wrote.
 */

const LOITER: SynthSpec = { pattern: 'boundary_loiter', seed: 7, sigmaM: 2, radiusM: 8 };

/** The independent path: generate, map rows to SimFix by hand, `run` — the CLI's recipe. */
function direct(spec: SynthSpec): { fixes: SimFix[]; synth: SyntheticRun } {
  const synth = generate({ path: pathFor(spec), anchor: ANCHOR, seed: spec.seed, sigma: spec.sigmaM });
  const fixes = synth.fixes.map((f) => ({
    t: f.t,
    lat: f.lat,
    lon: f.lon,
    accuracyM: f.accuracyM,
    accuracyConvention: synth.accuracyConvention,
    speedMps: f.speedMps,
    stepsSincePrev: f.stepsSincePrev,
    source: f.source,
  }));
  return { fixes, synth };
}
const SETUP = (R: number) => setup([{ id: 'a1', ...ANCHOR, radiusM: R, tunables: { ...DEFAULT_TUNABLES } }]);

/** What the harness shows, read back off its own view of every frame. */
function displayedTransitions(sim: ReturnType<typeof simulate>): TimedTransition[] {
  const out: TimedTransition[] = [];
  for (let i = 0; i < sim.result.frames.length; i++) {
    const v = frameView(sim, i);
    const ev = v.agents[0]!.transition;
    if (ev) out.push({ ...ev, t: sim.result.frames[i]!.t, i });
  }
  return out;
}

test('FG-19: displayed transitions for a seeded boundary_loiter equal run()’s, exactly', () => {
  const sim = simulate(loadSynthetic(LOITER), {});
  const { fixes } = direct(LOITER);
  const expected = run(SETUP(8), fixes).transitions;
  assert.ok(expected.length > 0, 'the loiter attaches, so there is something to compare');
  assert.deepEqual(displayedTransitions(sim), expected);
  // and the timeline's transition markers sit on the same fixes, in the same order
  assert.deepEqual(
    markers(sim.result).filter((m) => m.kind === 'transition').map((m) => m.i),
    expected.map((e) => e.i),
  );
});

test('…and still equal after a live tunable edit, which is withOverrides and nothing else', () => {
  const loaded = loadSynthetic(LOITER);
  const base = simulate(loaded, {});
  const { fixes } = direct(LOITER);
  // the edit that makes G1's value obvious: never freeze within ten minutes
  const o = overridesFrom(base.setup, 'a1', { 'pipeline.tStillMs': 600_000, 'tunables.dwellMs': 4000 });
  assert.deepEqual(o, { tunables: { dwellMs: 4000 }, pipeline: { tStillMs: 600_000 } });
  const edited = simulate(loaded, o);
  const expected = run(withOverrides(SETUP(8), o), fixes).transitions;
  assert.deepEqual(displayedTransitions(edited), expected);
  assert.ok(expected.length > 10 * base.result.transitions.length, `G1 off flickers: ${base.result.transitions.length} -> ${expected.length}`);
});

test('README’s G1 demonstration is what the harness shows (doc 08 Invariant C)', () => {
  // The README quotes these numbers, and a sentence that describes a number is a copy of it.
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  const loaded = loadSynthetic(LOITER);
  const base = simulate(loaded, {});
  const off = simulate(loaded, overridesFrom(base.setup, 'a1', { 'pipeline.tStillMs': 600_000 }));
  const rearm = off.result.earconEvents.filter((e) => e.suppressedBy === 'rearm').length;
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  assert.ok(readme.includes(`Transitions go from ${base.result.transitions.length} to ${off.result.transitions.length}`));
  assert.ok(readme.includes(`suppresses ${words[rearm]} re-entries as \`rearm\``), `rearm = ${rearm}`);
  const s = (t: number): number => (t - off.result.frames[0]!.t) / 1000;
  const attaches = off.result.transitions.filter((e) => e.fromState === 'pulling' && e.toState === 'attached');
  assert.equal(attaches.length, 1);
  assert.ok(readme.includes(`For the first ${s(attaches[0]!.t)} s`), `first attach at ${s(attaches[0]!.t)} s`);
  const recoveries = off.result.transitions.filter((e) => e.fromState === 'stretching' && e.toState === 'attached');
  assert.ok(readme.includes(`recover ${recoveries.length} times`), `recoveries ${recoveries.length}`);
  const firstFrozen = off.result.frames.findIndex((f) => f.estimate?.still === 'frozen');
  assert.ok(readme.includes(`until G1 freezes at ${s(off.result.frames[firstFrozen]!.t)} s`));
  assert.ok(off.result.transitions.at(-1)!.i < firstFrozen, 'and nothing moves after it');
  assert.ok(readme.includes('No detach in any of it'));
  assert.equal(off.result.transitions.filter((e) => e.toState === 'cooldown').length, 0);
});

test('every pattern: displayed transitions and earcon markers are run()’s, at two seeds and σ', () => {
  for (const pattern of PATTERN_IDS) {
    for (const [seed, sigmaM] of [[1, 2], [11, 4]] as const) {
      const spec = { pattern, seed, sigmaM, radiusM: 8 };
      const sim = simulate(loadSynthetic(spec), {});
      const r = run(SETUP(8), direct(spec).fixes);
      assert.deepEqual(displayedTransitions(sim), r.transitions, `${pattern}/${seed}`);
      assert.deepEqual(
        markers(sim.result)
          .filter((m) => m.kind === 'chime' || m.kind === 'suppressed')
          .map((m) => [m.i, m.agentId, m.kind === 'chime' ? null : m.label]),
        r.earconEvents.map((e) => [e.i, e.agentId, e.suppressedBy]),
        `${pattern}/${seed} earcon`,
      );
    }
  }
});

test('the setup the panel shows is the setup that ran', () => {
  const loaded = loadSynthetic(LOITER);
  const sim = simulate(loaded, { agents: { a1: { radiusM: 10 } }, tunables: { exitRatio: 2 } });
  const again = run(sim.setup, direct(LOITER).fixes);
  assert.deepEqual(again.transitions, sim.result.transitions);
  assert.equal(sim.setup.agents[0]!.radiusM, 10);
  assert.equal(sim.setup.agents[0]!.tunables.exitRatio, 2);
});

test('a walk file loads to the same run as the synthetic it was exported from, minus truth', () => {
  const syn = loadSynthetic({ pattern: 'walk_away_return', seed: 7, sigmaM: 2, radiusM: 8 });
  const file = loadWalkText(serializeWalk(syn.walk), 'x.walk.json');
  assert.equal(file.truth, null);
  assert.ok(syn.truth && syn.truth.length === syn.walk.sessions[0]!.fixes.length);
  assert.deepEqual(simulate(file, {}).result.transitions, simulate(syn, {}).result.transitions);
  assert.throws(() => loadWalkText('{"schema":"flowgen.walk.v2"}', 'bad.json'), /schema/);
  assert.throws(() => loadWalkText(serializeWalk(syn.walk), 'x', 'nope'), /no session nope/);
});

test('frameView: p is the frame’s, p_exit is G5’s containment, the hold is the reducer’s clock', () => {
  const sim = simulate(loadSynthetic({ pattern: 'walk_away_return', seed: 7, sigmaM: 2, radiusM: 8 }), {});
  const pX = pExitSeries(sim);
  let sawG3 = false;
  let sawG5 = false;
  sim.result.frames.forEach((f, i) => {
    const v = frameView(sim, i);
    const a = v.agents[0]!;
    const fa = f.agents[0]!;
    assert.equal(a.p, fa.p);
    assert.equal(a.state, fa.state);
    assert.equal(a.exitRadiusM, 1.6 * 8);
    assert.equal(a.pExit, fa.tick ? containment(fa.tick.d, 1.6 * 8, fa.tick.sigma) : null);
    assert.equal(a.pExit, pX[i]);
    if (a.hold) {
      assert.equal(a.hold.heldS, (f.t - fa.heldSince!) / 1000);
      if (a.hold.gate === 'G3') sawG3 = true;
      if (a.hold.gate === 'G5') sawG5 = (assert.equal(a.hold.steps, fa.stepsHeld), true);
    }
    // the estimate is drawn with the pipeline's σ, and the truth with the generator's
    assert.equal(v.estimate?.sigmaM, f.estimate?.sigmaM);
    assert.equal(v.truth?.sigmaM, 2);
    if (a.edges) assert.ok(a.edges.attachM < 8 && a.edges.earconM > a.edges.attachM && a.edges.detachM > 8);
  });
  assert.ok(sawG3 && sawG5, 'both dwell clocks are shown at some point');
  // in-state time restarts at each transition
  const t = sim.result.transitions[1]!;
  assert.equal(frameView(sim, t.i).agents[0]!.inStateS, 0);
  assert.equal(frameView(sim, t.i + 3).agents[0]!.inStateS, 3);
});

test('a G0 rejection is shown: no estimate, the raw fix, a marker with the reason', () => {
  const syn = generate({ path: pathFor({ ...LOITER, pattern: 'standing_still' }), anchor: ANCHOR, seed: 3, sigma: 2 });
  Object.assign(syn.fixes[30]!, fromLocal(ANCHOR, { x: 300, y: 0 }));
  const walk = fromSyntheticRun(syn, SETUP(8));
  const sim = simulate({ walk, sessionId: walk.sessions[0]!.id, truth: syn.truth, origin: 'spike' }, {});
  const v = frameView(sim, 30);
  assert.equal(v.estimate, null);
  assert.equal(v.rejected?.reason, 'impossible');
  assert.ok(Math.abs(v.raw.x - 300) < 1e-6 && Math.abs(v.raw.y) < 1e-6);
  assert.equal(v.agents[0]!.p, null);
  const m = markers(sim.result).filter((x) => x.kind === 'rejected');
  assert.deepEqual(m.map((x) => x.i), [30]);
  assert.match(m[0]!.detail, /impossible/);
});

test('G1 frozen is on the frames the timeline paints', () => {
  const sim = simulate(loadSynthetic(LOITER), {});
  const frozen = spans(sim.result.frames.map((f) => f.estimate?.still ?? null)).filter((s) => s.value === 'frozen');
  assert.ok(frozen.length >= 1 && frozen[0]!.to - frozen[0]!.from > 1000, 'a stationary loiter is frozen almost throughout');
});

// --- knobs ----------------------------------------------------------------------------

test('every tunable the runner reads has a knob; the two it does not read have none', () => {
  const ids = new Set(KNOBS.map((k) => k.id));
  for (const k of Object.keys(DEFAULT_TUNABLES) as Array<keyof Tunables>) {
    const unread = k === 'tickHzActive' || k === 'tickHzIdle';
    assert.equal(ids.has(`tunables.${k}`), !unread, k);
  }
  // σ's fallback divisor is per user: one knob, through the tunable, which also sets the pipeline's
  for (const k of Object.keys(DEFAULT_CONFIG)) assert.equal(ids.has(`pipeline.${k}`), k !== 'sigmaFallbackDiv', k);
  for (const k of Object.keys(DEFAULT_POLICY)) assert.ok(ids.has(`earcon.${k}`), k);
  assert.ok(ids.has('radiusM'));
  assert.equal(ids.size, KNOBS.length, 'no duplicate knob ids');
});

test('overridesFrom: untouched is {}, equal-to-base is dropped, each knob lands where withOverrides reads it', () => {
  const base = simulate(loadSynthetic(LOITER), {}).setup;
  assert.deepEqual(overridesFrom(base, 'a1', {}), {});
  assert.deepEqual(overridesFrom(base, 'a1', { 'tunables.dwellMs': DEFAULT_TUNABLES.dwellMs }), {});
  assert.deepEqual(overridesFrom(base, 'a1', { radiusM: 12 }), { agents: { a1: { radiusM: 12 } } });
  assert.deepEqual(overridesFrom(base, 'a1', { 'earcon.sessionBudget': 1 }), { earcon: { sessionBudget: 1 } });
  assert.deepEqual(overridesFrom(base, 'a1', {}, true), { exitedCountsAsIgnored: true });
  assert.deepEqual(overridesFrom(base, 'a1', {}, false), {});
  assert.deepEqual(overridesFrom(base, 'a1', { 'tunables.notifyThreshold': Number.NaN }), {});
  const div = withOverrides(base, overridesFrom(base, 'a1', { 'tunables.sigmaFallbackDiv': 1.51 }));
  assert.equal(div.pipeline.sigmaFallbackDiv, 1.51, 'the divisor reaches the pipeline, the only place σ is computed');
  // every knob, written then read back, round-trips through withOverrides
  for (const k of KNOBS) {
    const v = k.read(base, 'a1') + k.step;
    assert.equal(k.read(withOverrides(base, k.write(v, 'a1')), 'a1'), v, k.id);
  }
});

// --- scrubbing ------------------------------------------------------------------------

test('clampIndex rounds and clamps; an empty walk is index 0', () => {
  assert.equal(clampIndex(-3, 10), 0);
  assert.equal(clampIndex(4.4, 10), 4);
  assert.equal(clampIndex(4.6, 10), 5);
  assert.equal(clampIndex(99, 10), 9);
  assert.equal(clampIndex(5, 0), 0);
});

test('time to index: at-or-before, nearest, and a gap in the recording', () => {
  const ts = [0, 1000, 2000, 10_000, 11_000];
  assert.equal(indexAtOrBefore(ts, -5), 0);
  assert.equal(indexAtOrBefore(ts, 0), 0);
  assert.equal(indexAtOrBefore(ts, 1999), 1);
  assert.equal(indexAtOrBefore(ts, 9_999), 2, 'inside the gap, the last fix before it');
  assert.equal(indexAtOrBefore(ts, 50_000), 4);
  assert.equal(nearestIndex(ts, 5_999), 2);
  assert.equal(nearestIndex(ts, 6_001), 3);
  assert.equal(nearestIndex(ts, 6_000), 2, 'a tie goes to the earlier fix');
  assert.equal(indexAtOrBefore([], 5), 0);
});

test('timeline x is time, and round-trips', () => {
  assert.equal(xOfT(5000, 0, 10_000, 800), 400);
  assert.equal(tOfX(400, 0, 10_000, 800), 5000);
  assert.equal(tOfX(-50, 0, 10_000, 800), 0, 'clamped left');
  assert.equal(tOfX(900, 0, 10_000, 800), 10_000, 'clamped right');
  assert.equal(xOfT(7, 7, 7, 800), 0, 'one-fix walk');
  for (const x of [0, 13, 399.5, 800]) assert.ok(Math.abs(xOfT(tOfX(x, 3, 9_003, 800), 3, 9_003, 800) - x) < 1e-9);
});

test('playback advances in walk time: 1× is real time, 10× ten times that, and it stops at the end', () => {
  const ts = Array.from({ length: 61 }, (_, i) => i * 1000); // a minute at 1 Hz
  assert.deepEqual(advance(ts, 0, 1000, 1), { playheadT: 1000, i: 1, done: false });
  assert.deepEqual(advance(ts, 0, 999, 1), { playheadT: 999, i: 0, done: false }, 'a frame only when its time comes');
  assert.deepEqual(advance(ts, 5000, 1500, 10), { playheadT: 20_000, i: 20, done: false });
  assert.deepEqual(advance(ts, 59_000, 34, 30), { playheadT: 60_000, i: 60, done: true });
  // accumulating many short animation frames lands where one long one does
  let p = 0;
  for (let k = 0; k < 50; k++) p = advance(ts, p, 20, 4).playheadT; // 50 animation frames of 20 ms
  assert.equal(indexAtOrBefore(ts, p), advance(ts, 0, 1000, 4).i);
});

test('jump to next / previous event', () => {
  const sim = simulate(loadSynthetic({ pattern: 'walk_away_return', seed: 7, sigmaM: 2, radiusM: 8 }), {});
  const ms = markers(sim.result);
  const is = [...new Set(ms.map((m) => m.i))];
  assert.equal(nextMarker(ms, -1, 1), is[0]);
  assert.equal(nextMarker(ms, is[0]!, 1), is[1]);
  assert.equal(nextMarker(ms, is[1]!, -1), is[0]);
  assert.equal(nextMarker(ms, is[0]!, -1), null);
  assert.equal(nextMarker(ms, is.at(-1)!, 1), null);
  assert.equal(nextMarker(ms, -1, 1, ['rejected']), null, 'no G0 rejections in a clean synthetic walk');
});

test('spans groups runs of equal values and skips nulls', () => {
  assert.deepEqual(spans(['a', 'a', 'b', null, 'b', 'b']), [
    { from: 0, to: 1, value: 'a' },
    { from: 2, to: 2, value: 'b' },
    { from: 4, to: 5, value: 'b' },
  ]);
  assert.deepEqual(spans([]), []);
});

test('loadSynthetic refuses what generate would choke on, in words', () => {
  assert.throws(() => loadSynthetic({ ...LOITER, seed: 1.5 }), /seed/);
  assert.throws(() => loadSynthetic({ ...LOITER, sigmaM: 0 }), /σ/);
  assert.throws(() => loadSynthetic({ ...LOITER, radiusM: -1 }), /R/);
  assert.throws(() => loadSynthetic({ ...LOITER, pattern: 'moonwalk' as never }), /unknown pattern/);
});
