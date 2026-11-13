/**
 * `fix` and `session` rows, in camelCase, less the columns the database fills in.
 *
 * Same convention as `attach-state`'s `AttachEvent`: plain data, JSON-round-trippable,
 * nothing a synthetic row has that a live one would not. FG-14's rule is that phase 1
 * writes **real rows into the real tables** — `source` is the only column that says these
 * were invented, and there is no second shape for a consumer to special-case.
 *
 * `FIX_COLUMNS` and `SESSION_COLUMNS` are the single mapping from these keys to SQL
 * column names. `toSql` writes through them, and `test/rows-match-db.test.ts` reads
 * `db/001_phase1.up.sql` as text and asserts the mapping covers every column in both
 * directions — the same move `attach-core`'s `constants-match-db.test.ts` makes for
 * `agent_bubble`, and for the same reason (doc 08 Invariant C).
 */

/** Mirrors the CHECK on `fix.source` and `session.source`. */
export type FixSource = 'synthetic' | 'replay' | 'live';

/** One `fix` row. `id` is a bigserial and is not here. */
export interface FixRow {
  sessionId: string;
  /** Epoch milliseconds. `timestamptz` in the table; a number here so it is `Tick.t` as-is. */
  t: number;
  lat: number;
  lon: number;
  /**
   * What the platform *claims*, in the convention the run was told to use — not σ. See
   * `GenerateOptions.accuracyConvention`. Reading this as σ is the trap doc 02 §Getting σ
   * describes, and synthetic rows reproduce it on purpose.
   */
  accuracyM: number;
  /** `null` when the platform did not supply one; see `GenerateOptions.speedNullProb`. */
  speedMps: number | null;
  source: FixSource;
  /** Steps counted since the previous fix. Doc 02 G1 and G5 both read this. */
  stepsSincePrev: number;
}

/** One `session` row. Phase-3 columns (`venue_id`, `account_id`, `ended_at`) left null. */
export interface SessionRow {
  id: string;
  source: FixSource;
  label: string | null;
  /** Epoch milliseconds. */
  startedAt: number;
}

/** `FixRow` key -> `fix` column. Every column except the bigserial `id`. */
export const FIX_COLUMNS = {
  sessionId: 'session_id',
  t: 't',
  lat: 'lat',
  lon: 'lon',
  accuracyM: 'accuracy_m',
  speedMps: 'speed_mps',
  source: 'source',
  stepsSincePrev: 'steps_since_prev',
} as const satisfies Record<keyof FixRow, string>;

/** `SessionRow` key -> `session` column. */
export const SESSION_COLUMNS = {
  id: 'id',
  source: 'source',
  label: 'label',
  startedAt: 'started_at',
} as const satisfies Record<keyof SessionRow, string>;

/**
 * `session` columns deliberately not written, each with why. The schema test fails if a
 * column is neither mapped nor listed here, so a new column cannot be silently ignored.
 */
export const SESSION_UNWRITTEN: Record<string, string> = {
  ended_at: 'a synthetic run has no wall-clock end; the last fix row is the end',
  venue_id: 'phase 3 — no venue exists in the virtual box',
  account_id: 'phase 3 — no account exists in the virtual box',
};

/**
 * The `fix` table's CHECK constraints, as a predicate. Returns the first violation, or
 * `null`. Rows that fail here would fail on insert; checking first means a generator bug
 * surfaces as a test failure with a reason, not as a Postgres error at the end of a run.
 */
export function violation(row: FixRow): string | null {
  if (!(row.lat >= -90 && row.lat <= 90)) return `lat ${row.lat} outside [-90, 90]`;
  if (!(row.lon >= -180 && row.lon <= 180)) return `lon ${row.lon} outside [-180, 180]`;
  if (!(Number.isFinite(row.accuracyM) && row.accuracyM >= 0)) return `accuracy_m ${row.accuracyM} < 0`;
  if (row.speedMps !== null && !(Number.isFinite(row.speedMps) && row.speedMps >= 0)) {
    return `speed_mps ${row.speedMps} < 0`;
  }
  if (!(Number.isInteger(row.stepsSincePrev) && row.stepsSincePrev >= 0)) {
    return `steps_since_prev ${row.stepsSincePrev} is not a non-negative integer`;
  }
  if (!['synthetic', 'replay', 'live'].includes(row.source)) return `source ${row.source}`;
  if (!Number.isFinite(row.t)) return `t ${row.t} is not finite`;
  return null;
}
