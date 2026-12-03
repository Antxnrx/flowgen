import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as constants from '../src/constants.ts';

/**
 * A number that appears twice will drift. These twelve appear in `src/constants.ts` and
 * again as `agent_bubble` column defaults in the migration, and nothing but a test can
 * hold them together.
 *
 * This is not hypothetical. It has already happened twice in this repo — stale `docs/`
 * paths in the migration header, and a deviation note claiming four new columns where
 * there are five. Both were caught by reading, which does not scale.
 *
 * This file is doc 08 **Invariant C** applied — *a value stated in two places is pinned by
 * a test, or it is stated in one place.* That invariant was written because of this file,
 * and then immediately caught a fourth case: the count below was pinned in the migration
 * header and not in `constants.ts`'s own, so that header spent a commit saying "Thirteen".
 *
 * The migration is read as **text**. No database, no driver, no connection — `attach-core`
 * has zero dependencies and this test does not change that. It also means the test passes
 * on a machine with no Postgres running, which is the point: the claim is that two source
 * files agree, not that a live schema matches.
 */

const MIGRATION = join(import.meta.dirname, '..', '..', '..', 'db', '001_phase1.up.sql');

/** `agent_bubble` column name -> the constant in `src/constants.ts` that mirrors it. */
const MIRRORS: Record<string, keyof typeof constants> = {
  floor_ratio: 'FLOOR',
  exit_ratio: 'EXIT_RATIO',
  dwell_ms: 'T_DWELL',
  exit_ms: 'T_EXIT',
  cooldown_ms: 'T_COOL',
  v_attach_mps: 'V_ATTACH',
  steps_break: 'STEPS_TO_BREAK',
  sigma_fallback_div: 'SIGMA_FALLBACK_DIV',
  sigma_max_m: 'SIGMA_MAX_M',
  tick_hz_active: 'TICK_HZ_ACTIVE',
  tick_hz_idle: 'TICK_HZ_IDLE',
  notify_threshold: 'P_NOTIFY',
};

/**
 * Constants that deliberately have no column, each with the reason it has none.
 *
 * A reason is required rather than a bare name, because "not stored" is otherwise an
 * unfalsifiable escape hatch: anything can be dropped in to make the test pass. Every
 * entry below is either **policy** — true of the product, not of an agent, so storing it
 * per agent would let one agent redefine a term the rest of the system shares — or no
 * longer a parameter of anything (`Z90`).
 */
const NOT_STORED: Record<string, string> = {
  P_ATTACH:
    'not a tunable but the definition of attachment, which floor_ratio is derived *from* ' +
    '(floor.test.ts asserts the derivation). Per-agent storage would let an agent claim ' +
    'its own meaning for "attached" — the thing doc 02 §Three modes fixes globally.',
  Z90:
    'no longer a parameter of anything. FG-16 replaced doc 02\'s far-field distance gates ' +
    'with containment thresholds, and Z90 appears in neither; it survives only in ' +
    'src/margin.ts, which exists to keep the superseded forms measurable, and in ' +
    'floor.test.ts\'s rounding assertion. agent_bubble.z_attach was dropped with it — a ' +
    'per-agent column nothing reads is worse than no column, because someone tunes it and ' +
    'nothing happens.',
  P_DETACH:
    'derived, not chosen: it is literally `1 - P_ATTACH`, the same confidence level ' +
    'applied to the negated proposition. Giving it a column would let an agent hold an ' +
    'attach and a detach threshold that are not complements, which is the one way to ' +
    'reopen the boundary ping-pong the symmetry closes. The hysteresis knob is ' +
    'exit_ratio, and that one *is* stored.',
  R_TARGET:
    'consumed when an agent\'s radius is chosen and never read again — what persists is ' +
    'the resulting radius. A per-agent copy would be the provenance of a decision already ' +
    'made, and it would drift from the radius it supposedly explains the moment anyone ' +
    'edited one without the other.',
  REARM_MS:
    'doc 06\'s earcon re-arm exists to stop an agent re-announcing itself on every pass. ' +
    'A per-agent column would let the agent being restrained set its own restraint — a ' +
    'venue tuning its statue to 30 s is precisely the nagging the rule prevents. FG-18 ' +
    'reads it as session policy; a sweep passes it to selectEarcon as an argument.',
  SESSION_BUDGET:
    'counts chimes across every agent in a visit, so it is a property of the session, not ' +
    'of any agent_bubble row — there is no single agent whose column it could be. Doc 06 ' +
    'G5: scarcity across thirty agents is the whole defence against habituation.',
  IGNORE_LIMIT:
    'the user\'s twice-declined signal, applied to whichever agent they declined. Per-agent ' +
    'storage would let an agent opt out of ignore-decay by raising its own limit, which ' +
    'turns a user-protection rule into a placement-side knob. Same reasoning as REARM_MS.',
  V_FIX_MAX:
    'fix pipeline, G0 (FG-38). Decides whether a *fix* is believable, once, before any ' +
    'agent is scored — a per-agent value would accept a fix for one agent and reject the ' +
    'same fix for another, placing one user in two places.',
  V_STEPLESS_MAX:
    'fix pipeline, G0 (FG-38). Same reason as V_FIX_MAX: plausibility is a property of the ' +
    'fix and the body producing it, not of whichever agent happens to be nearby.',
  P_FIX_NOISE:
    'fix pipeline, G0 (FG-38). The confidence at which fix-to-fix distance is attributed to ' +
    'noise rather than motion. Per-user by construction, like the rest of G0.',
  T_STILL:
    'fix pipeline, G1 (FG-38). Whether the user is standing still is one fact about one ' +
    'person; a per-agent window would freeze the mean for one agent and not for another.',
  N_SCATTER_MIN:
    'fix pipeline, sigmaFrom (FG-38). Sigma is measured once per user from their own ' +
    'stationary scatter and then shared by every candidate — doc 02 §Getting sigma.',
  P_ACCURACY_W3C:
    'a fact about the W3C Geolocation specification, not a choice anyone here made. ' +
    'sigma_fallback_div is the tunable derived from it, and that one *is* stored.',
  P_ACCURACY_ANDROID:
    'a fact about Android\'s Location.getAccuracy() documentation, not a choice. Storing it ' +
    'per agent would let an agent redefine what a platform API means.',
};

/** Parse the `create table agent_bubble (...)` block's column defaults. */
function parseBubbleDefaults(): Map<string, number> {
  const sql = readFileSync(MIGRATION, 'utf8');
  const open = sql.indexOf('create table agent_bubble (');
  assert.ok(open >= 0, 'create table agent_bubble not found in the migration');
  const close = sql.indexOf('\n);', open);
  assert.ok(close > open, 'unterminated agent_bubble block');
  const block = sql.slice(open, close);

  const out = new Map<string, number>();
  for (const line of block.split('\n')) {
    const m = /^\s*(\w+)\s+(?:real|int)\s+not null default ([0-9.]+)/.exec(line);
    if (!m) continue;
    const [, column, value] = m;
    // both groups are non-optional in the pattern, so a match guarantees both
    if (column === undefined || value === undefined) continue;
    out.set(column, Number(value));
  }
  return out;
}

test('the migration still parses the way this test assumes', () => {
  // if the regex stops matching, every other assertion here passes vacuously
  const defaults = parseBubbleDefaults();
  assert.ok(
    defaults.size >= 12,
    `only parsed ${defaults.size} defaults out of agent_bubble — has the DDL changed shape?`,
  );
});

test('every agent_bubble default equals its constant', () => {
  const defaults = parseBubbleDefaults();
  for (const [column, name] of Object.entries(MIRRORS)) {
    assert.ok(defaults.has(column), `agent_bubble.${column} is gone from the migration`);
    const fromSql = defaults.get(column)!;
    const fromTs = constants[name] as unknown as number;
    assert.equal(
      fromTs,
      fromSql,
      `drift: agent_bubble.${column} defaults to ${fromSql}, constants.${name} is ${fromTs}`,
    );
  }
});

test('no agent_bubble tunable is missing a constant', () => {
  // the direction that catches a column added to the migration and forgotten here
  const defaults = parseBubbleDefaults();
  const unmapped = [...defaults.keys()].filter((c) => !(c in MIRRORS));
  assert.deepEqual(
    unmapped,
    [],
    `agent_bubble gained ${unmapped.join(', ')} with no constant in src/constants.ts`,
  );
});

test('no constant is missing an agent_bubble column', () => {
  // and the direction that catches a constant invented in code and never persisted, so
  // it cannot be tuned per agent — which defeats the table's stated purpose
  const numeric = Object.keys(constants).filter(
    (k) => typeof (constants as Record<string, unknown>)[k] === 'number',
  );
  const mirrored = new Set(Object.values(MIRRORS) as string[]);
  const orphans = numeric.filter((k) => !mirrored.has(k) && !(k in NOT_STORED));
  assert.deepEqual(
    orphans,
    [],
    `${orphans.join(', ')} exist in code with no agent_bubble column and no exemption`,
  );

  // and an exemption must name a constant that still exists, or it silently licenses
  // nothing while looking like it licenses something
  const stale = Object.keys(NOT_STORED).filter((k) => !numeric.includes(k));
  assert.deepEqual(stale, [], `NOT_STORED exempts ${stale.join(', ')}, which no longer exist`);

  // every exemption carries a real reason, not a placeholder
  for (const [name, reason] of Object.entries(NOT_STORED)) {
    assert.ok(reason.length > 40, `the exemption for ${name} does not say why`);
  }
});

test('the count is twelve, and both files say so', () => {
  // doc 05 ships eight columns; FG-14 added five (deviation 3) and FG-16 removed one
  // (deviation 4, z_attach — nothing reads it any more). The number appears in prose in
  // `db/README.md` and the migration header, and it is the thing that was already wrong
  // once. Pin it, and pin the arithmetic rather than just the total, so a future
  // deviation cannot change the sum without changing the story that explains it.
  assert.equal(Object.keys(MIRRORS).length, 12);
  assert.equal(8 + 5 - 1, 12);
  const sql = readFileSync(MIGRATION, 'utf8');
  assert.ok(
    /gains five columns/.test(sql),
    'the migration header no longer says agent_bubble gains five columns',
  );
  assert.ok(
    /DROPS z_attach/.test(sql),
    'the migration header no longer records dropping z_attach',
  );
  assert.ok(
    /TWELVE tunables/.test(sql),
    'the migration header no longer states the net count',
  );
  assert.ok(!/z_attach\s+real/.test(sql), 'z_attach is back in the DDL without a constant');
});

test('constants.ts tells the same story about itself', () => {
  // the version of this that was missing. The test above pinned the count in the migration
  // header and nowhere else, so `constants.ts` spent a commit opening with "Thirteen of
  // these" and "The other three" after FG-16 dropped one of each. Prose that describes a
  // number is a second copy of that number.
  const src = readFileSync(join(import.meta.dirname, '..', 'src', 'constants.ts'), 'utf8');
  const header = src.slice(0, src.indexOf('*/'));
  assert.ok(/\bTwelve\b/.test(header), 'the constants.ts header no longer states the count');
  assert.ok(/\bfourteen\b/.test(header), 'the constants.ts header no longer states the exemptions');
  assert.equal(Object.keys(NOT_STORED).length, 14, 'NOT_STORED and the header disagree on fourteen');

  // and the (tune) count, which FG-38 moved from seven to nine. The header's own mention of
  // the marker is excluded; every other occurrence is one constant's docstring.
  const tuned = (src.slice(src.indexOf('*/')).match(/\(tune\)/g) ?? []).length;
  assert.equal(tuned, 9, `constants.ts marks ${tuned} constants (tune)`);
  assert.ok(/\bNine of these\b/.test(header), 'the header no longer states the (tune) count');
  for (const name of Object.keys(NOT_STORED)) {
    assert.ok(header.includes(name), `the constants.ts header does not mention ${name}`);
  }
});
