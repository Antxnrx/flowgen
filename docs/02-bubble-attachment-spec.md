# 02 — Bubble Attachment Spec

## Motive

An agent must activate when you arrive and release when you leave, using nothing but a noisy
phone GPS. Get it wrong in one direction and conversations are cut off mid-sentence by
position drift; wrong in the other and you are yanked into the wrong agent while walking past.

The **soap bubble** idea — user and agent each carry a position bubble that stretches toward
each other, snaps together, then stretches and breaks on exit — is the right intuition. This
document converts it into an implementable state machine with thresholds derived from
published GPS behaviour, and records the one place where the original model is inverted.

Scope: sparse outdoor placement, consumer open world, GPS only.
Status: **design, unimplemented.** Values marked **(tune)** are hypotheses, not results.

> **Improved, not contradicted, by [04 — Venue Sessions and Identity](04-venue-sessions-and-identity.md).**
> Everything below assumes open world: crowd-placed agents, a server-side nearest-agent query,
> and σ estimated from scatter alone. Inside a bounded venue the user scans a QR at a
> **surveyed** entrance (a fix with σ ≈ 0, which `sigmaFrom` can anchor to), the whole agent
> set arrives in the downloaded bundle so there is no server query, and agent positions are
> surveyed by the venue rather than crowd-placed. See doc 04 G6. The algorithm is unchanged;
> its inputs get better.

---

## Graphs

### G1 — The bubble is the uncertainty distribution

The phone does not know where you are. It knows a probability cloud whose radius is σ, one
standard deviation. The bubble is not something to build on top of a position — it *is* the
position.

```
   crisp GPS, small sigma            poor GPS, large sigma

        ·─·                            ·  ·  ·  ·
      ·  ●  ·    attach boundary     ·     ·    ·  ·
        ·─·      is sharp          ·    ·  ●   ·    ·
                                     ·  ·    ·   ·
    confident: narrow transition       ·  ·  ·  ·
                                   unconfident: wide transition
```

Everything in the original description falls out of this for free:

| Bubble behaviour | What it actually is |
| --- | --- |
| Bubbles stretch toward each other | The transition zone is ±σ wide |
| Snap-attach with force | Containment confidence crosses the upper threshold |
| Stretching on exit | Distance rising through the gap between thresholds |
| Breaks only after walking off | Lower threshold + dwell + a step requirement |
| Fluid, not rigid | σ is live and changes with every fix |

### G2 — The feasibility floor

Standing *exactly* on the agent, containment probability is Rayleigh: `P = 1 − exp(−R²/2σ²)`.
Demanding 90% confidence gives `R ≥ 2.15σ`. This is a floor, not a target — no position on
earth clears a smaller radius. **G2b says what the target is**, because this sentence was
written and then the distinction was quietly dropped everywhere else in the document.

```
  minimum viable agent radius      1 block = 1 m
                      ├────┼────┼────┼────┼────┼────┼────┼────┼────┼────┼─┤
                      0    5   10   15   20   25   30   35   40   45   50 m

  sigma  2 m  (open sky)  ████                                     R ≥ 4.3 m
  sigma  5 m  (light obs) ███████████                              R ≥ 10.8 m
  sigma 10 m  (urban)     ██████████████████████                   R ≥ 21.5 m
  sigma 25 m  (canyon)    ██████████████████████████████████████████████████████  R ≥ 53.8 m
```

At σ = 25 m a viable radius exceeds 50 m, which swallows every other agent at a landmark.
**Auto-attach is mathematically impossible there.** That is a permanent property of urban
canyons, not a bug to tune away — so the picker fallback is a first-class feature.

### G2b — The floor is a *centre* criterion, and almost nothing else

`R ≥ 2.15σ` inverts the Rayleigh form, which is the containment probability at `d = 0` — one
point. Step off it and the guarantee evaporates faster than the phrase "90% confident"
suggests. Measured on the exact integral, at the floor and at the radius that actually holds
90% out to one σ:

```
  where containment is really >= 0.90      █ at or above 0.90   ░ below it

  R = 2.15σ  ██░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░      the gate
  R = 2.61σ  ████████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░▸  the target
             ├────┼────┼────┼────┼────┼────┼────┼────┼────┤
             0   0.25 0.5 0.75  1   1.25 1.5 1.75  2   2.25   d/σ
                                 ▸ bar runs on to the bubble edge at 2.61σ

                  0.90 holds to      as a share of
                  d =                the bubble's area
  R = 2.15σ       0.087σ             0.2%
  R = 2.61σ       1.010σ             15.0%

  P at R = 2.15σ:  0.901  0.894  0.872  0.835  0.784  ...  0.404  at d = 2.15σ
  P at R = 2.61σ:  0.967  0.963  0.952  0.932  0.902  ...  0.596  at d = 2.15σ
                   d/σ=0  0.25   0.5    0.75   1.00
```

**Holding 90% out to `d = σ` needs `R ≥ 2.6019σ`** — 21.0% more radius and 46.5% more ground
than the 2.15 above.

The consequence is sharper in metres than in σ. At σ = 5 m an agent sized *at* the floor is
10.8 m across, and its auto-attach trigger zone is a disc **43 cm wide**. GPS with 5 m error
cannot localise anyone into 43 cm and no pedestrian can aim for it, so auto-attach is
enabled and never fires. Sized at 2.61σ the same agent is 13.0 m across with a **5.05 m**
trigger zone — a place a person can stand.

So these are two numbers doing two jobs, and conflating them was the original error:

| | | answers |
| --- | --- | --- |
| **Gate** | `FLOOR = 2.15` | *May* this agent auto-attach at all? Below it, 90% is unreachable even standing on the anchor, and §Three modes falls back to the picker. Read by `mode()` |
| **Target** | `R_TARGET = 2.61` | How big should this agent **be**? Read when a radius is chosen — by the authoring tool, and by `M5` once an anchor has a surveyed σ |

The floor is not wrong and does not move. It is simply a *disqualifier*, and nothing should
ever be built at it. Both ship in `packages/attach-core`; `floor.test.ts` pins the gate's
trigger zone below 0.1σ and the target's at or above 1σ, so the distinction fails loudly if
anyone collapses it again.

Three further details, pinned in `floor.test.ts` so nobody rediscovers them:

- `2.15` rounds **up** from 2.1459660 — conservative, delivers 0.90086 at the centre.
- `2.61` rounds **up** from 2.6019474, the same direction, deliberately. `2.60` is the
  tempting round number and falls 3.7 × 10⁻⁴ short of 90%.
- `1.28` (the far-field `Z90`) rounds **down** from 1.2815516 — optimistic, delivers
  0.8997274, short by 2.7 × 10⁻⁴. It was the odd one out, and it pointed the same way as
  the gate it belonged to: attach sooner, with less confidence than claimed. FG-16 removed
  that gate, so `Z90` no longer decides anything and the two surviving 90% constants round
  the same, conservative way.

### G3 — Attachment bands, open sky (σ = 2 m, R = 8 m)

Every edge below is a containment threshold, not a distance. `╎` marks the radius itself,
which is a boundary in the geometry and **not** a decision point in the state machine.

```
                  attach        earcon                      break
    ●███████████████████┃▒▒▒▒▒▒▒▒▒▒▒╎▒┃░░░░░░░░░░░░░░░░░░░░░░░░░░┃
    0               5.12          8.53                      15.22
```

| edge | test | at σ = 2 m, R = 8 m |
| --- | --- | --- |
| **attach** | `containment(d, R, σ) ≥ 0.90` | `d ≤ 5.12 m` |
| radius `╎` | — | `8 m`; where `Attached → Stretching` |
| **earcon** | `containment(d, R, σ) ≥ 0.35` | `d ≤ 8.53 m` |
| **break** | `containment(d, 1.6R, σ) ≤ 0.10` | `d ≥ 15.22 m` |

The 10.1 m dead band between attach and break is what makes the snap feel like force rather
than a flicker, and crossing it takes several seconds of deliberate walking. The earcon
lands inside it by construction — same function, lower threshold — so the chime always
arrives while the bubble is still `pulling`, never as a surprise at the moment of attach.

> **Superseded (2026-11-12, FG-16).** This graph read *"entry at `R − 1.28σ`, exit at
> `1.6R + 1.28σ`"* — 5.4 m and 15.4 m. See [§Attachment is a confidence test on both
> edges](#attachment-is-a-confidence-test-on-both-edges). At this σ the correction is
> almost invisible, 5.44 → 5.12 and 15.36 → 15.22, which is exactly why it survived
> review: G3's own example sits at `R/σ = 4`, comfortably far-field. At the feasibility
> floor the same gate was attaching at 0.812 confidence while reporting 0.90.

### G4 — Why facing direction cannot select between agents

Two agents 3 m apart, as the angle they subtend from where you stand. Realistic phone heading
budget is ±15°, and reliable selection needs separation above roughly 3× that.

```
  angular separation of two agents 3 m apart    1 block = 2°
                      ├────┼────┼────┼────┼────┼────┤
                      0   10   20   30   40   50   60°

  viewed from  3 m    ███████████████████████████   53°  usable
  viewed from  5 m    █████████████████             34°  marginal
  viewed from 10 m    █████████                     17°  below sensor budget
  viewed from 20 m    ████                            9°  unusable
                                             ▲
                                   45° reliability threshold
```

Beyond ~5 m, two nearby agents are angularly fused and the compass cannot distinguish them
however deliberately the user turns. Facing is a **tie-break, never a selector.**

### G5 — State machine

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Pulling: candidate in range
    Pulling --> Idle: candidate lost
    Pulling --> Attached: confidence plus dwell plus slowed
    Attached --> Stretching: distance exceeds radius
    Stretching --> Attached: back inside radius
    Stretching --> Cooldown: break gate passed
    Cooldown --> Idle: cooldown elapsed
```

### G6 — Per-tick gate order

```mermaid
flowchart TD
    A["New fix"] --> B{"Fix plausible"}
    B -- "no" --> Z["Discard"]
    B -- "yes" --> C{"Steps in last 3 s"}
    C -- "none" --> D["Freeze position mean, update sigma only"]
    C -- "some" --> E["Update position"]
    D --> F{"Compare sigma to radius"}
    E --> F
    F -- "sigma above 50 m" --> G["Unavailable"]
    F -- "radius below 2.15 sigma" --> H["Picker, ranked list"]
    F -- "radius at or above 2.15 sigma" --> I["Auto-attach eligible"]
```

---

## Summary

### Parameters

| Parameter | Value | Why |
| --- | --- | --- |
| Containment | exact Rice integral | The approximation this doc used to specify was wrong by 0.117 at the attach threshold — see §Containment probability |
| Attach threshold | `containment(d, R, σ) ≥ 0.90` | The decision is a confidence test, not a distance test — and until FG-16 this table said so while specifying a distance test two rows down |
| Detach threshold | `containment(d, 1.6R, σ) ≤ 0.10` | The same 90% confidence, applied to the negated proposition: *outside* the exit ring. One number governs both edges, so they cannot be given inconsistent strictness |
| Earcon threshold | `P ≥ 0.35` | [06](06-ambient-presence-and-earcons.md); same function, lower threshold, so the chime lands in `pulling` by construction |
| σ source | measured stationary scatter | Platform accuracy labels disagree by ~1.6× |
| σ fallback | `accuracy / 2.45` | W3C 95%, 2-D Rayleigh, until a measurement exists |
| Feasibility **gate** | `R ≥ 2.15σ` | 90% containment standing at the centre — **and only there**. Decides whether auto-attach exists; not a size to build at. See G2b |
| Authoring **target** | `R ≥ 2.61σ` | 90% held out to `d = σ`. What an agent is actually sized at. G2b |
| ~~Attach distance~~ | ~~`d ≤ R − 1.28σ`~~ | **Removed by FG-16.** A 1-D distance margin standing in for a 2-D confidence test; attached at 0.812 confidence at the feasibility floor. See below |
| ~~Break distance~~ | ~~`d ≥ 1.6R + 1.28σ`~~ | **Removed by FG-16.** Numerically within 0.13σ of the detach threshold above, but its implied confidence ran from 3.2e-3 to 1.3e-13 across the radii v1 will ship |
| Attach dwell | 2.5 s **(tune)** | Rejects a single lucky fix |
| Attach speed gate | `< 1.0 m/s` **(tune)** | User slowed or stopped, not walking past |
| Exit ratio | `1.6 × R` **(tune)** | Handover hysteresis, easy in and hard out |
| Break dwell | 5 s **(tune)** | Drift is short-lived, walking is not |
| Break steps | ≥ 8 steps **(tune)** | Drift cannot fake footsteps |
| Cooldown | 20 s **(tune)** | Prevents boundary ping-pong |
| Tick rate | 1 Hz active, 0.2 Hz idle | Battery; web means foreground-only |

### Gates

| Gate | Purpose | Failure it prevents |
| --- | --- | --- |
| G0 Fix sanity | Reject impossible motion | GPS spikes teleporting the user |
| G1 Stationary freeze | Freeze mean when no steps | Drift-induced detach — **highest value gate** |
| G2 Mode select | Route to auto / picker / unavailable | Pretending precision we do not have |
| G3 Attach | Confidence + dwell + slowed | Attaching to agents you walked past |
| G4 Hold / stretch | Thin audio, never cut a sentence | Conversations severed by noise |
| G5 Break | Confidence + dwell + steps | Ending a conversation without walking away |
| G6 Cooldown | Suppress re-attach | Repeated greetings while loitering |

**"Highest value gate" now has a number.** FG-16 built the state machine (G2–G6) and
measured what it can do without G1 in front of it. A user standing 3 m off-centre in an 8 m
agent at σ = 2 m, eight synthetic 20-minute tracks:

| with | transitions | detaches |
| --- | --- | --- |
| G2–G6 alone, on raw fixes | **166** | 0 |
| plus the crudest G1 — hold the position whenever no steps were counted | **0** | 0 |
| plus the real G1 — FG-38's `fix-pipeline`: freeze the stationary mean, σ from scatter | **0** | 0 |
| the real G1 with no pedometer — it cannot freeze on a step count it does not have | **166** | 0 |

The state machine's own hysteresis is what holds the detach column at zero: G5's step floor
means drift cannot end a conversation, and that held at every distance tested, including
standing exactly on the radius. What it cannot stop is the audio thinning and recovering 166
times, because 2.5σ excursions past the radius are routine and G4 is right to notice them.
G1 is what makes a stationary user quiet, and nothing downstream substitutes for it. See
[`packages/attach-state`](../packages/attach-state/README.md) §What FG-16's done-when got
wrong.

---

## Detail

### One correction: the original model is inverted

The initial design said a *larger* user bubble — meaning worse accuracy — touches the agent
sooner, so attachment happens earlier. In probability terms that is backwards.

A large σ means **less** confidence that you are inside the radius, not more. If poor accuracy
made attachment easier, every noisy fix near a landmark would spuriously bind you to the
wrong agent — exactly the failure the bubble was invented to prevent.

The correct behaviour is asymmetric:

- **Poor accuracy shrinks the attach zone.** You must be nearer the centre to clear the bar.
- **Poor accuracy widens the hold zone.** Once attached, be reluctant to drop, because a
  distant-looking fix is probably just noise.

"Easy to enter, hard to leave" was right. It simply scales with σ in the opposite direction
from what the fluid image suggests.

### Getting σ, and why the label lies

Platforms report an accuracy radius at **different confidence levels under the same name**:

- W3C Geolocation `coords.accuracy` — specified at **95%** confidence.
- Android `Location.getAccuracy()` — **68%**, documented as "one sigma".

A browser on Android can surface the platform's 68% value through a field the spec defines as
95%. The same integer means two different things, roughly **1.6× apart**, so a threshold tuned
on one platform misbehaves on the other. Both docs additionally conflate 1-D sigma with 2-D
circular containment, a second and smaller error.

**Do not convert. Measure.** When the step detector reports the user is standing still, the
scatter of successive fixes is a direct sample of the position distribution:

```
σ̂ = sqrt( mean( |fix_i − centroid|² ) / 2 )     over ≥ 8 fixes while stationary
```

Platform-independent, self-calibrating, and it degrades gracefully. Keep a per-device rolling
estimate; use the fallback only until the first measurement lands.

### Containment probability

Position error in 2-D is isotropic Gaussian, so distance-from-truth is Rice-distributed about
the true position. For an estimate sitting distance `d` from an agent centre of radius `R`,
with `a = d/σ` and `b = R/σ`:

```
P = ∫₀ᵇ r · exp(−(r² + a²)/2) · I₀(ar) dr   =   1 − Q₁(a, b)
```

**Ship this, not an approximation.** `FG-15` implements it as `containment(d, R, σ)` in
[`packages/attach-core`](../packages/attach-core/README.md) — windowed Simpson quadrature,
512 intervals, worst-case error 3.3 × 10⁻¹⁰. Evaluate it as `r · exp(−(r−a)²/2) · I₀e(ar)`,
where `I₀e(z) = I₀(z)·exp(−z)`; written the first way the two factors underflow and overflow
to `0 × Infinity = NaN`.

> **This section used to specify an approximation, and it was wrong.** Superseded 2026-11-12
> by measurement during `FG-15`. The previous text read "the exact containment probability is
> a Marcum-Q / Rice integral — too expensive per tick" and substituted two regimes:
> `P ≈ 1 − exp(−R²/2σ²)` for `d ≲ σ`, `P ≈ Φ((R−d)/σ)` for `d ≫ σ`.
>
> **The cost premise was wrong by four orders of magnitude.** The integral costs 7.8 µs per
> call. A tick scoring ten candidate agents spends 78 µs, once per second — a 0.008% duty
> cycle, 0.08% on a phone engine ten times slower.
>
> **What the approximation cost in exchange** — all measured, see
> [`containment-table.md`](../packages/attach-core/containment-table.md) §3:
>
> | Defect | Size | Consequence |
> | --- | --- | --- |
> | Overstates containment near the floor | **0.117** at `R = 2.15σ, d = σ` | Reports 0.901 where the truth is 0.784. It is the *attach threshold* reading this number, so auto-attach fires believing it holds 90% confidence while holding 78% |
> | Non-monotonic below `R = 1.635193σ` | up to 0.107 | `P` *rises* as the user walks away, and §Resolving multiple candidates ranks candidates by exactly this number |
> | Discontinuous at `d = σ` | up to 0.107; 0.026 at the floor | The two branches do not meet. A state machine with hysteresis thresholds should not have to reason about a probability that teleports |
> | Changes the attach decision | 4.24% of sampled positions | 4.61% for the earcon |
>
> The root cause is that the near-centre branch is **independent of `d`**: it extends the
> value *at* the centre across the whole disc `d ≤ σ`, while the truth is already falling. In
> auto mode the error is therefore always in the same direction — it reads high, never low —
> so the failure mode is attaching while less confident than claimed.
>
> The approximation survives as `containmentTwoRegime`, exported and tested, so the deviation
> stays measured rather than asserted and a fallback exists if a device ever disagrees about
> the cost. **It must not be used on the tick path.**

Setting `d = 0` collapses the integral to the elementary Rayleigh form
`P = 1 − exp(−R²/2σ²)`, which is what G2's feasibility floor inverts. That is the one point
where the old near-centre branch was exact, and it is why the floor itself is sound even
though the formula it came from is not.

The exact form is monotonic in all three arguments, continuous, and has no seam. Those are
properties the state machine in G5 can rely on without special cases; the approximation
offered none of them.

**"Exact" means exact *given the error model*, and the model is unverified.** The integral
assumes position error is isotropic — circular — and Gaussian. Real GNSS error is often
neither: satellite geometry makes it elliptical, with the major axis wherever the constellation
is thinnest, and multipath gives it a heavier tail than a Gaussian. So the honest claim is
narrower than it looks:

| | Status |
| --- | --- |
| Arithmetic error vs the model | 3.3 × 10⁻¹⁰ — settled |
| Model error vs reality | **unmeasured** |

This matters less than it sounds for the decision at hand, because the approximation was wrong
*in the same model* — replacing it removes an error that was 10⁸ times larger than the
quadrature noise and leaves the modelling question exactly where it was. But it does mean the
0.90 threshold should not be read as a calibrated 90% until `M0` checks the scatter's shape,
not just its width. Falsification test 7 below is that check, and it is cheap: it uses the
same logged fixes as test 1.

### Attachment is a confidence test on both edges

Correcting the containment function exposed a second, independent error in the same
document. This section used to specify attachment **twice**, and §Parameters listed both on
adjacent rows — the first captioned *"the decision is a confidence test, not a distance
test"*, the second being a distance test:

| Attach threshold | `P ≥ 0.90` |
| --- | --- |
| Attach distance | `d ≤ R − 1.28σ` |

`d ≤ R − Z90·σ` is a one-dimensional normal margin: it treats the bubble boundary as a
straight line `R − d` away and asks for 90% of a 1-D error budget. The real test is 2-D and
the boundary is curved, so the margin form over-reaches — at **every** `R/σ`, always in the
attach direction:

| `R/σ` | margin attaches out to | `P ≥ 0.90` holds to | true `P` at the margin edge |
| --- | --- | --- | --- |
| 2.15 — the gate (G2) | 0.870σ | 0.087σ | **0.812** |
| 2.61 — the target (G2b) | 1.330σ | 1.010σ | **0.842** |
| 4 — G3's example | 2.720σ | 2.561σ | 0.870 |
| 10 | 8.720σ | 8.665σ | 0.890 |
| 100 | 98.720σ | 98.713σ | 0.899 |

It converges on 0.90 as `R/σ → ∞`. That is the definition of a far-field approximation, and
the reason it read as correct when written — but phase 1 does not live in the far field.
At the feasibility floor the gate attaches a user standing 0.87σ out, where the true
confidence is 81%, having just been told it is 90%. It never reaches 0.90 even in the
limit, because `Z90` also rounds down.

This is the same defect class as the two-regime containment form above, in the same
direction, on the other half of the same decision. One tell it was never a confidence test:
below `R = 1.28σ` the margin goes negative, so the gate refuses to attach a user standing
*exactly on the anchor*, where containment is 0.56 and rising with `R`. A probability
cannot do that. (`mode` returns `picker` down there, so nothing shipped depended on it.)

**Both edges are now the same call at two thresholds:**

```
attach   containment(d, R, σ)        ≥ 0.90
detach   containment(d, 1.6R, σ)     ≤ 0.10
```

Attaching means *90% confident the user is inside `R`*. Detaching means *90% confident the
user is outside `1.6R`* — and `P(outside X) = 1 − P(inside X)`, so the detach threshold is
not a second tunable but the same confidence level with the proposition negated. The two
edges of the state machine cannot be given inconsistent strictness.

#### Why the break gate changed, when it was not wrong

`d ≥ 1.6R + 1.28σ` is numerically sound, and saying otherwise would repeat the failure
being fixed. At `1.6R` the boundary really is locally flat relative to σ — the regime the
far-field form was derived for — so it lands within 0.13σ of the principled gate:

| `R/σ` | old distance form | `containment(d, 1.6R, σ) ≤ 0.10` |
| --- | --- | --- |
| 2.15 | 4.720σ | 4.595σ |
| 2.61 | 5.456σ | 5.351σ |
| 10 | 17.280σ | 17.251σ |

What it lacked was a *meaning*. This document and [FG-16](09-v1-milestones.md) both describe
detachment as "a separate, lower threshold" — implying a confidence. Held to that
description the distance form fails completely: the containment at its boundary is
**3.2e-3 at `R = 2.15σ` and 1.3e-13 at `R = 10σ`**, ten orders of magnitude of drift in the
quantity it was supposed to hold fixed. It agreed with the right answer by arithmetic
coincidence, and nothing would have reported the day it stopped.

#### Why `EXIT_RATIO` survives

The obvious next move — fold the hysteresis into the thresholds and drop the 1.6 — is
wrong, and the limit shows why. As σ falls, containment becomes a step function and *every*
probability threshold collapses onto `d = R`. A dead band made only of confidence therefore
vanishes exactly when GPS gets good, handing back the boundary ping-pong G6 exists to
prevent. Geometric hysteresis survives that limit: measured out to `R = 200σ`, the detach
ring tends to `1.6R`, approaching it from above and never dipping below.

So the dead band is `(1.6 − 1)·R` at worst and 2.10·R at the floor, and it is never a hair.
Each mechanism does the job the other cannot: **confidence decides *whether* we know where
the user is; geometry decides *how far* they must walk to be let go.**

### Three modes, chosen by live σ

| Condition | Mode | Experience |
| --- | --- | --- |
| `σ ≤ R/2.15` | auto-attach | The intended magic |
| `σ > R/2.15` | picker | "3 agents near you", ranked, user taps |
| `σ > 50 m` **(tune)** | unavailable | Say so rather than guess |

The picker is not an error state. Urban canyons are permanent, so it should look deliberate.

### Resolving multiple candidates

In a consumer open world **density is emergent, not designed.** Nobody plans a tidy layout;
popular landmarks accumulate agents precisely because that is where people want them. So
multi-candidate resolution is a core path, not an edge case.

1. Rank candidates by containment probability `P`.
2. If the top two are within 10% of each other **(tune)**, try the heading tie-break — only
   when the OS reports heading accuracy ≤ 15° **and** the candidates are > 45° apart.
3. Otherwise, show the picker.
4. **Only one agent attached at a time.** The incumbent holds until it breaks on its own
   terms. A better candidate never steals an attachment mid-conversation.

Per G4, step 2 almost never fires beyond 5 m. Plan for the picker to be the common path.

### Placement-time dedup is the real fix

Talk-time resolution cannot recover information the sensors never captured. Pile-ups must be
prevented when an agent is *placed*: enforce minimum spacing between agents from different
authors **(tune)**, and treat a dense cluster at one coordinate as a moderation signal. This
is a platform-governance problem wearing a positioning costume.

**Inside a venue this problem mostly dissolves.** Per [04](04-venue-sessions-and-identity.md),
a venue authors its own agent set against its own floor plan, so spacing is decided by someone
with a commercial interest in the thing working. The paragraph above remains the answer for
open-world placement; venues get it for free. Keep both paths, and expect the picker to be the
common case outdoors and the exception inside a venue.

---

## Reference implementation

```ts
type Fix = { lat: number; lon: number; accuracy: number; t: number; speed?: number };
type Agent = { id: string; lat: number; lon: number; radius: number };
type Mode = 'auto' | 'picker' | 'unavailable';
type State = 'idle' | 'pulling' | 'attached' | 'stretching' | 'cooldown';

const P_ATTACH = 0.90, P_DETACH = 0.10;  // one confidence level, two propositions
// Z90 = 1.28 used to gate attachment and no longer gates anything. It is kept in
// attach-core only to measure the forms it was part of; agent_bubble dropped z_attach.
const FLOOR = 2.15;      // gate:   may this agent auto-attach? 90% at the centre
const R_TARGET = 2.61;   // target: how big should it be? 90% out to d = sigma (G2b)
const EXIT_RATIO = 1.6;
const T_DWELL = 2500, T_EXIT = 5000, T_COOL = 20000;
const V_ATTACH = 1.0, STEPS_TO_BREAK = 8;

/** Empirical sigma from stationary scatter; far more reliable than coords.accuracy. */
function sigmaFrom(stationaryFixes: Fix[], fallback: number): number {
  if (stationaryFixes.length < 8) return fallback / 2.45;   // W3C 95%, 2-D
  const c = centroid(stationaryFixes);
  const ss = stationaryFixes.reduce((a, f) => a + metres(f, c) ** 2, 0);
  return Math.sqrt(ss / stationaryFixes.length / 2);
}

/**
 * The exact Rice integral. `packages/attach-core` is the normative version; this sketch is
 * verified bit-identical to it across sigma 0-20 m, R/sigma 0.5-1000 and d/sigma 0-100.
 *
 * `i0e(z) = I0(z) * exp(-z)` is the exponentially scaled modified Bessel function of the
 * first kind, order zero. See attach-core/src/bessel.ts — it is the only non-elementary
 * piece, and the scaling is what makes the integrand evaluable at all.
 *
 * The two-regime approximation this block used to contain is retained there as
 * `containmentTwoRegime` for comparison only. Do not use it on the tick path.
 */
function containment(d: number, R: number, sigma: number): number {
  if (sigma === 0) return d <= R ? 1 : 0;
  const a = d / sigma, b = R / sigma;
  // integrand mass lies within a few sigma of r = a; window it or accuracy varies with R
  const lo = Math.max(0, a - 8.5), hi = b;
  if (hi <= lo) return 0;
  if (b >= a + 8.5) return 1;
  const n = 512, h = (hi - lo) / n;
  // r * exp(-(r-a)^2/2) * I0e(a*r), not exp(-(r^2+a^2)/2) * I0(a*r) — the latter is
  // 0 * Infinity = NaN for ordinary inputs
  const f = (r: number) => r * Math.exp(-((r - a) ** 2) / 2) * i0e(a * r);
  let sum = f(lo) + f(hi);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * f(lo + i * h);
  return Math.min(1, Math.max(0, (h / 3) * sum));
}

function mode(R: number, sigma: number): Mode {
  if (sigma > 50) return 'unavailable';
  return R >= FLOOR * sigma ? 'auto' : 'picker';
}

/**
 * G0 — reject fixes implying motion the body cannot produce.
 *
 * SUPERSEDED IN BEHAVIOUR (2026-11-14, FG-38). As written this reads GPS noise as motion:
 * on a stationary track at 1 Hz it rejects 57.2% of fixes at sigma = 2 m and 91.7% at 5 m,
 * and keeps the ones that landed close together, which biases sigmaFrom low. The shipped
 * form subtracts minRadiusFor(P_FIX_NOISE = 0.999, sigma_pair) from the distance before
 * dividing by dt; the thresholds below are unchanged. See packages/fix-pipeline §G0 is a
 * correction, and `plausibleAsWritten`, which keeps this form measurable.
 */
function plausible(fix: Fix, prev: Fix | null, stepsSince: number): boolean {
  if (!prev) return true;
  const v = metres(fix, prev) / Math.max((fix.t - prev.t) / 1000, 0.001);
  if (v > 10) return false;
  return !(v > 3 && stepsSince === 0);
}

/**
 * G3 — 90% confident the user is inside the agent, and not walking through it.
 *
 * The distance form this replaced, `d <= R - Z90 * sigma`, attached at 0.812 confidence
 * at the feasibility floor. `attach-core/src/margin.ts` keeps it as `withinAttachMargin`
 * so the error stays measured; it must not be used to decide anything.
 */
function attachable(d: number, R: number, sigma: number, speed: number): boolean {
  return containment(d, R, sigma) >= P_ATTACH && speed < V_ATTACH;
}

/**
 * G5 — 90% confident the user is *outside* the exit ring, having actually walked there.
 *
 * `P_DETACH` is `1 - P_ATTACH`, not an independent knob: same confidence, negated
 * proposition. The hysteresis is `EXIT_RATIO`, which must stay geometric — a dead band
 * made of confidence alone collapses to nothing as sigma shrinks.
 */
function breakable(d: number, R: number, sigma: number, steps: number): boolean {
  return containment(d, EXIT_RATIO * R, sigma) <= P_DETACH && steps >= STEPS_TO_BREAK;
}
```

`T_DWELL` and `T_EXIT` are satisfied by the predicate holding across **every** tick in the
window, not by one sample at the end. A single lucky fix must never flip state.

---

## Falsification tests

Every number above is a hypothesis. Cheapest-first, ordered so the project dies fastest:

| # | Test | Method | Kill condition |
| --- | --- | --- | --- |
| 1 | Stationary drift per device | Stand still 10 min in open field, tree cover, between buildings. Log fixes | If σ exceeds R/2.15 in ordinary places, auto-attach mode does not exist |
| 2 | Reported vs actual accuracy | Compare `coords.accuracy` to measured scatter on iOS Safari and Chrome/Android | Confirms or refutes the ~1.6× label gap on real hardware |
| 3 | Walk-past false attach | Walk past an agent at normal pace, 20× | Any attachment means the speed gate is too loose |
| 4 | Approach-and-stop latency | Time from stopping to greeting. Record the **miss rate** too, not just the latency of the hits | Over ~3 s feels broken; under ~1 s means dwell is too loose. **And if it never fires, the attach zone is smaller than a person can stand in** — the confidence gate is strictly tighter than the distance gate it replaced, so this is now the likelier failure than a slow attach |
| 5 | Boundary loiter | Stand on the attach boundary 5 min, count state flips | Any flip means hysteresis or the stationary freeze failed |
| 6 | Battery | 1 hr at 1 Hz `watchPosition`, screen on | Over ~20% per hour and the session model needs rethinking |
| 7 | **Is the scatter isotropic and Gaussian?** | Reuse test 1's logged fixes. Compare the two principal-axis standard deviations, and the empirical quantiles against a Rayleigh fit | Axis ratio past ~1.5 means containment needs an error *ellipse*, not a radius, and `σ` stops being one number. A heavy tail means the 0.90 threshold is not a calibrated 90% |

Test 1 first. It can invalidate the entire auto-attach premise in an afternoon. **Test 7 is
free once test 1 has run** — same data, different question — and it is the one that says
whether the containment model is right, as opposed to whether the arithmetic is. The σ-scatter
gate in [09](09-v1-milestones.md) should collect both.

---

## Open questions

| Question | Why unresolved |
| --- | --- |
| ~~Does v1 target `R ≥ 2.15σ` or `R ≥ 2.60σ`?~~ | **Resolved** — both, doing different jobs. The floor stays the *gate* on whether auto-attach exists; `R_TARGET = 2.61` is the *authoring target* agents are sized at. See G2b. Asking which one "v1 targets" was itself the confusion: a disqualifier and a design size are not alternatives |
| **Is the earcon far enough ahead of attachment, or too far?** | Sized at the target the earcon crosses at `d ≈ 2.81σ` and attachment at `d ≈ 1.01σ` — at σ = 5 m, a chime about **9 m** before anything can speak. `R_TARGET` does not fix this: it grows the attach zone 11.6× but closes the gap by only 19%, because the earcon boundary moves outward nearly as fast. The lever is the 0.35 threshold, which `FG-33` sweeps; `M4` decides whether it reads as anticipation or as a broken promise |
| ~~Foreground-only~~ | **Resolved** by [03 — Technical Stack](03-technical-stack.md). Going native for on-device inference restores background location and a real pedometer, so the screen need not stay on. G1's step gate now uses `CMPedometer` / Android's step counter rather than hand-rolled accelerometer peak detection |
| ~~Is the exact integral affordable per tick?~~ | **Resolved by measurement** in `FG-15`: 7.8 µs per call, 78 µs for a ten-agent tick at 1 Hz. This document had assumed it was not, without measuring, and specified a wrong approximation on the strength of that assumption for the project's single most load-bearing function |
| **Does a correct gate attach often enough to be a product?** | Replacing `d ≤ R − 1.28σ` with `P ≥ 0.90` shrank the attach zone at every radius — 0.870σ → 0.087σ at the gate, 1.330σ → 1.010σ at the target. That is the point: the zone was being claimed at a confidence it did not hold. But "honest and never fires" is still a dead product, and nothing here says which side of that line v1 lands on. It depends entirely on real σ, so it cannot be answered before M0 — falsification tests 1 and 4 together are the answer, and `R_TARGET` exists precisely so the answer is not forced to be no |
| Who sets `R`? | Authors will inflate it to capture users, and G2 shows large `R` is also the only way to work in poor GPS. Radius is an incentive surface. G2b sharpens this: the honest radius for a given σ is larger than the floor implies |
| Altitude | Agents on different floors or terraces are indistinguishable; GPS altitude is far worse than horizontal |
| ~~Finding an unseen agent~~ | **Resolved by [06](06-ambient-presence-and-earcons.md).** This row asked for "an audible or visual cue, or attachment feels random" — the earcon is exactly that cue, and it lands in the `Pulling` band by construction: 0.35 containment is below the 0.90 attach threshold, so the chime arrives while the bubble is still stretching. Written before 06 existed and left open by oversight once it did |

---

## Sources

**In this repository** — the normative implementation and its measurements:

- [`packages/attach-core`](../packages/attach-core/README.md) — `containment`, `mode`,
  `minRadiusFor`, and the tests that pin every constant in this document.
- [`packages/attach-core/containment-table.md`](../packages/attach-core/containment-table.md)
  — generated probability tables, the approximation's measured error, and the radius-choice
  trade in §4. Readable without reading the code.

**External:**

- [Rice distribution](https://en.wikipedia.org/wiki/Rice_distribution) and the
  [Marcum Q-function](https://en.wikipedia.org/wiki/Marcum_Q-function) — the exact
  containment integral.
- [W3C Geolocation API — accuracy at 95% confidence](https://www.w3.org/TR/2024/REC-geolocation-20240916/)
- [Android `Location` — accuracy at 68% confidence](https://developer.android.com/reference/android/location/Location)
- [Confidence-level discrepancy notes](https://gist.github.com/shamrin/c5864ae378fe4139fbd8)
- [GPS accuracy — ~4.9 m open sky](https://gps-pins.org/en/blog/gps-accuracy-factors)
- [Urban canyon degradation — 10–50 m](https://insidegnss.com/urban-positioning-on-a-smartphone/)
- [Stationary drift inside a ~25 m box](https://logistimatics.com/blogs/guides/gps-drift-causes-prevention)
- [Reliable geofence activation under uncertainty](https://arxiv.org/pdf/2204.00714)
- [Dynamic geofencing hysteresis](https://patents.google.com/patent/US20220303719A1/en)
- [Magnetometer heading accuracy and tilt amplification](https://emerginginvestigators.org/articles/23-153)
- [PWA iOS background limitations](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide)
