import * as C from '@flowgen/attach-core';
import type { Tunables } from '@flowgen/attach-state';

/**
 * The `agent_bubble` column defaults, as `attach-state`'s {@link Tunables}. Every value is
 * an import from `attach-core`, never a literal — `constants-match-db.test.ts` already pins
 * those against the migration, so this object inherits the pin rather than adding a copy.
 *
 * Until now each test that drove the reducer built this object for itself (attach-state's
 * and synth-fixes' `reducer.test.ts`). It is exported here because the runner is the first
 * non-test code that needs it; those tests can import it when their owners choose.
 */
export const DEFAULT_TUNABLES: Readonly<Tunables> = Object.freeze({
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
});

/**
 * {@link Tunables} key -> `agent_bubble` column. The walk file writes tunables under their
 * column names, so a file exported from the database and a file exported from a run use
 * one vocabulary. `test/columns-match-db.test.ts` reads the migration as text and fails if
 * a column is added on either side without the other (doc 08 Invariant C).
 */
export const TUNABLE_COLUMNS = {
  floorRatio: 'floor_ratio',
  exitRatio: 'exit_ratio',
  dwellMs: 'dwell_ms',
  exitMs: 'exit_ms',
  cooldownMs: 'cooldown_ms',
  vAttachMps: 'v_attach_mps',
  stepsBreak: 'steps_break',
  sigmaFallbackDiv: 'sigma_fallback_div',
  sigmaMaxM: 'sigma_max_m',
  tickHzActive: 'tick_hz_active',
  tickHzIdle: 'tick_hz_idle',
  notifyThreshold: 'notify_threshold',
} as const satisfies Record<keyof Tunables, string>;

export type TunableColumn = (typeof TUNABLE_COLUMNS)[keyof Tunables];

/** `agent_bubble` row (column names) -> {@link Tunables}. */
export function tunablesFromColumns(row: Readonly<Record<string, unknown>>): Tunables {
  const out: Partial<Record<keyof Tunables, number>> = {};
  for (const [key, col] of Object.entries(TUNABLE_COLUMNS) as Array<[keyof Tunables, string]>) {
    const v = row[col];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new RangeError(`agent_bubble.${col} must be a finite number, got ${JSON.stringify(v)}`);
    }
    out[key] = v;
  }
  const extra = Object.keys(row).filter((k) => !(Object.values(TUNABLE_COLUMNS) as string[]).includes(k));
  if (extra.length > 0) throw new RangeError(`agent_bubble has no column ${extra.join(', ')}`);
  return out as Tunables;
}

/** {@link Tunables} -> `agent_bubble` row (column names). */
export function tunablesToColumns(t: Tunables): Record<TunableColumn, number> {
  const out = {} as Record<TunableColumn, number>;
  for (const [key, col] of Object.entries(TUNABLE_COLUMNS) as Array<[keyof Tunables, TunableColumn]>) {
    out[col] = t[key];
  }
  return out;
}
