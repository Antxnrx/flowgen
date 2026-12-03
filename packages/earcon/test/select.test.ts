import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  containment,
  IGNORE_LIMIT,
  P_ATTACH,
  P_NOTIFY,
  REARM_MS,
  SESSION_BUDGET,
  T_COOL,
} from '@flowgen/attach-core';
import {
  DEFAULT_POLICY,
  LADDER,
  initialEarconState,
  recordOutcome,
  selectEarcon,
} from '../src/select.ts';
import type { Candidate, EarconState, SelectResult } from '../src/types.ts';

/**
 * FG-18 §Done-when, test by test: two overlapping bubbles, an agent already greeted, an
 * agent ignored twice, budget exhausted — plus the global cooldown, quiet mode, the order
 * of the ladder, and the claim that every suppressed candidate is written down.
 *
 * Time is a plain number and starts at an arbitrary epoch; only differences are read.
 */

const T0 = 1_000_000;
const SIGMA = 3;

const cand = (agentId: string, p: number, extra: Partial<Candidate> = {}): Candidate => ({
  agentId,
  p,
  sigma: SIGMA,
  ...extra,
});

/** Chime `agentId` once at `t` against `s`, asserting that it did chime. */
function chime(s: EarconState, agentId: string, t: number): EarconState {
  const r = selectEarcon([cand(agentId, 0.6)], t, s);
  assert.equal(r.decision.kind, 'chime', `expected ${agentId} to chime at ${t}`);
  return r.state;
}

function reasons(r: SelectResult): Record<string, string | null> {
  return Object.fromEntries(r.events.map((e) => [e.agentId, e.suppressedBy]));
}

function deepFreeze<T>(o: T): T {
  if (o !== null && typeof o === 'object') {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

// --- the trigger -------------------------------------------------------------------------

test('a fresh session chimes the first candidate that clears the threshold', () => {
  const r = selectEarcon([cand('a', 0.5)], T0, initialEarconState());
  assert.deepEqual(r.decision, { kind: 'chime', agentId: 'a', p: 0.5, sigma: SIGMA });
  assert.deepEqual(r.events, [
    { agentId: 'a', firedAt: T0, pContainment: 0.5, sigmaM: SIGMA, suppressedBy: null, outcome: null },
  ]);
  assert.equal(r.state.chimesThisSession, 1);
  assert.equal(r.state.lastAnyChimeAt, T0);
  assert.deepEqual(r.state.lastChimeAt, { a: T0 });
});

test('the threshold is P_NOTIFY, inclusive, and nothing below it is a candidate', () => {
  assert.equal(selectEarcon([cand('a', P_NOTIFY)], T0, initialEarconState()).decision.kind, 'chime');
  const below = selectEarcon([cand('a', 0.3499)], T0, initialEarconState());
  assert.deepEqual(below.decision, { kind: 'none' });
  assert.deepEqual(below.events, [], 'a candidate below threshold has no suppressed_by to log');
});

test('no candidates is `none`, not a suppression reason — even in quiet mode', () => {
  const s = initialEarconState(true);
  const r = selectEarcon([], T0, s);
  assert.deepEqual(r.decision, { kind: 'none' });
  assert.equal(r.state, s);
  assert.deepEqual(r.events, []);
});

test('notifyThreshold is read per agent, from agent_bubble, not only from the constant', () => {
  const s = initialEarconState();
  assert.equal(selectEarcon([cand('a', 0.4, { notifyThreshold: 0.5 })], T0, s).decision.kind, 'none');
  assert.equal(selectEarcon([cand('a', 0.25, { notifyThreshold: 0.2 })], T0, s).decision.kind, 'chime');
});

test('no dwell and no speed gate: a walker chimes on the very first tick in band', () => {
  // doc 06 G1 — the same containment function as attachment, at 0.35 rather than 0.90.
  // An 8 m agent at sigma 3 m, walker standing on its radius: p = 0.42, far short of
  // attachable, already chimeable — and 0.30 a metre further out, so it is not slack.
  const p = containment(8, 8, SIGMA);
  assert.ok(p >= P_NOTIFY && p < P_ATTACH, `p = ${p}`);
  const r = selectEarcon([{ agentId: 'statue', p, sigma: SIGMA }], T0, initialEarconState());
  assert.equal(r.decision.kind, 'chime');
});

// --- Done-when: two overlapping bubbles --------------------------------------------------

test('two overlapping bubbles collapse to one chime, highest confidence winning', () => {
  const r = selectEarcon([cand('a', 0.6), cand('b', 0.8)], T0, initialEarconState());
  assert.deepEqual(r.decision, { kind: 'chime', agentId: 'b', p: 0.8, sigma: SIGMA });
  assert.ok(!Array.isArray(r.decision), 'one agent, never a list');
  // the loser is written down too, labelled with the cooldown the winner's chime just started
  assert.deepEqual(reasons(r), { b: null, a: 'cooldown' });
  assert.equal(r.events.filter((e) => e.suppressedBy === null).length, 1);
  assert.equal(r.state.chimesThisSession, 1, 'one chime spends one unit of budget');
  assert.deepEqual(r.state.lastChimeAt, { b: T0 }, 'the loser was not chimed, so not re-armed');
});

test('the result does not depend on the order candidates were listed in', () => {
  const xs = [cand('a', 0.6), cand('c', 0.7), cand('b', 0.7)];
  const forward = selectEarcon(xs, T0, initialEarconState());
  const reverse = selectEarcon([...xs].reverse(), T0, initialEarconState());
  assert.deepEqual(forward, reverse);
  // equal containment breaks by agentId, so a replay is byte-identical (M2's exit criterion)
  assert.equal(forward.decision.kind === 'chime' && forward.decision.agentId, 'b');
  assert.deepEqual(forward.events.map((e) => e.agentId), ['b', 'c', 'a']);
});

test('an overlapping bubble that cannot chime hands the chime to the next one down', () => {
  const s = recordOutcome(initialEarconState(), 'b', 'attached');
  const r = selectEarcon([cand('a', 0.6), cand('b', 0.8)], T0, s);
  assert.equal(r.decision.kind === 'chime' && r.decision.agentId, 'a');
  assert.deepEqual(reasons(r), { b: 'greeted', a: null });
});

// --- Done-when: already greeted ----------------------------------------------------------

test('an agent already greeted is never re-announced this session', () => {
  let s = recordOutcome(initialEarconState(), 'a', 'attached');
  const r = selectEarcon([cand('a', 0.9)], T0, s);
  assert.deepEqual(r.decision, { kind: 'suppressed', suppressedBy: 'greeted' });
  assert.deepEqual(reasons(r), { a: 'greeted' });
  // permanent for the session — long past every timer
  s = r.state;
  const later = selectEarcon([cand('a', 0.9)], T0 + 10 * REARM_MS, s);
  assert.deepEqual(later.decision, { kind: 'suppressed', suppressedBy: 'greeted' });
});

test('recordOutcome(attached) is idempotent', () => {
  const once = recordOutcome(initialEarconState(), 'a', 'attached');
  assert.equal(recordOutcome(once, 'a', 'attached'), once);
});

// --- Done-when: ignored twice ------------------------------------------------------------

test('an agent ignored twice falls silent; once is not enough', () => {
  let s = initialEarconState();
  let t = T0;
  for (let i = 0; i < IGNORE_LIMIT; i++) {
    s = chime(s, 'a', t);
    s = recordOutcome(s, 'a', 'ignored');
    t += REARM_MS; // past the re-arm, so only ignore-decay can be what stops it
  }
  assert.equal(IGNORE_LIMIT, 2);
  const r = selectEarcon([cand('a', 0.6)], t, s);
  assert.deepEqual(r.decision, { kind: 'suppressed', suppressedBy: 'ignored' });

  // and a different agent is unaffected
  assert.equal(selectEarcon([cand('b', 0.6)], t, s).decision.kind, 'chime');
});

test('approached and exited outcomes do not count toward ignore-decay', () => {
  const s0 = initialEarconState();
  assert.equal(recordOutcome(s0, 'a', 'approached'), s0);
  assert.equal(recordOutcome(s0, 'a', 'exited'), s0);
});

// --- Done-when: budget exhausted ---------------------------------------------------------

test('the session budget allows exactly five chimes, across any number of agents', () => {
  let s = initialEarconState();
  let t = T0;
  for (let i = 0; i < SESSION_BUDGET; i++, t += T_COOL) s = chime(s, `agent-${i}`, t);
  assert.equal(s.chimesThisSession, 5);

  const r = selectEarcon([cand('fresh', 0.95), cand('fresh-2', 0.5)], t, s);
  assert.deepEqual(r.decision, { kind: 'suppressed', suppressedBy: 'budget' });
  assert.deepEqual(reasons(r), { fresh: 'budget', 'fresh-2': 'budget' });
  assert.equal(r.state, s, 'a suppressed call leaves state untouched');

  // and the budget does not refill with time
  const hourLater = selectEarcon([cand('fresh', 0.95)], t + 2 * REARM_MS, s);
  assert.deepEqual(hourLater.decision, { kind: 'suppressed', suppressedBy: 'budget' });
});

// --- the global cooldown and the re-arm --------------------------------------------------

test('global cooldown: no second chime from any agent within T_COOL, inclusive edge opens', () => {
  const s = chime(initialEarconState(), 'a', T0);
  const inside = selectEarcon([cand('b', 0.6)], T0 + T_COOL - 1, s);
  assert.deepEqual(inside.decision, { kind: 'suppressed', suppressedBy: 'cooldown' });
  assert.deepEqual(reasons(inside), { b: 'cooldown' });
  assert.equal(selectEarcon([cand('b', 0.6)], T0 + T_COOL, s).decision.kind, 'chime');
});

test('re-arm: the same agent may not chime again for 45 minutes', () => {
  const s = chime(initialEarconState(), 'a', T0);
  const r = selectEarcon([cand('a', 0.6)], T0 + T_COOL, s);
  assert.deepEqual(r.decision, { kind: 'suppressed', suppressedBy: 'rearm' });
  assert.equal(selectEarcon([cand('a', 0.6)], T0 + REARM_MS - 1, s).decision.kind, 'suppressed');
  assert.equal(selectEarcon([cand('a', 0.6)], T0 + REARM_MS, s).decision.kind, 'chime');
});

// --- quiet mode --------------------------------------------------------------------------

test('quiet mode suppresses everything, and still writes every candidate down', () => {
  const s = initialEarconState(true);
  const r = selectEarcon([cand('a', 0.6), cand('b', 0.9), cand('c', 0.1)], T0, s);
  assert.deepEqual(r.decision, { kind: 'suppressed', suppressedBy: 'quiet_mode' });
  assert.deepEqual(reasons(r), { b: 'quiet_mode', a: 'quiet_mode' });
  assert.equal(r.state, s);
  // switching it off is the caller's spread; nothing else about the session changes
  assert.equal(selectEarcon([cand('a', 0.6)], T0, { ...s, quietMode: false }).decision.kind, 'chime');
});

// --- the order of the ladder -------------------------------------------------------------

test('a candidate failing every rule reports the first in ladder order, peeled one by one', () => {
  // one agent, one instant, and a state that trips all six rules at once
  const now = T0 + T_COOL / 2;
  let s: EarconState = {
    quietMode: true,
    chimesThisSession: SESSION_BUDGET,
    lastAnyChimeAt: T0,
    greeted: ['x'],
    ignoredCount: { x: IGNORE_LIMIT },
    lastChimeAt: { x: T0 },
  };
  const peel: Array<(s: EarconState) => EarconState> = [
    (s) => ({ ...s, quietMode: false }),
    (s) => ({ ...s, chimesThisSession: 0 }),
    (s) => ({ ...s, lastAnyChimeAt: null }),
    (s) => ({ ...s, greeted: [] }),
    (s) => ({ ...s, ignoredCount: {} }),
    (s) => ({ ...s, lastChimeAt: {} }),
  ];
  const seen: string[] = [];
  for (const remove of peel) {
    const r = selectEarcon([cand('x', 0.6)], now, s);
    assert.equal(r.decision.kind, 'suppressed');
    assert.equal(r.events.length, 1);
    seen.push(r.events[0]!.suppressedBy!);
    s = remove(s);
  }
  assert.deepEqual(seen, [...LADDER]);
  assert.deepEqual(seen, ['quiet_mode', 'budget', 'cooldown', 'greeted', 'ignored', 'rearm']);
  assert.equal(selectEarcon([cand('x', 0.6)], now, s).decision.kind, 'chime', 'nothing left to stop it');
});

test('when every candidate is refused, the reported reason is the nearest one\'s', () => {
  // doc 06's `nearestReason`, which it calls but never defines
  let s = recordOutcome(initialEarconState(), 'near', 'attached');
  s = chime(s, 'far', T0);
  const r = selectEarcon([cand('far', 0.4), cand('near', 0.9)], T0 + T_COOL, s);
  assert.deepEqual(reasons(r), { near: 'greeted', far: 'rearm' });
  assert.deepEqual(r.decision, { kind: 'suppressed', suppressedBy: 'greeted' });
});

// --- every candidate is written down -----------------------------------------------------

test('every candidate that clears its threshold gets exactly one row, suppressed or not', () => {
  let s = recordOutcome(initialEarconState(), 'g', 'attached');
  s = recordOutcome(recordOutcome(s, 'i', 'ignored'), 'i', 'ignored');
  s = chime(s, 'r', T0);
  const xs = [
    cand('g', 0.9), cand('i', 0.8), cand('r', 0.7), cand('w', 0.6), cand('l', 0.5),
    cand('quiet', 0.2), // below threshold: no row
  ];
  const now = T0 + T_COOL;
  const r = selectEarcon(xs, now, s);
  assert.deepEqual(reasons(r), { g: 'greeted', i: 'ignored', r: 'rearm', w: null, l: 'cooldown' });
  for (const e of r.events) {
    const c = xs.find((x) => x.agentId === e.agentId)!;
    assert.equal(e.firedAt, now);
    assert.equal(e.pContainment, c.p);
    assert.equal(e.sigmaM, c.sigma);
    assert.equal(e.outcome, null);
  }
});

// --- purity ------------------------------------------------------------------------------

test('pure: frozen inputs are not mutated, and the same inputs give the same outputs', () => {
  const s = deepFreeze(chime(initialEarconState(), 'a', T0));
  const xs = deepFreeze([cand('a', 0.5), cand('b', 0.7), cand('c', 0.9)]);
  const once = selectEarcon(xs, T0 + T_COOL, s);
  const twice = selectEarcon(xs, T0 + T_COOL, s);
  assert.deepEqual(once, twice);
  assert.deepEqual(xs.map((c) => c.agentId), ['a', 'b', 'c'], 'the caller\'s array was not sorted');
});

test('state survives a JSON round trip, because phase 2 restores it from a row', () => {
  let s = chime(initialEarconState(), 'a', T0);
  s = recordOutcome(recordOutcome(s, 'b', 'attached'), 'a', 'ignored');
  const back = JSON.parse(JSON.stringify(s)) as EarconState;
  assert.deepEqual(back, s);
  const xs = [cand('a', 0.6), cand('b', 0.7), cand('c', 0.4)];
  assert.deepEqual(selectEarcon(xs, T0 + T_COOL, back), selectEarcon(xs, T0 + T_COOL, s));
});

test('an agent id cannot resolve to a prototype property', () => {
  const r = selectEarcon([cand('constructor', 0.6), cand('__proto__', 0.5)], T0, initialEarconState());
  assert.deepEqual(reasons(r), { constructor: null, ['__proto__']: 'cooldown' });
});

test('bad input throws rather than writing a row nobody can explain', () => {
  const s = initialEarconState();
  assert.throws(() => selectEarcon([cand('a', 0.5)], Number.NaN, s), RangeError);
  assert.throws(() => selectEarcon([cand('a', 0.5), cand('a', 0.6)], T0, s), RangeError);
  assert.throws(() => selectEarcon([cand('a', Number.NaN)], T0, s), RangeError);
  assert.throws(() => selectEarcon([cand('a', 1.2)], T0, s), RangeError);
  assert.throws(() => selectEarcon([cand('a', 0.5, { sigma: -1 })], T0, s), RangeError);
  assert.throws(() => selectEarcon([cand('a', 0.5, { notifyThreshold: 2 })], T0, s), RangeError);
});

// --- policy ------------------------------------------------------------------------------

test('the default policy is attach-core\'s constants, not a copy of them', () => {
  assert.deepEqual(DEFAULT_POLICY, {
    cooldownMs: T_COOL,
    rearmMs: REARM_MS,
    sessionBudget: SESSION_BUDGET,
    ignoreLimit: IGNORE_LIMIT,
  });
  assert.ok(Object.isFrozen(DEFAULT_POLICY));
});

test('a sweep can pass its own policy', () => {
  const tight = { ...DEFAULT_POLICY, sessionBudget: 1 };
  const s = selectEarcon([cand('a', 0.6)], T0, initialEarconState(), tight).state;
  const r = selectEarcon([cand('b', 0.6)], T0 + T_COOL, s, tight);
  assert.deepEqual(r.decision, { kind: 'suppressed', suppressedBy: 'budget' });
});

// --- doc 06 G5, as a walk ----------------------------------------------------------------

test('G5: thirty agents met one by one over a visit, all ignored, chime five times', () => {
  // doc 06 G5's bottom bar, modelled rather than measured; this checks the ordering claim
  // that the budget and ignore-decay bound the count no matter how many agents there are
  let s = initialEarconState();
  let chimes = 0;
  let rows = 0;
  for (let i = 0; i < 30; i++) {
    const t = T0 + i * 90_000; // a new bubble every 90 s, i.e. 45 minutes in all
    const r = selectEarcon([cand(`agent-${i}`, 0.5)], t, s);
    rows += r.events.length;
    if (r.decision.kind === 'chime') {
      chimes++;
      s = recordOutcome(r.state, r.decision.agentId, 'ignored');
    }
  }
  assert.equal(chimes, SESSION_BUDGET);
  assert.equal(rows, 30, 'and all thirty were logged, twenty-five of them as budget');
});
