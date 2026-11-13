import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromLocal } from '@flowgen/attach-core';
import { initialSimState, run, setup, simStep, withOverrides, type SimFix } from '../src/index.ts';
import { AGENT, ANCHOR, path, SETUP, simFixes, synth, WALKS } from './support.ts';

/**
 * The frame contract FG-19 builds on, and the decisions the runner makes that no package
 * under it does: earcon candidates, earcon outcomes, rejected fixes, overrides.
 */

test('one frame per fix, in order, whatever happened to the fix', () => {
  const fixes = simFixes(synth(WALKS.walk_away_return));
  const r = run(SETUP, fixes);
  assert.equal(r.frames.length, fixes.length);
  r.frames.forEach((f, i) => {
    assert.equal(f.i, i);
    assert.equal(f.t, fixes[i]!.t);
    assert.deepEqual(f.fix, fixes[i]);
    assert.equal(f.agents.length, 1);
    assert.equal(f.agents[0]!.agentId, 'a1');
  });
  // a frame carries what FG-19 draws: estimate and σ with its source, still, p, state
  const f = r.frames[40]!;
  assert.ok(f.estimate && Number.isFinite(f.estimate.sigmaM) && f.estimate.sigmaSource);
  assert.ok(['moving', 'settling', 'frozen', 'unknown'].includes(f.estimate.still));
  assert.ok(f.agents[0]!.p! >= 0 && f.agents[0]!.p! <= 1);
  assert.ok(['auto', 'picker', 'unavailable'].includes(f.agents[0]!.mode!));
  // the frame's state is the state after the fix, so transitions agree with it
  for (const fr of r.frames) {
    const ev = fr.agents[0]!.transitions[0];
    if (ev) assert.equal(ev.toState, fr.agents[0]!.state);
  }
});

test('a G0 rejection is a frame with the reason, no tick, and no state change', () => {
  const fixes = simFixes(synth(WALKS.standing_still)).slice(0, 30);
  const spike: SimFix = { ...fixes[15]!, ...fromLocal(ANCHOR, { x: 400, y: 0 }) }; // 400 m in one second
  const withSpike = [...fixes.slice(0, 15), spike, ...fixes.slice(16)];
  const r = run(SETUP, withSpike);
  const f = r.frames[15]!;
  assert.equal(f.estimate, null);
  assert.equal(f.rejected?.gate, 'G0');
  assert.equal(f.rejected?.reason, 'impossible');
  assert.equal(f.agents[0]!.tick, null);
  assert.equal(f.agents[0]!.p, null);
  assert.deepEqual(f.agents[0]!.transitions, []);
  assert.equal(f.agents[0]!.state, r.frames[14]!.agents[0]!.state);
  assert.deepEqual(f.earcon, { candidates: [], decision: { kind: 'none' }, events: [], outcomes: [] });
});

test('simStep is run, one fix at a time — a live caller and a replay share the path', () => {
  const fixes = simFixes(synth(WALKS.walk_away_return));
  const whole = run(SETUP, fixes);
  let s = initialSimState(SETUP, fixes[0]!.t);
  const frames = fixes.map((f) => {
    const r = simStep(s, f, SETUP);
    s = JSON.parse(JSON.stringify(r.state)); // and the state survives being persisted between fixes
    return r.frame;
  });
  assert.deepEqual(frames, whole.frames);
  assert.deepEqual(s, whole.final);
});

test('a frame carries the machine hold clock, so a dwell can be shown without re-deriving it', () => {
  // FG-19 shows "held 1.4 s of 2.5 s". The reducer owns that clock; the frame copies it out
  // rather than have the harness reconstruct G3/G5's hold rules from p and speed — a second
  // copy of the reducer that would agree with it only until one of them is edited.
  const fixes = simFixes(synth(WALKS.walk_away_return));
  const r = run(SETUP, fixes);
  let s = initialSimState(SETUP, fixes[0]!.t);
  fixes.forEach((f, i) => {
    s = simStep(s, f, SETUP).state;
    const a = r.frames[i]!.agents[0]!;
    const m = s.agents[a.agentId]!;
    assert.equal(a.state, m.state);
    assert.equal(a.heldSince, m.heldSince);
    assert.equal(a.stepsHeld, m.stepsHeld);
  });
  // and both clocks are exercised: a pulling frame mid-dwell, a stretching frame counting steps
  assert.ok(r.frames.some((f) => f.agents[0]!.state === 'pulling' && f.agents[0]!.heldSince !== null));
  assert.ok(r.frames.some((f) => f.agents[0]!.state === 'stretching' && f.agents[0]!.stepsHeld > 0));
});

test('earcon: candidates are idle → pulling entries; a chime resolves as attached or exited', () => {
  const approach = run(SETUP, simFixes(synth(WALKS.straight_approach)));
  const entry = approach.frames.find((f) => f.earcon.candidates.length > 0)!;
  assert.deepEqual(entry.earcon.candidates, ['a1']);
  assert.equal(entry.agents[0]!.transitions[0]?.toState, 'pulling');
  assert.equal(entry.earcon.decision.kind, 'chime');
  assert.deepEqual(
    approach.earconEvents.map((e) => [e.suppressedBy, e.outcome]),
    [[null, 'attached']],
  );
  assert.deepEqual(approach.final.earcon.greeted, ['a1']);

  const pass = run(SETUP, simFixes(synth(WALKS.tangential_pass)));
  assert.deepEqual(pass.earconEvents.map((e) => [e.suppressedBy, e.outcome]), [[null, 'exited']]);
  assert.deepEqual(pass.final.earcon.ignoredCount, {}, 'exited does not count toward ignore-decay by default');
  assert.deepEqual(pass.final.pendingChimes, {});
});

test('exitedCountsAsIgnored turns doc 06 ignore-decay on, and the ladder then fires on it', () => {
  // The pass at notifyThreshold 0.6 flickers across the earcon edge four times. With the
  // cooldown and re-arm out of the way, only ignore-decay can stop the later chimes.
  const fixes = simFixes(synth(WALKS.tangential_pass));
  const base = withOverrides(SETUP, { tunables: { notifyThreshold: 0.6 }, earcon: { cooldownMs: 0, rearmMs: 0 } });
  const off = run(base, fixes);
  const on = run(withOverrides(base, { exitedCountsAsIgnored: true }), fixes);

  assert.deepEqual(off.earconEvents.map((e) => e.suppressedBy ?? e.outcome), ['exited', 'exited', 'exited', 'exited']);
  assert.deepEqual(on.earconEvents.map((e) => e.suppressedBy ?? e.outcome), ['ignored', 'ignored', 'ignored', 'ignored']);
  // the first two are chimes whose outcome was ignored; the last two were suppressed *by* it
  assert.deepEqual(on.earconEvents.map((e) => e.suppressedBy), [null, null, 'ignored', 'ignored']);
  assert.deepEqual(on.final.earcon.ignoredCount, { a1: 2 });
});

test('two overlapping agents: one chime, the other logged, and only the attached one is greeted', () => {
  const near = { ...AGENT, id: 'a2', ...fromLocal(ANCHOR, { x: 0, y: -4 }) };
  const st = setup([AGENT, near]);
  const r = run(st, simFixes(synth(WALKS.straight_approach)));
  const rows = r.earconEvents;
  assert.equal(rows.length, 2, 'both agents were entered, so both were candidates');
  assert.equal(rows.filter((e) => e.suppressedBy === null).length, 1, JSON.stringify(rows));
  assert.ok(rows.filter((e) => e.suppressedBy !== null).every((e) => e.suppressedBy === 'cooldown'));
  assert.deepEqual([...r.final.earcon.greeted].sort(), [...new Set(r.transitions.filter((e) => e.toState === 'attached').map((e) => e.agentId))].sort());
  // every frame has both agents, in setup order
  assert.ok(r.frames.every((f) => f.agents.map((a) => a.agentId).join() === 'a1,a2'));
});

test('withOverrides: per-agent beats all-agent; radius moves; unknown agents are an error', () => {
  const st = setup([AGENT, { ...AGENT, id: 'a2' }]);
  const o = withOverrides(st, { tunables: { dwellMs: 1000 }, agents: { a2: { dwellMs: 9000, radiusM: 12 } } });
  assert.equal(o.agents[0]!.tunables.dwellMs, 1000);
  assert.equal(o.agents[1]!.tunables.dwellMs, 9000);
  assert.equal(o.agents[1]!.radiusM, 12);
  assert.equal(st.agents[1]!.tunables.dwellMs, AGENT.tunables.dwellMs, 'the input setup is not mutated');
  assert.throws(() => withOverrides(st, { agents: { nope: { dwellMs: 1 } } }), /no agent nope/);
});

test('sigmaFallbackDiv: the override reaches the pipeline, and a per-agent value is reported, not silently ignored', () => {
  const fixes = simFixes(synth(WALKS.standing_still)).slice(0, 5);
  const swept = withOverrides(SETUP, { tunables: { sigmaFallbackDiv: 1.5 } });
  assert.equal(swept.pipeline.sigmaFallbackDiv, 1.5);
  const a = run(SETUP, fixes).frames[0]!.estimate!.sigmaM;
  const b = run(swept, fixes).frames[0]!.estimate!.sigmaM;
  assert.ok(Math.abs(b / a - 2.45 / 1.5) < 1e-9, 'the swept divisor is the one σ was computed with');
  assert.deepEqual(run(swept, fixes).warnings, []);

  const perAgent = withOverrides(SETUP, { agents: { a1: { sigmaFallbackDiv: 1.5 } } });
  const r = run(perAgent, fixes);
  assert.equal(r.frames[0]!.estimate!.sigmaM, a, 'per-agent: σ is per user, so the pipeline value stands');
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0]!, /agent a1: agent_bubble\.sigma_fallback_div = 1\.5.*per user/);
});

test('setup refuses duplicate agents and impossible radii', () => {
  assert.throws(() => setup([AGENT, AGENT]), /agent a1 appears twice/);
  assert.throws(() => setup([{ ...AGENT, radiusM: 0 }]), /radiusM must be finite and > 0/);
  assert.deepEqual(path(run(SETUP, []).transitions), []);
});
