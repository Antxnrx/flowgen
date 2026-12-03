import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkV1,
  fixesFromWalk,
  fromSyntheticRun,
  parseWalk,
  replay,
  run,
  serializeWalk,
  setupFromWalk,
  withOverrides,
  type FixSource,
} from '../src/index.ts';
import { masked, path, SETUP, simFixes, synth, WALKS } from './support.ts';

/**
 * FG-20's done-when, one test per clause, in the ticket's order. Every test drives the
 * same five FG-17 patterns the field-walk protocol walks, so a clause that holds here
 * holds on the shapes of walk the archive will actually contain.
 */

test('done-when 1+2: a recorded sequence runs with source = replay, through the identical code path', () => {
  // The same fixes, labelled three ways. If any stage branched on `source`, some frame
  // would differ somewhere other than the label.
  for (const [name, p] of Object.entries(WALKS)) {
    const fixes = simFixes(synth(p));
    const as = (source: FixSource) => run(SETUP, fixes.map((f) => ({ ...f, source })));
    const [live, synthetic, replayed] = [as('live'), as('synthetic'), as('replay')];

    assert.ok(replayed.frames.every((f) => f.source === 'replay' && f.fix.source === 'replay'), name);
    assert.ok(replayed.transitions.length > 0, `${name}: nothing happened, so nothing was compared`);
    assert.deepEqual(replayed.frames.map(masked), live.frames.map(masked), `${name}: replay differs from live`);
    assert.deepEqual(replayed.frames.map(masked), synthetic.frames.map(masked), `${name}: replay differs from synthetic`);
    assert.deepEqual(replayed.transitions, live.transitions, name);
    assert.deepEqual(replayed.earconEvents, live.earconEvents, name);
  }
});

test('done-when 3: deterministic — same input twice, identical transitions and earcon events', () => {
  for (const [name, p] of Object.entries(WALKS)) {
    const w = fromSyntheticRun(synth(p), SETUP);
    const a = replay(w);
    const b = replay(parseWalk(serializeWalk(w)));
    assert.deepEqual(path(b.transitions), path(a.transitions), name);
    assert.deepEqual(b.transitions, a.transitions, name);
    assert.deepEqual(b.earconEvents, a.earconEvents, name);
    assert.deepEqual(b.frames, a.frames, name);
    assert.deepEqual(b.final, a.final, name);
  }
});

test('done-when 4: one walk, a changed threshold, a different outcome', () => {
  // The walk FG-31 calls straight_approach/stop_at_anchor, replayed under two speed gates.
  const w = fromSyntheticRun(synth(WALKS.straight_approach), SETUP);
  const base = replay(w);
  const strict = replay(w, { overrides: { tunables: { vAttachMps: 0.1 } } });

  assert.deepEqual(path(base.transitions), ['23:idle>pulling/G2', '34:pulling>attached/G3']);
  // The synthetic stopped walker's Doppler speed reads Rayleigh(0.1 m/s): mean 0.13, so a
  // 0.1 m/s gate almost never passes and the dwell never completes. Same fixes, no attach.
  assert.deepEqual(path(strict.transitions), ['23:idle>pulling/G2']);
  // and the chime that would have been `attached` is now unresolved
  assert.equal(base.earconEvents[0]?.outcome, 'attached');
  assert.equal(strict.earconEvents[0]?.outcome, null);

  // The headline sweep: doc 06's notify threshold is invented, so try others on one walk.
  const pass = fromSyntheticRun(synth(WALKS.tangential_pass), SETUP);
  const entries = (x: number) =>
    replay(pass, { overrides: { tunables: { notifyThreshold: x } } }).transitions.filter(
      (e) => e.toState === 'pulling',
    ).length;
  assert.equal(entries(0.35), 1, 'at the default the passer-by is announced once');
  assert.ok(entries(0.6) > 1, 'at 0.6 the same walk flickers across the earcon edge');
  assert.equal(entries(0.99), 0, 'at 0.99 it is never announced at all');

  // and the recording itself is untouched by any of it
  assert.equal(checkV1(w)[0]?.ok, true);
});

test('done-when 5: export and import round-trip a synthetic run (see walk.test.ts for every pattern)', () => {
  const r = synth(WALKS.walk_away_return);
  const back = parseWalk(serializeWalk(fromSyntheticRun(r, SETUP)));
  assert.deepEqual(
    fixesFromWalk(back, undefined, 'synthetic'),
    simFixes(r),
    'the fixes that come back are the fixes that went out',
  );
});

test('done-when 6: live equals replay — a synthetic run, exported and replayed, gives identical transitions', () => {
  for (const [name, p] of Object.entries(WALKS)) {
    for (const seed of [1, 2, 3]) {
      const r = synth(p, seed);
      const live = run(SETUP, simFixes(r)); // `synthetic` is this session's live
      const w = parseWalk(serializeWalk(fromSyntheticRun(r, SETUP)));
      const re = replay(w);

      assert.deepEqual(re.transitions, live.transitions, `${name}/${seed}`);
      assert.deepEqual(re.earconEvents, live.earconEvents, `${name}/${seed}`);
      assert.deepEqual(re.frames.map(masked), live.frames.map(masked), `${name}/${seed}`);
      assert.ok(live.frames.every((f) => f.source === 'synthetic'));
      assert.ok(re.frames.every((f) => f.source === 'replay'));

      // and FG-31's V1, against the file's own record of what live did
      const [v] = checkV1(w);
      assert.equal(v?.ok, true, `${name}/${seed}: ${JSON.stringify(v?.firstMismatch)}`);
      assert.equal(v?.recorded, live.transitions.length);
    }
  }
});

test('V1 catches a replay that does not reproduce live, and says where', () => {
  const w = fromSyntheticRun(synth(WALKS.walk_away_return), SETUP);
  const s = w.sessions[0]!;
  const tampered = {
    ...w,
    sessions: [{ ...s, attach_events: s.attach_events!.map((e, i) => (i === 2 ? { ...e, gate: 'G5' as const } : e)) }],
  };
  const [v] = checkV1(tampered);
  assert.equal(v?.ok, false);
  assert.equal(v?.firstMismatch?.index, 2);
  assert.equal(v?.firstMismatch?.recorded?.gate, 'G5');
  assert.equal(v?.firstMismatch?.replayed?.gate, 'G4');

  // and a replay under *different* tunables is a sweep, not a V1 check: the file's own
  // record still passes, because V1 always replays with the recorded snapshot
  assert.equal(checkV1(w)[0]?.ok, true);
});

test('the setup a walk carries is the setup that ran: agents, tunables, pipeline, policy', () => {
  const tuned = withOverrides(SETUP, {
    tunables: { dwellMs: 4000 },
    pipeline: { tStillMs: 5000 },
    earcon: { sessionBudget: 3 },
    exitedCountsAsIgnored: true,
  });
  const w = parseWalk(serializeWalk(fromSyntheticRun(synth(WALKS.straight_approach), tuned)));
  assert.deepEqual(setupFromWalk(w), tuned);
  assert.equal(checkV1(w)[0]?.ok, true);
  // replayed with the *default* setup instead, the same fixes attach at a different tick
  const atDefaults = run(SETUP, fixesFromWalk(w));
  assert.notDeepEqual(path(atDefaults.transitions), path(replay(w).transitions));
});
