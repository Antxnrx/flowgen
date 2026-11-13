import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkV1,
  fixesFromWalk,
  fromSurveyFile,
  fromSyntheticRun,
  parseWalk,
  replay,
  run,
  serializeWalk,
  WALK_SCHEMA,
  type Walk,
} from '../src/index.ts';
import { AGENT, SETUP, simFixes, synth, WALKS } from './support.ts';

/**
 * `flowgen.walk.v1`: what it round-trips, what it refuses, and the two things it carries
 * that the `fix` table cannot — demonstrated by replaying with and without them.
 */

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

test('every FG-17 pattern round-trips: rows, session, and the text itself', () => {
  for (const [name, p] of Object.entries(WALKS)) {
    for (const o of [{}, { speedNullProb: 0.2 }, { accuracyConvention: 'sigma' as const }]) {
      const r = synth(p, 11, o);
      const w = fromSyntheticRun(r, SETUP);
      const text = serializeWalk(w);
      const back = parseWalk(text);

      assert.equal(back.schema, WALK_SCHEMA);
      assert.equal(serializeWalk(back), text, `${name}: parse ∘ serialize is not the identity`);
      assert.deepEqual(back, w, name);

      const s = back.sessions[0]!;
      assert.equal(s.id, r.session.id);
      assert.equal(s.label, r.session.label);
      assert.equal(s.source, 'synthetic');
      assert.equal(s.started_at, r.session.startedAt);
      assert.equal(s.accuracy_convention, r.accuracyConvention);
      assert.equal(s.steps, 'counted');
      assert.deepEqual(fixesFromWalk(back, undefined, 'synthetic'), simFixes(r), name);
    }
  }
});

test('refuses any schema but v1, by name', () => {
  const w = clone(fromSyntheticRun(synth(WALKS.standing_still), SETUP)) as unknown as Record<string, unknown>;
  assert.throws(() => parseWalk({ ...w, schema: 'flowgen.walk.v2' }), /schema must be flowgen\.walk\.v1/);
  assert.throws(() => parseWalk({ ...w, schema: 'flowgen.survey.v1' }), /schema must be flowgen\.walk\.v1/);
});

test('refuses a file that says "no pedometer" but carries the fix table\'s zeros', () => {
  const w = clone(fromSyntheticRun(synth(WALKS.standing_still), SETUP));
  w.sessions[0]!.steps = 'absent';
  assert.throws(() => parseWalk(w), /steps says absent, but the fixes are counted.*column default/);
});

test('refuses unknown agent_bubble columns, unknown agents and malformed rows, naming the path', () => {
  const w = clone(fromSyntheticRun(synth(WALKS.straight_approach), SETUP));

  const a = clone(w);
  (a.agents[0]!.bubble as Record<string, number>).z_attach = 1.28;
  assert.throws(() => parseWalk(a), /agent_bubble has no column z_attach/);

  const b = clone(w);
  b.sessions[0]!.attach_events![0]!.agent_id = 'ghost';
  assert.throws(() => parseWalk(b), /walk\.sessions\[0\]\.attach_events\[0\]\.agent_id: no agent ghost/);

  const c = clone(w);
  (c.sessions[0]!.fixes[3] as unknown as Record<string, unknown>).accuracy_m = '7';
  assert.throws(() => parseWalk(c), /walk\.sessions\[0\]\.fixes\[3\]\.accuracy_m must be a finite number/);

  const d = clone(w);
  (d.sessions[0]!.fixes[3] as unknown as Record<string, unknown>).steps_since_prev = 1.5;
  assert.throws(() => parseWalk(d), /steps_since_prev must be null or an integer/);
});

test('why steps must be nullable: the same walk with no pedometer replays as a different walk if stored as zeros', () => {
  // A phone with no step source walks straight_approach. In the file, steps are `null`;
  // forced through the `fix` table today they become 0. Replay both.
  const w = clone(fromSyntheticRun(synth(WALKS.straight_approach), SETUP));
  const s = w.sessions[0]!;
  const absent: Walk = { ...w, sessions: [{ ...s, steps: 'absent', attach_events: null, earcon_events: null, fixes: s.fixes.map((f) => ({ ...f, steps_since_prev: null })) }] };
  const zeros: Walk = { ...w, sessions: [{ ...s, attach_events: null, earcon_events: null, fixes: s.fixes.map((f) => ({ ...f, steps_since_prev: 0 })) }] };

  const a = replay(parseWalk(absent));
  const z = replay(parseWalk(zeros));
  const still = (r: typeof a) => new Set(r.frames.map((f) => f.estimate?.still));

  assert.deepEqual(still(a), new Set(['unknown']), 'no pedometer: G1 does not apply');
  assert.ok(still(z).has('frozen'), 'zeros: G1 freezes a user who was walking');
  // Frozen at the mean of where they have been, the walker 'stands still' while walking.
  const frozenMoving = z.frames.filter((f, i) => f.estimate?.still === 'frozen' && a.frames[i]!.estimate!.lat !== f.estimate.lat);
  assert.ok(frozenMoving.length > 10, `the zero-steps replay moved the user on ${frozenMoving.length} ticks only`);
});

test('why the convention must travel: the same accuracy_m is a different σ on another platform', () => {
  const w = fromSyntheticRun(synth(WALKS.standing_still), SETUP);
  const s = w.sessions[0]!;
  const as = (c: 'w3c' | 'android') => replay({ ...w, sessions: [{ ...s, accuracy_convention: c }] });
  const sig = (r: ReturnType<typeof as>) => r.frames[0]!.estimate!.sigmaM;
  // 95% radius vs 68% radius of one circle: the same number, 2.4477/1.5096 = 1.62x apart in σ
  assert.ok(Math.abs(sig(as('android')) / sig(as('w3c')) - 2.4477 / 1.5096) < 0.01);
});

test('a survey file — the only real phone recording that exists — imports and replays with steps absent', () => {
  const r = synth(WALKS.standing_still, 3, { tickHz: 1 });
  const survey = {
    schema: 'flowgen.survey.v1',
    site: 'test-lawn',
    environment: 'open_sky',
    started_at: new Date(r.fixes[0]!.t).toISOString(),
    ended_at: new Date(r.fixes.at(-1)!.t).toISOString(),
    accuracy_convention: 'unknown',
    fixes: r.fixes.slice(0, 120).map((f) => ({
      t: new Date(f.t).toISOString(),
      lat: f.lat,
      lon: f.lon,
      accuracy_m: f.accuracyM,
      speed_mps: f.speedMps,
      heading: null,
      altitude_m: null,
      altitude_accuracy_m: null,
    })),
  };
  const w = parseWalk(serializeWalk(fromSurveyFile(survey, { agents: [AGENT], accuracyConvention: 'w3c', id: 'survey-1' })));
  const s = w.sessions[0]!;
  assert.equal(s.source, 'live');
  assert.equal(s.steps, 'absent');
  assert.equal(s.attach_events, null);
  assert.equal(w.conditions?.environment, 'open_sky');

  const re = replay(w);
  assert.equal(re.frames.length, 120);
  assert.ok(re.frames.every((f) => f.source === 'replay' && f.estimate?.still === 'unknown'));
  // no live record, so V1 has nothing to say — rather than vacuously passing
  assert.equal(checkV1(w)[0]?.ok, null);

  assert.throws(
    () => fromSurveyFile({ ...survey, schema: 'flowgen.walk.v1' }, { agents: [AGENT], accuracyConvention: 'w3c', id: 'x' }),
    /schema must be flowgen\.survey\.v1/,
  );
});

test('a multi-session walk replays each session alone, with its own fresh suppression state', () => {
  const one = fromSyntheticRun(synth(WALKS.straight_approach, 1), SETUP);
  const two = fromSyntheticRun(synth(WALKS.straight_approach, 2), SETUP);
  const w = parseWalk({ ...one, sessions: [...one.sessions, ...two.sessions] });
  assert.equal(w.sessions.length, 2);
  assert.throws(() => replay(w), /walk has 2 sessions; name one/);

  for (const s of w.sessions) {
    const r = replay(w, { session: s.id });
    // FG-31: one session per rep, so rep 2 is not swallowed by rep 1's 45-minute re-arm
    assert.equal(r.earconEvents.filter((e) => e.suppressedBy === null).length, 1, s.id);
  }
  assert.deepEqual(checkV1(w).map((v) => v.ok), [true, true]);
  // and each session's replay equals running its fixes alone
  assert.deepEqual(replay(w, { session: w.sessions[1]!.id }).transitions, run(SETUP, fixesFromWalk(two)).transitions);
});
