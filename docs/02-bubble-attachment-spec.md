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
earth clears a smaller radius.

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

### G3 — Attachment bands, open sky (σ = 2 m, R = 8 m)

```
  agent
  centre
    │         attach           hold            stretching           break
    ●───────────┬───────────────┬────────────────────────┬──────────────▶ distance
    0        5.4 m            8 m                     15.4 m

    │◀─ enter ─▶│                                        │
    │           │◀──────── 10 m dead band ──────────────▶│
                  several seconds of deliberate walking
```

Entry at `R − 1.28σ`, exit at `1.6R + 1.28σ`. The 10 m dead band between them is what makes
the snap feel like force rather than a flicker.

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
| σ source | measured stationary scatter | Platform accuracy labels disagree by ~1.6× |
| σ fallback | `accuracy / 2.45` | W3C 95%, 2-D Rayleigh, until a measurement exists |
| Feasibility floor | `R ≥ 2.15σ` | 90% containment standing at the centre |
| Attach distance | `d ≤ R − 1.28σ` | 90% confidence, far-field form |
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
| G5 Break | Distance + dwell + steps | Ending a conversation without walking away |
| G6 Cooldown | Suppress re-attach | Repeated greetings while loitering |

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

Position error in 2-D is isotropic Gaussian, so distance-from-truth is Rayleigh-distributed.
For an estimate sitting distance `d` from an agent centre of radius `R`, the exact containment
probability is a Marcum-Q / Rice integral — too expensive per tick. Two regimes suffice:

```
d ≲ σ   near the centre:              P ≈ 1 − exp( −R² / (2σ²) )
d ≫ σ   boundary looks locally flat:  P ≈ Φ( (R − d) / σ )
```

Setting `d = 0` in the first form yields the feasibility floor in G2.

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

const Z90 = 1.28;        // far-field 90% margin
const FLOOR = 2.15;      // R >= FLOOR * sigma for 90% at the centre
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

function containment(d: number, R: number, sigma: number): number {
  if (sigma <= 0) return d <= R ? 1 : 0;
  return d <= sigma
    ? 1 - Math.exp(-(R * R) / (2 * sigma * sigma))   // near centre, Rayleigh
    : phi((R - d) / sigma);                          // far field, locally flat
}

function mode(R: number, sigma: number): Mode {
  if (sigma > 50) return 'unavailable';
  return R >= FLOOR * sigma ? 'auto' : 'picker';
}

/** G0 — reject fixes implying motion the body cannot produce. */
function plausible(fix: Fix, prev: Fix | null, stepsSince: number): boolean {
  if (!prev) return true;
  const v = metres(fix, prev) / Math.max((fix.t - prev.t) / 1000, 0.001);
  if (v > 10) return false;
  return !(v > 3 && stepsSince === 0);
}

function attachable(d: number, R: number, sigma: number, speed: number): boolean {
  return d <= R - Z90 * sigma && speed < V_ATTACH;
}

function breakable(d: number, R: number, sigma: number, steps: number): boolean {
  return d >= EXIT_RATIO * R + Z90 * sigma && steps >= STEPS_TO_BREAK;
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
| 4 | Approach-and-stop latency | Time from stopping to greeting | Over ~3 s feels broken; under ~1 s means dwell is too loose |
| 5 | Boundary loiter | Stand on the attach boundary 5 min, count state flips | Any flip means hysteresis or the stationary freeze failed |
| 6 | Battery | 1 hr at 1 Hz `watchPosition`, screen on | Over ~20% per hour and the session model needs rethinking |

Test 1 first. It can invalidate the entire auto-attach premise in an afternoon.

---

## Open questions

| Question | Why unresolved |
| --- | --- |
| ~~Foreground-only~~ | **Resolved** by [03 — Technical Stack](03-technical-stack.md). Going native for on-device inference restores background location and a real pedometer, so the screen need not stay on. G1's step gate now uses `CMPedometer` / Android's step counter rather than hand-rolled accelerometer peak detection |
| Who sets `R`? | Authors will inflate it to capture users, and G2 shows large `R` is also the only way to work in poor GPS. Radius is an incentive surface |
| Altitude | Agents on different floors or terraces are indistinguishable; GPS altitude is far worse than horizontal |
| ~~Finding an unseen agent~~ | **Resolved by [06](06-ambient-presence-and-earcons.md).** This row asked for "an audible or visual cue, or attachment feels random" — the earcon is exactly that cue, and it lands in the `Pulling` band by construction: 0.35 containment is below the 0.90 attach threshold, so the chime arrives while the bubble is still stretching. Written before 06 existed and left open by oversight once it did |

---

## Sources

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
