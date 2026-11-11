/**
 * Doc 02 §Parameters, in one place.
 *
 * These are the same thirteen numbers that `agent_bubble` carries as column defaults in
 * `db/001_phase1.up.sql`. Two copies of a number drift, and it has already happened twice
 * in this repo. So `constants-match-db.test.ts` reads the migration as *text* and asserts
 * every value here equals the column default there, in both directions. Reading a .sql
 * file is not importing a database driver, so `attach-core` stays pure.
 *
 * Seven of these are marked **(tune)** in doc 02 and are starting hypotheses, not
 * results. None has been measured on hardware. Anything that reads them should read
 * them from `agent_bubble` per agent, not import them — they are here so the defaults
 * have exactly one definition, not so they can be hard-coded a second time.
 */

/** Containment at which an agent attaches. Doc 02 §Three modes. */
export const P_ATTACH = 0.9;

/** Containment at which the presence earcon fires. Doc 06 §Trigger and delivery. */
export const P_NOTIFY = 0.35;

/**
 * Far-field 90% margin: attach when `d <= R - Z90 * sigma`.
 *
 * Doc 02 §Parameters rounds this to 1.28 — see `floor.test.ts`, which shows the rounding
 * goes the wrong way and costs 0.00027 of probability.
 */
export const Z90 = 1.28;

/**
 * Feasibility floor: `R >= FLOOR * sigma` gives 90% containment standing at the centre.
 * Below it, auto-attach does not exist and doc 02 §Three modes falls back to the picker.
 */
export const FLOOR = 2.15;

/** Handover hysteresis — easy in, hard out. Break beyond `EXIT_RATIO * R`. (tune) */
export const EXIT_RATIO = 1.6;

/** Attach dwell, ms. Rejects a single lucky fix. (tune) */
export const T_DWELL = 2500;

/** Break dwell, ms. Drift is short-lived; walking is not. (tune) */
export const T_EXIT = 5000;

/** Re-attach suppression, ms. Prevents boundary ping-pong. (tune) */
export const T_COOL = 20000;

/** Attach speed gate, m/s. User slowed or stopped, not walking past. (tune) */
export const V_ATTACH = 1.0;

/** Break step floor. Drift cannot fake footsteps. (tune) */
export const STEPS_TO_BREAK = 8;

/**
 * Fallback sigma divisor: `sigma = accuracy / 2.45` until a measurement exists.
 *
 * 2.45 is the 95% radius of a 2-D Rayleigh distribution, which is what the W3C
 * Geolocation API reports. Android's `getAccuracy` reports 68% — one sigma — so the same
 * field name means two things about 1.6x apart. Normalise at ingestion and record which
 * convention the source used; doing it here would be too late. (FG-15 §The trap to avoid)
 */
export const SIGMA_FALLBACK_DIV = 2.45;

/** Above this sigma, mode is `unavailable` — say so rather than guess. (tune) */
export const SIGMA_MAX_M = 50;

/** Tick rate while attached or pulling, Hz. */
export const TICK_HZ_ACTIVE = 1.0;

/** Tick rate while idle, Hz. Battery. */
export const TICK_HZ_IDLE = 0.2;
