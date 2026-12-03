/**
 * Doc 02 §Parameters, in one place.
 *
 * **Twelve** of these are the numbers `agent_bubble` carries as column defaults in
 * `db/001_phase1.up.sql`. Two copies of a number drift, and it has already happened twice
 * in this repo. So `constants-match-db.test.ts` reads the migration as *text* and asserts
 * every value here equals the column default there, in both directions. Reading a .sql
 * file is not importing a database driver, so `attach-core` stays pure.
 *
 * The other **fourteen** are exempted there, each with a written reason. {@link P_ATTACH},
 * {@link P_DETACH} and {@link R_TARGET} are policy rather than per-agent knobs; {@link Z90}
 * is a superseded gate that parameterises nothing. {@link REARM_MS}, {@link SESSION_BUDGET}
 * and {@link IGNORE_LIMIT} are doc 06's earcon suppression ladder (FG-18): limits on how
 * often the *product* may speak up, which an agent must not be able to loosen for itself.
 * The last seven belong to the fix pipeline (FG-38), which runs once per fix *before* any
 * agent is evaluated, so none of them can vary per agent: {@link V_FIX_MAX},
 * {@link V_STEPLESS_MAX} and {@link P_FIX_NOISE} are G0; {@link T_STILL} and
 * {@link N_SCATTER_MIN} are G1 and `sigmaFrom`; {@link P_ACCURACY_W3C} and
 * {@link P_ACCURACY_ANDROID} describe two platform APIs, not anything we chose. A constant
 * that is neither mirrored nor exempted fails the suite.
 *
 * Doc 06's reference implementation states the earcon numbers a second time, in prose and
 * in code. `constants-match-doc06.test.ts` reads that document as text and pins them too.
 *
 * This paragraph said "thirteen" and "the other three" for one commit after FG-16 dropped
 * `z_attach`, because the test pinned the count in the *migration* header and not in this
 * one. It pins both now — doc 08 §Invariant C: a value stated in two places is pinned by a
 * test, or it is stated in one place. Prose that describes a number is a copy of it.
 *
 * Nine of these are marked **(tune)** — seven by doc 02, two by FG-38 — and are starting
 * hypotheses, not results. None has been measured on hardware. Anything that reads them should read
 * them from `agent_bubble` per agent, not import them — they are here so the defaults
 * have exactly one definition, not so they can be hard-coded a second time.
 */

/** Containment at which an agent attaches. Doc 02 §Three modes. */
export const P_ATTACH = 0.9;

/**
 * Containment at which an attached agent lets go: detach once
 * `containment(d, EXIT_RATIO * R, sigma) <= P_DETACH`.
 *
 * Not an independent threshold — it is {@link P_ATTACH} with the proposition negated.
 * Attaching means "90% confident the user is inside `R`"; detaching means "90% confident
 * the user is outside `EXIT_RATIO * R`", and `P(outside X) = 1 - P(inside X)`. One
 * confidence level, two statements, so the two edges of the state machine cannot be
 * given inconsistent strictness.
 *
 * The hysteresis lives entirely in {@link EXIT_RATIO}, where doc 02 put it, and it has to:
 * a pure confidence gate collapses both edges onto `d = R` as `sigma -> 0`, which hands
 * boundary ping-pong back the moment GPS gets good. Geometric hysteresis survives that
 * limit — the detach ring tends to `1.6 R` rather than to `R`.
 *
 * Replaces doc 02's `d >= EXIT_RATIO * R + Z90 * sigma`, which it agrees with to within
 * centimetres but, unlike it, actually means something. See `src/margin.ts`.
 *
 * Written as the literal `0.1` rather than as `1 - P_ATTACH`, which evaluates to
 * 0.09999999999999998 — binary floating point has no exact tenth. The derivation is the
 * definition and `margin.test.ts` asserts it to within one ulp, but the *value* has to be
 * the number a human would write: it ends up in log lines, in `attach_event.tunables`
 * snapshots and in sweep output, and a threshold that prints as 0.09999999999999998 will
 * eventually be read as a typo and "fixed" by someone rounding it to something else.
 */
export const P_DETACH = 0.1;

/** Containment at which the presence earcon fires. Doc 06 §Trigger and delivery. */
export const P_NOTIFY = 0.35;

/**
 * Per-agent earcon re-arm, ms: an agent that chimed may not chime again for 45 minutes.
 * Doc 06 §Suppression policy — "the same agent announcing itself on every pass".
 *
 * The earcon's *global* cooldown is not declared here: doc 06 defines it as doc 02's
 * {@link T_COOL}, and a second constant with the same value would be a second home for
 * one number. `@flowgen/earcon` reads `T_COOL` directly.
 */
export const REARM_MS = 45 * 60_000;

/**
 * Earcon chimes allowed per session (one visit, doc 04). Doc 06 G5: the defence against
 * habituation is scarcity, not rate-limiting — thirty agents firing once each is the
 * problem, and no cooldown addresses it. Modelled, not measured; doc 06 §Open questions.
 */
export const SESSION_BUDGET = 5;

/**
 * Unanswered chimes after which an agent goes silent for the session. Doc 06 G5's
 * ignore-decay: "stop pitching what was declined twice".
 */
export const IGNORE_LIMIT = 2;

/**
 * Far-field 90% margin. **Superseded as a gate**; retained because the fallback sigma
 * derivation and `src/margin.ts` both still need the number.
 *
 * Doc 02 §Parameters used this to gate attachment — `d <= R - Z90 * sigma` — and that is
 * a 1-D distance margin standing in for a 2-D confidence test. It attaches at 0.812
 * containment at the feasibility floor while reporting 0.90. {@link P_ATTACH} against
 * {@link containment} is the gate now; `withinAttachMargin` keeps the old form measurable.
 *
 * Doc 02 also rounds this to 1.28 — see `floor.test.ts`, which shows the rounding goes
 * the wrong way and costs 0.00027 of probability. Both errors point the same way: attach
 * sooner, with less confidence than claimed.
 */
export const Z90 = 1.28;

/**
 * Feasibility floor: `R >= FLOOR * sigma` gives 90% containment standing at the centre.
 * Below it, auto-attach does not exist and doc 02 §Three modes falls back to the picker.
 *
 * **This is a gate, not a target.** It answers "is auto-attach possible here", and it
 * answers it about a single point — the centre. An agent sized *at* the floor has a
 * 90%-confident region reaching `d = 0.087 sigma`: at sigma = 5 m that is a trigger zone
 * 43 cm wide, which no GPS can resolve and no pedestrian can aim for. Size agents with
 * {@link R_TARGET}; use this only to decide whether `mode` is `auto` at all.
 */
export const FLOOR = 2.15;

/**
 * Authoring target: `R >= R_TARGET * sigma` holds 90% containment out to `d = sigma`.
 *
 * What {@link FLOOR} sounds like it promises but does not. The floor is 90% confident if
 * the user stands exactly on the anchor; this is 90% confident anywhere within one sigma
 * of it — which is where the user will actually be, sigma being the width of the error
 * that put them there. Costs 21.0% more radius and 46.5% more ground than the floor.
 *
 * Rounded **up** from 2.6019474, deliberately: rounding down to 2.60 falls 3.7e-4 short
 * of 90% and repeats {@link Z90}'s mistake. Both 90% constants now err the same way.
 *
 * Not an `agent_bubble` column, because it is consumed when an agent's radius is chosen
 * and never read again — the radius itself is what persists. See
 * `constants-match-db.test.ts` §NOT_STORED. M5 is the first consumer, once a real anchor
 * has a surveyed sigma.
 */
export const R_TARGET = 2.61;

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

// ---------------------------------------------------------------------------------------
// The fix pipeline — doc 02 G0 and G1, upstream of every agent. FG-38.
//
// None of these can be per-agent, and that is the reason none has an `agent_bubble`
// column: the pipeline decides where *the user* is, once per fix, and only then is that
// position scored against each candidate. A per-agent G1 window would put the same user in
// two places at once.
// ---------------------------------------------------------------------------------------

/**
 * G0 ceiling, m/s. A fix implying faster motion than this is discarded. Doc 02 §Reference
 * implementation `plausible`. A pedestrian product: cars and trains are out of scope.
 */
export const V_FIX_MAX = 10;

/**
 * G0 stepless ceiling, m/s. With **zero** steps counted since the previous accepted fix,
 * motion faster than this is discarded. Doc 02 `plausible`. Only applies when the step
 * count is known — a missing pedometer is not evidence of standing still.
 */
export const V_STEPLESS_MAX = 3;

/**
 * G0 noise allowance, as a confidence. **Not in doc 02; FG-38's correction to it.** (tune)
 *
 * Doc 02's `plausible` divides raw fix-to-fix distance by `dt`, which treats GPS noise as
 * motion. Two independent fixes of one stationary user sit `Rayleigh(sigma * sqrt 2)` apart,
 * so at sigma = 2 m and 1 Hz the stepless rule as written rejects **over half** of an honest
 * stationary stream — and rejects it selectively, keeping the fixes that happen to land
 * close together, which biases `sigmaFrom` low and makes every containment overconfident.
 *
 * So G0 subtracts the distance noise alone could explain before converting to a speed: the
 * `P_FIX_NOISE` quantile of that Rayleigh, i.e. `minRadiusFor(P_FIX_NOISE, sigma_pair)`.
 * At 0.999 a stationary pair is wrongly called motion one time in a thousand *before* the
 * speed limit is even applied. `fix-pipeline/test/g0.test.ts` measures both forms.
 */
export const P_FIX_NOISE = 0.999;

/**
 * G1 window, ms: no steps counted for this long and the position mean freezes. Doc 02 G6
 * "steps in last 3 s". Long enough to cover pedometer reporting latency — `CMPedometer`
 * batches — and short enough that a user who stops is frozen before the attach dwell
 * ({@link T_DWELL}) would have finished. (tune)
 */
export const T_STILL = 3000;

/**
 * Fewest stationary fixes `sigmaFrom` will measure scatter from; below it, sigma is the
 * normalised platform accuracy. Doc 02 §Getting sigma, "over >= 8 fixes while stationary".
 */
export const N_SCATTER_MIN = 8;

/**
 * W3C `coords.accuracy` is the radius of **95%** confidence. {@link SIGMA_FALLBACK_DIV} is
 * this, as a 2-D Rayleigh quantile in units of sigma — 2.4477, rounded to 2.45. The
 * derivation is pinned in `fix-pipeline/test/sigma.test.ts`.
 */
export const P_ACCURACY_W3C = 0.95;

/**
 * Android `Location.getAccuracy()` is the radius of **68%** confidence — documented as a
 * circle, so as a 2-D Rayleigh quantile it is 1.5096 sigma, not the "one sigma" its own
 * docs call it. Same field name as W3C, a 1.62x different meaning. FG-15 §The trap.
 */
export const P_ACCURACY_ANDROID = 0.68;
