# Field-Walk Protocol

## Motive

A field walk is the most expensive data this project will collect. It needs a place, a
person, weather and an afternoon, and if it is unstructured it produces an anecdote that has
to be walked again.

It is also the first time anything in this repo meets real GPS. Doc 02 says plainly that
*"every number above is a hypothesis"*, and doc 06 says its two load-bearing numbers are
*"invented, not measured"*. A walk is how those stop being hypotheses — **but only if what
counts as a pass is decided before anyone walks.** Walk first and judge second, and the
invented numbers get retroactively validated by whoever reads the results most generously.
That is the failure this document exists to prevent, and it is why `FG-31` is a separate
ticket from `FG-32`, the walk itself.

So this document fixes, in advance:

1. **What to walk** — five patterns that mirror `FG-17`'s synthetic ones, so a real walk and
   a synthetic walk of the same pattern can be laid side by side.
2. **Which claim each pattern can kill** — mapped to doc 02 §Falsification tests by number.
3. **How many times**, and why that many.
4. **What gets recorded**, automatically, in which tables and fields, so every walk replays
   through `FG-20`.
5. **Pass and fail, with numbers**, plus the rule for what happens when the result is
   inconclusive.
6. **Conditions**: weather, tree cover, built-up or open, time of day, device.

Status: **protocol, written before the first walk.** Not yet executable — it depends on
`FG-20` (replay), `FG-30` (a surveyed anchor) and a walk recorder that does not exist yet;
see §Preconditions. Once a walk has been run under this file, **the criteria in it do not
change for that walk.** Amendments apply to later walks only, and every walk records the git
SHA of the version it ran under.

> **Where the numbers in this document live.** Doc 08 §Invariant C: a value stated in two
> places is pinned by a test, or it is stated in one place. This file does not pin anything,
> so it follows the second form. Tunables are named by their constant in
> [`attach-core/src/constants.ts`](../../packages/attach-core/src/constants.ts) and their
> value is never restated here. Thresholds taken from doc 02's falsification tests are
> marked **(02 #n)** and that row is the authority. Numbers this protocol invents — rep
> counts, pace bands, gap limits — are marked **(protocol)** and live only here.

---

## Graphs

### G1 — The ground: one spoke, one chord, seven marks

Every pattern is walked against physical marks set out with a tape measure from the
anchor. The marks are **distances computed from the anchor's surveyed σ**, not fixed metres,
so the same protocol works at any anchor.

```
                                    chord (offset 0)
                                          │
                                          │  ±T along the chord for tangential passes
                                          │
   anchor                                 │
     ●────A────────R──E──────────X──────────B──────────────────T     ◄── the spoke
     0   attach  radius earcon   exit    break             turnaround
         edge           edge     ring    edge
     │         │                           │
     ├─ stand  ├─ dead band: attached ─────┤  never detach in here unless
        here     or stretching only           the user has walked past B
```

| mark | how it is computed | at the authoring target, `R = R_TARGET·σ` (doc 02 G2b and §Open questions) | at doc 02 G3's worked example, σ = 2 m, R = 8 m |
| --- | --- | --- | --- |
| **0** | the surveyed anchor, physically marked at survey time | 0 | 0 |
| **A** attach edge | `reachOf(P_ATTACH, R, σ)` | ≈ 1.01σ | 5.12 m |
| **R** radius | `agent.radius_m` | `R_TARGET`·σ | 8 m |
| **E** earcon edge | `reachOf(P_NOTIFY, R, σ)` | ≈ 2.81σ | 8.53 m |
| **X** exit ring | `EXIT_RATIO · R` | — | — |
| **B** break edge | `reachOf(P_DETACH, EXIT_RATIO · R, σ)` | ≈ 5.35σ | 15.22 m |
| **T** turnaround | `B + 15 m` **(protocol)** | — | — |

All four `reachOf` calls are `attach-core` exports; compute them on the laptop the night
before, from `placement_survey.sigma_m` and `agent.radius_m`, and print the sheet. The two
right-hand columns are copies of doc 02's numbers, given only so the sheet can be
sanity-checked: if the printed sheet for σ = 2 m, R = 8 m does not reproduce doc 02 G3,
the sheet is wrong.

`T = B + 15 m` is the break dwell `T_EXIT` walked at doc 06 G2's 1.4 m/s pace — about 7 m —
doubled for GPS lag. A walker who stands at T for 30 s and has still not been detached has
found a break gate that does not fire, not a slow one.

### G2 — Each pattern exists to kill one claim

```mermaid
flowchart LR
    P1["standing_still"] --> T1["02 #1 sigma at the anchor"]
    P1 --> T2["02 #2 accuracy vs sigma"]
    P1 --> T7["02 #7 shape of the scatter"]
    P1 --> G1C["02 G1 stationary freeze"]
    P4["boundary_loiter"] --> T5["02 #5 boundary flips"]
    P4 --> FG32["FG-32 headline: no spurious detach"]
    P3["tangential_pass"] --> T3["02 #3 walk-past false attach"]
    P3 --> N06["06 G1 earcon reaches the passer-by"]
    P2["straight_approach"] --> T4["02 #4 latency and miss rate"]
    P5["walk_away_return"] --> G5C["02 G5 break gate"]
    P5 --> G4C["02 G4 hold, never cut a sentence"]
    P5 --> G6C["02 G6 cooldown"]
    ALL["whole session"] --> T6["02 #6 battery"]
```

Two things this graph makes visible. Doc 02 #6, battery, needs no pattern of its own — a
three-hour walk session at `TICK_HZ_ACTIVE` with the screen on *is* test 6. And
**`walk_away_return` maps to no numbered falsification test at all**: doc 02's table tests
the attach edge three ways and the break edge not once. This protocol supplies criteria
for it (C7–C9) and flags the gap in §Open questions.

### G3 — From the walker's pocket to a replay on the laptop

```mermaid
flowchart TD
    A["Phone: raw platform fixes plus pedometer steps"] --> B["fix rows, source live, every fix, never decimated"]
    B --> C["G0 plausibility, G1 stationary freeze"]
    C --> D["attach-state step, per tick"]
    D --> E["attach_event rows, tunables snapshot"]
    D --> F["earcon selection"]
    F --> G["earcon_event rows, including suppressed"]
    H["Walker taps a mark at each ground mark"] --> I["walk envelope: marks, conditions, protocol SHA"]
    B --> J["Export, FG-20 format"]
    E --> J
    G --> J
    I --> J
    J --> K["Laptop: replay with source replay"]
    K --> L{"Same transitions as live?"}
    L -- "no" --> M["Walk is not evidence. FG-20 bug"]
    L -- "yes" --> N["Score against C1 to C11"]
    N --> O["FG-33 sweeps tunables on the same archive"]
```

The diamond is the point of `FG-20`. A walk whose replay does not reproduce its own live
transitions has measured the recorder, not the bubble, and is scored as **invalid** rather
than as a fail.

### G4 — What each failure costs

```
  criterion fails            the lever                            severity
  ───────────────            ─────────                            ────────
  C1  stationary detach      none — the design, not a tunable     REVISIT DESIGN   ██████████
  C8  dead-band detach       none — conversation severed by noise REVISIT DESIGN   ██████████
  C4  approach never attaches R, i.e. how agents are sized        product question ████████
  C2  stationary flips       G1 implementation                    fix upstream     ██████
  C3  walk-past attaches     V_ATTACH, by replay sweep            retune           ████
  C7  break edge wrong       EXIT_RATIO, T_EXIT, STEPS_TO_BREAK   retune           ████
  C5  approach too slow      T_DWELL, or doc 02 #4's window       retune / amend   ███
  C6  earcon too late        P_NOTIFY, by FG-33's sweep           retune           ███
  C10 battery                the session model (doc 02 #6)        rethink          ██████
```

The top two rows are why `FG-32` names the stationary-detach result as the one that matters
most. A retune is cheap with `FG-20`; a design that detaches people who are standing still
cannot be retuned into one that does not, and finding that at one anchor is far cheaper than
finding it at a venue.

---

## Summary

### Walk patterns

Pattern IDs are the `session.label` vocabulary and are meant to be **the same identifiers
`FG-17` uses** for its synthetic generator — see §Open questions.

| pattern | variant | what the walker does | reps | doc 02 test / claim it can kill |
| --- | --- | --- | --- | --- |
| `standing_still` | `anchor` | Approach to **0**, stop, stand still **5 min** | 3 | #1, #2, #7 re-checked at the anchor; G1 stationary freeze; "a stationary user never detaches" |
| `boundary_loiter` | `attach_edge` | Attach at **0**, step out to **A**, stand **5 min** (02 #5) | 3 | #5. FG-32's headline |
| `boundary_loiter` | `radius` | Attach at **0**, step out to **R**, stand **5 min** | 3 | #5; G4's asymmetric stretch band |
| `boundary_loiter` | `earcon_edge` | From **T**, walk in to **E** without stopping before it, stand **5 min** | 3 | #5 for `pulling`; earcon flicker |
| `tangential_pass` | `through_centre` | Walk the chord through **0** from −T to +T at normal pace, no stop | 20 (02 #3) | #3; earcon arrives before the walker is past (06 G1) |
| `tangential_pass` | `grazing` | Walk a parallel chord at offset **R**, −T to +T, no stop | 20 | #3; earcon at the boundary with no attach possible — FG-33's "chime that lied" input |
| `straight_approach` | `stop_at_anchor` | From **T**, walk the spoke to **0** at normal pace, stop, stand 30 s | 20 | #4: latency **and** miss rate |
| `walk_away_return` | `full` | Attached at **0**, walk to **T**, stand 30 s, walk back to **0**, stand 30 s | 10 | G5 break; G6 cooldown; re-attach |
| `walk_away_return` | `dead_band` | Attached at **0**, walk to **X**, pace slowly between **R** and **X** for 60 s, walk back to **0** | 10 | G4 hold — the user shuffling while talking |

Repetitions are **(protocol)** except where marked (02 #n). Why 20 for the moving patterns:
zero events in 20 bounds the true rate below 13.9% at one-sided 95% confidence; zero in 10
bounds it only below 25.9%. Ten is enough to see a gross failure and not enough to call
anything a pass, so the two patterns whose kill condition is "any" get 20.

### Pass and fail

Evaluated on the **live** run. Replay sweeps on the same data generate hypotheses for the
next walk; they never change the verdict of this one.

| id | pattern | criterion | pass | fail | source |
| --- | --- | --- | --- | --- | --- |
| **C1** | `standing_still`, `boundary_loiter` | detaches during a stationary window | **0** across all 12 reps | any | 02 #5; FG-32 |
| **C2** | `standing_still`, `boundary_loiter` | transitions of any kind during a stationary window | **0** across all 12 reps | any | 02 #5 "any flip" |
| **C3** | `tangential_pass`, both variants | attaches | **0 / 40** | any | 02 #3 "any attachment" |
| **C4** | `straight_approach` | misses: no attach within 30 s of the stop mark | **≤ 2 / 20** | **≥ 6 / 20** | (protocol); 02 #4 asks for the rate, gives no bar |
| **C5** | `straight_approach` | stop mark → `attached` latency | median **≤ 3.0 s** and no rep **< 1.0 s** | median > 3.0 s, or any rep < 1.0 s | 02 #4 "~3 s", "~1 s" |
| **C6** | `tangential_pass` `through_centre` | `idle → pulling` before the walker reaches the chord's centre mark | **≥ 18 / 20** | **< 18 / 20** | (protocol); 06 §Open questions "the walker is past the bubble" |
| **C7** | `walk_away_return` `full` | exactly one detach outbound; it fires before the walker leaves **T**; never while ground-truth `d < X` | **10 / 10** on all three | any rep breaks any of the three | (protocol); 02 G5 |
| **C8** | `walk_away_return` `dead_band` | detaches | **0 / 10** | any | (protocol); 02 G4 "never cut a sentence" |
| **C9** | any | every detach → re-attach pair separated by ≥ `T_COOL` | all | any | 02 G6 |
| **C10** | whole session | battery drain, screen on, `TICK_HZ_ACTIVE` | **≤ 20 % / h** | > 20 % / h | 02 #6 "~20% per hour" |
| **C11** | `straight_approach`, `tangential_pass`, `walk_away_return` `full` | reps containing any spurious transition (§Spurious, defined) | **≤ 10 %** of reps | > 10 % | (protocol); FG-32 "against a target of zero" |

**C4 is the one with a middle.** 3–5 misses out of 20 is inconclusive by design: walk 20
more reps of the same pattern on the same day, then **pass at ≤ 4 / 40, fail otherwise.**
That rule is part of the protocol now, so extending the sample is not a second look at the
data.

**C5 is predicted to fail at the defaults, and that prediction is written down here so
nobody can be surprised by it later.** See §Open questions — the 3 s bar leaves under half a
second for everything except `T_DWELL`. If it fails, the response is a `T_DWELL` sweep by
replay or an amendment to doc 02 #4 by Anton, **not** moving the bar in this file for this
walk.

### Validity — when a rep or a walk is not evidence

A rep that fails a validity check is **kept in the archive, marked invalid, and redone.** It
is never deleted: the count of invalid reps is itself reported.

| id | check | consequence |
| --- | --- | --- |
| **V1** | Replaying the rep through `FG-20` with its own `attach_event.tunables` snapshot reproduces the live `(from_state, to_state, gate)` sequence exactly | Any mismatch: the **whole walk** is invalid until FG-20 is fixed. G3's diamond |
| **V2** | No gap between consecutive `fix.t` longer than 5 s inside a rep **(protocol)** | Rep invalid |
| **V3** | Replayed `mode` is `auto` on ≥ 90 % of the rep's ticks **(protocol)** | Rep does not count toward C1–C8 and C11; reported as a picker-mode rep |
| **V4** | Moving reps: mark-to-mark pace between 1.2 and 2.0 m/s **(protocol)** — clearly above `V_ATTACH`, clearly not jogging | Rep invalid |
| **V5** | Every `attach_event.tunables` equals the `agent_bubble` defaults | **Walk** invalid. Nobody tunes in the field |
| **V6** | The first `standing_still` rep has `mode = auto` on > 50 % of ticks | If not: **stop the walk.** This is doc 02 #1's kill condition, observed at the anchor. Report it as a result, under `FG-39`'s verdict rules |

### Conditions log

Recorded once per walk session, and again per block if anything in the left column changes.
Machine-captured where the platform allows; the rest typed into the recorder's form before
the first rep, not written on paper.

| field | values | why it matters |
| --- | --- | --- |
| `date`, `start_local`, `end_local`, `tz` | ISO 8601 | Satellite geometry varies by hour; `FG-30` makes the same point about re-survey |
| `weather` | `clear` · `partly_cloudy` · `overcast` · `rain` · `haze` | Cloud barely moves GNSS; rain moves the walker, and wet foliage moves multipath |
| `temperature_c` | number | Thermal state of the phone, and doc 03's throttling |
| `environment` | `open_sky` · `tree_cover` · `urban_canyon` | **The same enum `apps/survey` writes**, so a walk joins to the σ-gate run for the same kind of place |
| `canopy_overhead` | `none` · `partial` · `full`, at the anchor and at **T** | Tree cover is per-point, not per-site |
| `built_up_within_30m` | `none` · `low` (≤ 2 storeys) · `high` | Multipath is the heavy tail doc 02 #7 asks about |
| `device` | model, OS version, browser or app build | Doc 02 #2's whole question is per-device |
| `recorder_sha` | git SHA of the recorder build | Replay needs to know which G0/G1 ran |
| `protocol_sha` | git SHA of **this file** at walk time | Which criteria the walk is held to |
| `location_permission` | `precise` · `approximate` | Approximate is snapped to a grid; `FG-39`'s handoff calls the run worthless |
| `low_power_mode` | bool | Throttles location on both platforms |
| `carry` | `hand_screen_up` · `pocket` | §Open questions; hand is the default, matching `FG-39` |
| `walker` | opaque operator id, never a name | The data is timestamped coordinates of where a person stood |
| `battery_start_pct`, `battery_end_pct` | number | C10 |
| `anchor_id`, `survey_sigma_m`, `survey_age_h` | from `agent` and `placement_survey` | The marks were computed from this σ |
| `spoke_bearing_deg`, `chord_bearing_deg` | compass bearing | Anisotropic error makes direction matter; doc 02 #7 |

---

## Detail

### Preconditions — the walk does not start without all of these

| # | needed | owner | status today |
| --- | --- | --- | --- |
| 1 | `FG-39`'s σ verdict, and it is not `picker only` in this anchor's `environment` | Megh | instrument built, not yet run |
| 2 | One anchor with a `placement_survey` row and a physical mark on the ground | `FG-30` | in progress; `placement_survey` is **not** in migration 001 |
| 3 | `R` chosen as `R_TARGET · survey_sigma_m`, rounded **up** to the next whole metre **(protocol)** — up, for the same reason `R_TARGET` itself rounds up | `FG-30` / M5 | — |
| 4 | Replay through the identical code path, with an export format | `FG-20` | to do |
| 5 | A **walk recorder** on the phone meeting §Recorder requirements | unowned — §Open questions | does not exist |
| 6 | G1, the stationary freeze, implemented in the recorder's fix pipeline | unowned — `attach-state` README §What FG-16's done-when got wrong | stand-in only, in a test |
| 7 | A **dry run**: 2 min standing plus 2 min walking anywhere, exported, replayed on the laptop, V1 passes | the walker | — |

Precondition 7 is ten minutes and it is the one most worth not skipping. A walk whose
export does not replay costs a whole afternoon to discover, and a garden costs nothing.

### Recorder requirements — what must be written, and where

Recording is automatic. The walker's only inputs are the conditions form before the first
rep and a tap at each ground mark. Everything else is written by the recorder as it runs.

| what | table / field | rule | why |
| --- | --- | --- | --- |
| One session per rep | `session`: `source = 'live'`, `label = '<walk_id>/<pattern>/<variant>/<rep>'`, `started_at`, `ended_at` | New session for every rep, including invalid ones | Each rep replays alone; doc 06's per-session suppression state resets, so rep 14 of a pass is not swallowed by rep 1's re-arm |
| Every raw fix | `fix`: `t`, `lat`, `lon`, `accuracy_m`, `speed_mps`, `source = 'live'`, `steps_since_prev` | **Before** G0 and G1, not after. Never decimated. `speed_mps` stays `null` when the platform gives none — never 0. `accuracy_m` as reported, not converted | Replay re-runs G0 and G1, so it needs what they saw. A null coerced to 0 passes `attach-state`'s speed gate when the real platform would not have |
| Steps | `fix.steps_since_prev` | From the platform pedometer (doc 02 §Open questions: `CMPedometer` / Android step counter) | G1 and G5 both read it; `db/001_phase1.up.sql` says without it a stored track cannot replay |
| Every transition | `attach_event`: all columns, including `tunables` jsonb, `sigma_m`, `d_m`, `p_containment`, `mode`, `gate`, `thermal_state` | As the reducer emits them | σ is not reconstructible later (doc 05, doc 06 §Schema addition) — and V1 compares replay against exactly these rows |
| Every earcon candidate | `earcon_event`, **including** `suppressed_by` rows; `outcome` filled when known | As doc 06 §Schema addition specifies | `FG-33` sweeps `P_NOTIFY` and analyses `outcome` on this archive |
| The anchor | `agent`, `agent_bubble`, `placement_survey` rows, exported with the walk | Snapshot, even though they live elsewhere | A replay six months later must not depend on today's database |
| Initial pipeline state | walk envelope `initial_state` per session | Whatever σ estimator state the recorder starts a session with, written down | If σ carries across sessions on the phone and not in the export, V1 fails for reasons that are not bugs |
| Ground marks | walk envelope `marks[]`: `{ t, session_id, mark }`, where `mark` ∈ `0 A R E X B T chord_centre stop` | One tap per mark, on the recorder's own clock | Ground truth for C5, C6 and C7. The only thing in a walk that is not a sensor reading |
| Conditions | walk envelope `conditions` | §Conditions log | No column for them exists; see §Open questions |
| Per-tick trace | walk envelope `ticks[]`: `{ t, d, sigma, p, mode, state }` | Optional | Not used for scoring. Localises a V1 mismatch to the tick where live and replay first disagree |

The walk envelope is a JSON file shaped like `apps/survey`'s `flowgen.survey.v1` — a header
plus arrays — and named `flowgen.walk.v1` until `FG-20` defines the real export format, at
which point this table defers to it. The `fix` field names already match the survey file,
on purpose, so a survey run and a walk differ in envelope only.

**The walker's screen must not drive the walker.** The recorder may show state, for
debugging, but every action in the patterns is triggered by a ground mark or a timer, never
by what the app says. A walker who can see `pulling` will slow down before the stop mark,
and C5 will measure their courtesy. The one exception is the start of a rep, which waits for
`idle` so reps do not bleed into each other's cooldown.

### Spurious transitions, defined

`FG-32` asks for "spurious transitions per walk, against a target of zero". That needs a
definition before the walk, or it becomes whatever the reader decides. For each pattern the
**expected** sequence is fixed below; a spurious transition is any transition beyond it.

| pattern · variant | expected sequence, live |
| --- | --- |
| `standing_still` · `anchor` | `idle→pulling`, `pulling→attached`, then **nothing** for the 5 min stand |
| `boundary_loiter` · `attach_edge`, `radius` | as above to `attached`; at most one `attached→stretching` while stepping out; **nothing** for the 5 min stand |
| `boundary_loiter` · `earcon_edge` | `idle→pulling`; **nothing** for the 5 min stand |
| `tangential_pass` · both | `idle→pulling`, `pulling→idle` |
| `straight_approach` · `stop_at_anchor` | `idle→pulling`, `pulling→attached` |
| `walk_away_return` · `full` | `attached→stretching`, `stretching→cooldown`, `cooldown→idle`, `idle→pulling`, `pulling→attached` |
| `walk_away_return` · `dead_band` | any number of `attached⇄stretching` — the walker crosses R on purpose — and **no** `stretching→cooldown` |

A **stationary window** starts 10 s after the walker's stop mark **(protocol)** — time for
`speed_mps` to settle — and ends at the 5 min timer. C1 and C2 count only inside it.

### The walker's card

Printed, laminated, and readable by someone who has never opened `docs/`. It is the whole of
what the walker needs in the field.

1. **Night before.** Print the mark sheet for this anchor (G1). Charge the phone to 100 %.
   Run the dry run (Precondition 7) and do not walk if it fails.
2. **At the site.** Find the anchor mark. Pick the spoke: a straight clear line at least
   **T** long. Pick the chord: perpendicular to the spoke through the anchor, at least
   **2T** long, plus a parallel line **R** to one side. Tape-measure and chalk every mark.
3. **Phone.** Precise location on. Low-power mode off. Auto-lock never. Hold it in your hand,
   screen up, the whole time unless the block says `pocket`. Fill in the conditions form.
   Note the battery percentage.
4. **Order.** Walk the blocks in this order, which is doc 02's cheapest-kill-first order:
   `standing_still` → `boundary_loiter` → `tangential_pass` → `straight_approach` →
   `walk_away_return`. If `standing_still`'s first rep says `picker` most of the time,
   **stop and report** — that is the answer (V6).
5. **Every rep.** Start a new rep in the app. Wait for it to show `idle`. Then do exactly
   what the pattern table says. Tap the mark button **as your foot crosses** each chalk mark,
   when you stop, and at the chord's centre. Walk at your ordinary pace. Do not look at the
   screen between marks.
6. **If something goes wrong** — a phone call, a dog, you stopped by accident — finish the
   rep anyway, tap `invalid`, and do it again. Do not delete it.
7. **End.** Note the battery percentage. Export. AirDrop or copy the file to the laptop the
   same day.

A full session is about **3½ hours** of walking plus half an hour of marking out — long
enough that time of day drifts across it. The order is fixed and recorded rather than
randomised, because a walker juggling a random schedule makes more mistakes than the drift
costs; the recommended second walk runs the blocks in **reverse** order, which separates
the two.

### After the walk

1. Commit the export on `FG-32`'s branch. The repo is private and stays so; the file is
   precise timestamped coordinates of where a person stood.
2. Import, then replay every rep with its own tunables snapshot. Score V1 first. If V1 fails
   anywhere, stop: the walk is not evidence until `FG-20` is fixed.
3. Score V2–V6, then C1–C11 on the valid reps. Fill a table with the same ids, the
   threshold, the observed value and the verdict, and put it in `FG-32`'s `## Measured`
   field per doc 08 — a date, a device, a procedure, a number, and where the raw data lives.
4. Generate `FG-17`'s synthetic counterpart of each pattern at the walk's own live σ, its
   measured pace, and the same ground geometry, 20 seeds each, and lay the transition
   counts beside the real ones. **Reported, not judged.** The synthetic generator assumes
   independent fixes and real GPS error is correlated over minutes (`apps/survey` §Open
   questions), so the expected disagreement is fewer, longer excursions in the real data.
   A large gap in the other direction is a finding about doc 02 #7, not about the walk.
5. Hand the archive to `FG-33`. Its threshold sweeps run on these files, by replay.

**A tunable that a replay sweep prefers becomes the new default only after a *new* walk,
under this protocol, passes with it.** Tuning on the walk and then scoring on the same walk
is the retroactive validation this document exists to stop, with more steps.

### Recorded, not judged

These come out of the same data and are worth having, but either no document gives them a
threshold yet or another ticket already owns the verdict. Inventing a bar for them here would
be exactly the failure the Motive describes.

| measurement | from | verdict owned by |
| --- | --- | --- |
| Live σ at the anchor vs `placement_survey.sigma_m` | `standing_still` | `FG-30` (is re-survey comparable) |
| `accuracy_m / σ` | `standing_still` | `FG-39`, doc 02 #2 |
| Axis ratio, `d90 / σ` | `standing_still`, `boundary_loiter` | `FG-39`, doc 02 #7 |
| Offset between the live stationary centroid at **0** and `agent.location` | `standing_still` | nobody yet — §Open questions |
| `idle→pulling` rate on `grazing` passes | `tangential_pass` | `FG-33`. At `d = R` containment is about 0.42–0.45 (attach-core `containment`, at the authoring target and at doc 02 G3's example), so the earcon is close to a coin flip there by construction |
| Earcon lead distance: ground-truth `d` at `idle→pulling` minus at `pulling→attached` | `straight_approach` | `FG-33`; doc 02 §Open questions "Is the earcon far enough ahead" |
| Detach latency: crossing **B** → `stretching→cooldown` | `walk_away_return` | nobody; doc 02 has no target |
| Fraction of ticks with `speed_mps = null` while `mode = auto` | all | `attach-state` README asks for exactly this; if it is high, auto-attach is silently off |
| `earcon_event.outcome` distribution | all | `FG-33` |

---

## Open questions

| question | why it is open | who decides |
| --- | --- | --- |
| **Doc 02 #4's window contradicts `T_DWELL`.** | Latency is measured from stopping. The reducer cannot attach until the predicate has held for `T_DWELL`, sampled at `TICK_HZ_ACTIVE`, and the speed gate cannot pass until `speed_mps` — a lagging platform estimate — drops under `V_ATTACH`. With the current constants that leaves under 0.5 s of the "~3 s" bar for tick quantisation and speed lag together. C5 is therefore predicted to fail at defaults. Either `T_DWELL` is too long or the bar is too tight, and that is a doc 02 decision, not a field one | **Anton**, in doc 02 |
| **Doc 02 §Falsification tests never tests the break edge.** | Tests #3, #4 and #5 all probe attachment; G4, G5 and G6 have no numbered test. C7–C9 here fill the gap, but a doc 02 test 8 (or a pointer to this file) would put it where readers of doc 02 will look | **Anton**, in doc 02 |
| **Nothing owns the walk recorder.** | `apps/survey` reads W3C geolocation, has no pedometer, runs no reducer and writes no rows. The walk needs fixes with `steps_since_prev`, G0/G1, `attach-state`, earcon selection and row writing, on the phone. Doc 09 implies the M4 app does this; no ticket says so | **Anton**, a ticket |
| **Nothing owns G1.** | `attach-state`'s README says the stationary freeze "needs a ticket of its own against the fix pipeline". C1 and C2 test it in the field. Without it, FG-16 measured 166 flips across eight 20-minute synthetic stands — this walk would re-measure a known failure | **Anton**, a ticket |
| **Conditions and marks have no schema home.** | `session` has only `label`. The walk envelope carries them for now. `FG-20`'s export format should decide whether they become a `walk` table, a `session.meta jsonb`, or stay in the file | `FG-20` / doc 05 |
| **Doc 05's "store a decimated track" would break replay.** | Doc 05 §Open questions leans toward "transitions plus a decimated track" for 2-hour walks. A decimated walk cannot reproduce its own transitions (V1), so for walks under this protocol the answer has to be *never decimate*. Consumer sessions may differ | doc 05, at phase 3 |
| **Hand or pocket?** | v1's sentence (doc 09 G1) is *phone in a pocket*; `FG-39` measured σ with the phone in hand, screen up. This protocol defaults to hand so the walk's σ is comparable to the gate's. A `pocket` block of `straight_approach` and `tangential_pass` is the one that tests the product sentence, but in a pocket the walker cannot tap marks — it needs a headset button or a second person | **Anton** |
| **Pattern ids are not shared yet.** | `FG-17` names five patterns in prose and has not shipped identifiers. This file proposes `standing_still`, `straight_approach`, `tangential_pass`, `boundary_loiter`, `walk_away_return`. Whichever lands in code first, the other conforms — two vocabularies for one comparison is the drift Invariant C is about | `FG-17` |
| **The agent's location is an estimate; the chalk mark is not.** | `agent.location` is a survey centroid, which has its own error; the marks are tape-measured from the physical spot. That offset is real and users experience it too, so it is not a confound — but if it exceeds about 1σ the rings on the ground no longer mean what the sheet says. Recorded, not judged, until someone sets a bar | `FG-30` |
| **Does each rep's session reset doc 06's suppression state?** | One session per rep assumes `EarconState` is per session, as doc 06's reference implementation has it. If the shipped recorder keeps it per device, the 45-minute re-arm will swallow rep 2 onward — still recorded in `earcon_event` with `suppressed_by`, so the data survives, but C6 would need the candidate row rather than the chime | `FG-18` |
| **Is one anchor, one environment enough?** | `FG-32` asks for one walk per pattern. Doc 09 §Open questions "Where is the M6 walk" says open ground tests less than tree-lined, building-adjacent ground. Recommended: the first walk where `FG-39` says auto-attach exists, and a second at a harder `environment` | Megh, after `FG-39` |

---

## Sources

**In this repository:**

- [`docs/02-bubble-attachment-spec.md`](../02-bubble-attachment-spec.md) — §Falsification
  tests (the claims), G2b and G3 (the rings), G5 and §Gates (the transitions),
  §Parameters (which values are `(tune)`).
- [`docs/05-data-model-and-contracts.md`](../05-data-model-and-contracts.md) — `fix.source`,
  `placement_survey`, the decimation open question.
- [`docs/06-ambient-presence-and-earcons.md`](../06-ambient-presence-and-earcons.md) — G1
  (the passer-by), §Schema addition (`earcon_event`), §Open questions on 0.35 and the budget.
- [`docs/08-work-tracking-and-agent-conventions.md`](../08-work-tracking-and-agent-conventions.md)
  — §Invariant C; the `## Measured` field the results land in.
- [`docs/09-v1-milestones.md`](../09-v1-milestones.md) — M5's exit, *"a field-walk protocol
  is written before anyone walks"*; M6; §Open questions on where and who.
- [`db/001_phase1.up.sql`](../../db/001_phase1.up.sql) — the authoritative shapes of `session`,
  `fix`, `attach_event`, `earcon_event`, `agent_bubble`.
- [`packages/attach-core`](../../packages/attach-core/README.md) — `containment`, `reachOf`,
  `mode`, and every constant named above.
- [`packages/attach-state`](../../packages/attach-state/README.md) — the reducer the walk
  exercises, its expected transitions, and the G1 measurement.
- [`apps/survey`](../../apps/survey/README.md) — the `environment` enum, the envelope shape,
  and the field habits (precise location, auto-lock, phone in hand) this protocol inherits.

**Tickets:** `FG-31` (this), `FG-32` (the walk), `FG-33` (the sweep), `FG-17` (the synthetic
counterparts), `FG-20` (replay), `FG-30` (the anchor), `FG-39` (the σ gate).

**Statistics:** the rep-count bounds are one-sided 95% Clopper–Pearson upper limits for zero
events — 1 − 0.05^(1/n), which is 13.9% at n = 20 and 25.9% at n = 10.
