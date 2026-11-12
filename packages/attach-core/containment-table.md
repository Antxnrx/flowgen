# `containment(d, R, sigma)` — reference table

**Generated file — do not edit.** Regenerate with `npm run table` in
`packages/attach-core`. Committed so that a change to the positioning maths arrives as
a reviewable diff instead of a silent shift in behaviour.

## Motive

One function decides both whether an agent attaches and whether its earcon fires, at
two thresholds — `P_ATTACH = 0.9` and `P_NOTIFY = 0.35`. That
makes it the single thing in phase 1 worth checking by eye. These tables exist so the
check does not require reading a Bessel function.

`containment(d, R, sigma)` is the probability that the user's **true** position lies
inside an agent of radius `R`, given a position estimate `d` metres from the agent
centre and a per-axis uncertainty of `sigma` metres. It is the exact Rice integral,
evaluated with 512 Simpson intervals; worst-case quadrature error 3.3e-10.

## 1. In metres — a 15 m agent at three plausible uncertainties

The table to read first. `sigma = 2 m` is a good open-sky fix, `5 m` is ordinary
street-level, `10 m` is a bad urban fix. **M0 has not yet measured which of these is
typical**, and that measurement decides whether auto-attach exists at all.

| distance `d` | σ = 2 m | σ = 5 m | σ = 10 m |
| --- | --- | --- | --- |
| 0 m | 1.000 **attach** | 0.989 **attach** | 0.675 earcon |
| 2 m | 1.000 **attach** | 0.985 **attach** | 0.668 earcon |
| 5 m | 1.000 **attach** | 0.956 **attach** | 0.631 earcon |
| 8 m | 1.000 **attach** | 0.878 earcon | 0.566 earcon |
| 10 m | 0.992 **attach** | 0.786 earcon | 0.512 earcon |
| 12 m | 0.923 **attach** | 0.659 earcon | 0.451 earcon |
| 15 m | 0.473 earcon | 0.433 earcon | 0.356 earcon |
| 18 m | 0.059 — | 0.225 — | 0.264 — |
| 22 m | 0.000 — | 0.062 — | 0.161 — |
| 30 m | 0.000 — | 0.001 — | 0.041 — |

| | σ = 2 m | σ = 5 m | σ = 10 m |
| --- | --- | --- | --- |
| mode at R = 15 m | `auto` | `auto` | `picker` |
| R needed for `auto` | 4.300 m | 10.750 m | 21.500 m |

At `σ = 10 m` a 15 m agent is below the feasibility floor — `15 < 2.15 × 10` — so
auto-attach does not exist for it and doc 02 §Three modes falls back to the picker.
The probability is still reported honestly; it is the *mode* that withdraws the
automatic decision.

## 2. Normalised — the only two numbers that matter are `d/σ` and `R/σ`

Containment is scale-invariant: multiply `d`, `R` and `σ` by the same factor and the
probability does not move. So the whole function is this one table, and section 1 is a
special case of it. Useful when choosing a radius for a surveyed anchor (M5).

| `d/σ` ↓ `R/σ` → | **1** | **1.635193** | **2.15** | **2.61** | **3** | **4** | **6** |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 0.3935 | 0.7373 | 0.9009 | 0.9668 | 0.9889 | 0.9997 | 1.0000 |
| 0.25 | 0.3841 | 0.7264 | 0.8937 | 0.9633 | 0.9873 | 0.9996 | 1.0000 |
| 0.5 | 0.3573 | 0.6944 | 0.8720 | 0.9521 | 0.9822 | 0.9993 | 1.0000 |
| 0.75 | 0.3166 | 0.6432 | 0.8353 | 0.9321 | 0.9724 | 0.9986 | 1.0000 |
| 1 | 0.2671 | 0.5764 | 0.7837 | 0.9015 | 0.9563 | 0.9971 | 1.0000 |
| 1.5 | 0.1638 | 0.4154 | 0.6390 | 0.8020 | 0.8962 | 0.9892 | 1.0000 |
| 2 | 0.0819 | 0.2550 | 0.4594 | 0.6496 | 0.7856 | 0.9659 | 0.9999 |
| 3 | 0.0108 | 0.0552 | 0.1465 | 0.2834 | 0.4325 | 0.8035 | 0.9980 |
| 4 | 0.0006 | 0.0052 | 0.0216 | 0.0610 | 0.1259 | 0.4497 | 0.9711 |
| 6 | 0.0000 | 0.0000 | 0.0000 | 0.0002 | 0.0009 | 0.0178 | 0.4666 |

The three named columns:

- **1.635193** — below this the two-regime approximation doc 02 specifies becomes
  non-monotonic. Irrelevant to the shipped function; kept as a landmark.
- **2.15** — the feasibility **gate**, `FLOOR`. 90% at `d = 0` and, as the
  column shows, nowhere much else. It decides whether `mode` is `auto`; it is not a
  size to build at.
- **2.61** — the authoring **target**, `R_TARGET`: 90% held all the way out
  to `d = σ`. Costs 21.0% more radius and
  46.5% more area than the `2.15` column beside it.
  Rounded up from 2.6019; `2.60` would fall 3.7e-4 short of 90%.

Scale invariance, checked rather than asserted:

| scale | `d` | `R` | `σ` | P |
| --- | --- | --- | --- | --- |
| ×0.1 | 0.1 | 0.215 | 0.1 | 0.783670448939 |
| ×1 | 1 | 2.15 | 1 | 0.783670448939 |
| ×10 | 10 | 21.5 | 10 | 0.783670448939 |
| ×100 | 100 | 215 | 100 | 0.783670448939 |

## 3. What doc 02's approximation would have done instead

Doc 02 §Containment probability specifies a two-regime closed form, on the grounds
that the exact integral is "too expensive per tick". Measured, the exact integral costs
7.8 µs per call, so a tick scoring ten candidate agents spends 78 µs once per second —
a 0.008% duty cycle. The premise was wrong by about four orders of magnitude, and the
approximation bought in exchange is wrong where it matters most: at the feasibility
floor, at the attach threshold.

At `R = 2.15 σ`, the radius the floor says is just sufficient:

| `d/σ` | exact | doc 02 | error | doc 02 decides | truth decides |
| --- | --- | --- | --- | --- | --- |
| 0 | 0.9009 | 0.9009 |  0.0000 | attach | attach |
| 0.25 | 0.8937 | 0.9009 | +0.0072 | attach ⚠ | earcon |
| 0.5 | 0.8720 | 0.9009 | +0.0289 | attach ⚠ | earcon |
| 0.75 | 0.8353 | 0.9009 | +0.0655 | attach ⚠ | earcon |
| 1 | 0.7837 | 0.9009 | +0.1172 | attach ⚠ | earcon |
| 1.0001 | 0.7836 | 0.8749 | +0.0913 | earcon | earcon |
| 1.5 | 0.6390 | 0.7422 | +0.1031 | earcon | earcon |
| 2 | 0.4594 | 0.5596 | +0.1002 | earcon | earcon |
| 2.15 | 0.4043 | 0.5000 | +0.0957 | earcon | earcon |
| 3 | 0.1465 | 0.1977 | +0.0512 | — | — |

The rows marked ⚠ are the failure: the approximation reports 0.90 and attaches,
believing it has 90% confidence, while actually holding 78%. It does this because its
near-centre branch is **independent of `d`** — it extends the value at the exact centre
across the whole disc `d ≤ σ`, while the truth is already falling.

The `1.0001` row is the other defect visible in one line: crossing `d = σ` the
approximation *drops* by 0.026, because the two branches do not meet. The exact
function moves by 0.0001 across the same step.

Swept over `σ` 1–12 m, `R/σ` 1–10 and `d` out to `1.5 R` — 10,803 positions:

| | value | where |
| --- | --- | --- |
| worst error, anywhere | 0.2329 | d = 1.000 σ, R = 1.000 σ |
| worst error where auto-attach is possible | 0.1172 | d = 1.000 σ, R = 2.150 σ |
| attach decision differs | 4.24% | — |
| earcon decision differs | 4.61% | — |
| worst discontinuity at `d = σ` | 0.1065 | `R = 1.000 σ` |
| non-monotonic below | `R = 1.635193 σ` | rises as the user walks away |

The error is **always in the same direction** in auto mode: the approximation reads
high, never low. So the failure mode is attaching while less confident than it claims,
not refusing to attach when it could.

`containmentTwoRegime` is still exported and still tested, so the deviation stays
measurable and the fallback is ready if a real device ever disagrees about the cost.
**Do not use it on the tick path.**

## 4. Choosing a radius

What M5 needs once a real anchor has a surveyed `σ`. `minRadiusFor(p, σ)` inverts the
centre probability; `radiusToHold(p, reach, σ)` is the honest version of the same
question, and the third column is it at `reach = 1`. The `0.9` row of that column is
where `R_TARGET` comes from.

| target P at centre | `R/σ` | `R/σ` to hold it out to `d = σ` | cost in area |
| --- | --- | --- | --- |
| 0.35 | 0.9282 | 1.1725 | +60% |
| 0.5 | 1.1774 | 1.4755 | +57% |
| 0.75 | 1.6651 | 2.0519 | +52% |
| 0.9 | 2.1460 | 2.6019 | +47% |
| 0.95 | 2.4477 | 2.9398 | +44% |
| 0.99 | 3.0349 | 3.5845 | +40% |

`0.35` is the earcon threshold and `0.9` the attach threshold,
so those two rows are the ones phase 1 actually reads. The last column is the price of
the stronger promise: a bubble that is 90% confident anywhere within one σ of the anchor
needs 47.0% more ground than one that is 90% confident only at the anchor itself.

Note the baseline. This column divides by the unrounded `2.1460` of the
same row, not by the published floor of `2.15` — against 2.15 the same cost reads
46.5%, which is what doc 02 G2b quotes. Same fact, two baselines,
two numbers; `floor.test.ts` pins both so neither drifts into the other's place.

## 5. The three decision edges

What the state machine actually reads. Every edge is this one function at a threshold;
doc 02 used to specify the outer two as distances instead, and `src/margin.ts` records
what that cost. `detach` is deliberately evaluated against the **exit ring** `1.6 R`,
not against `R` — that geometric step is the hysteresis, and it is the only part of the
dead band that survives `σ → 0`.

| `R/σ` | attach `P ≥ 0.9` | earcon `P ≥ 0.35` | detach `P(1.6R) ≤ 0.1` | dead band |
| --- | --- | --- | --- | --- |
| 2.15 *(gate)* | 0.087 σ | 2.302 σ | 4.595 σ | 4.508 σ = 2.097 R |
| 2.61 *(target)* | 1.010 σ | 2.806 σ | 5.351 σ | 4.341 σ = 1.663 R |
| 3 | 1.477 σ | 3.222 σ | 5.988 σ | 4.511 σ = 1.504 R |
| 4 | 2.561 σ | 4.263 σ | 7.610 σ | 5.049 σ = 1.262 R |
| 6 | 4.623 σ | 6.304 σ | 10.832 σ | 6.209 σ = 1.035 R |
| 10 | 8.665 σ | 10.336 σ | 17.251 σ | 8.587 σ = 0.859 R |
| 20 | 18.693 σ | 20.361 σ | 33.266 σ | 14.574 σ = 0.729 R |

The ordering `attach < earcon < detach` holds at every radius, which is what makes a
machine with hysteresis coherent: no ring is ever both attachable and detachable, so no
tick can flip the state twice. The dead band is widest at the gate and narrows towards
`(1.6 − 1) R` as `σ` shrinks — it never closes. `margin.test.ts` pins both.

Read the gate row carefully. An agent sized at `2.15 σ` has an attach edge at
`0.087 σ` and an earcon edge at `2.302 σ`: the chime fires
**27× further out** than anything can attach. That is G2b's finding in the
state machine's own units, and the reason the gate is not a size. At the target the
same ratio is 2.8×, which is still a long walk and still M4's problem.

## Open questions

- **What is `σ` in ordinary places?** Unmeasured. M0's scatter gate. If it exceeds
  `R / 2.15` where agents will really sit, v1 becomes picker-first.
- ~~**Which `R/σ` does v1 target?**~~ **Resolved** — both, doing different jobs.
  `FLOOR = 2.15` stays the gate deciding whether `mode` is `auto`;
  `R_TARGET = 2.61` is what agents are sized at. Collapsing the two into one
  number was the original error: read as a size, the floor builds agents whose attach
  trigger zone is centimetres wide.
- **Does `0.35` put the earcon far enough ahead of attachment?** FG-33
  sweeps it, and the gap survives `R_TARGET` largely intact:

  | sized at | earcon at | attach at | gap |
  | --- | --- | --- | --- |
  | gate `2.15` | `2.302 σ` | `0.087 σ` | `2.215 σ` |
  | target `2.61` | `2.806 σ` | `1.010 σ` | `1.796 σ` |

  `R_TARGET` is not the fix here. It grows the **attach zone** by
  11.6×, which is its
  whole purpose, but it closes the earcon gap by only 18.9%
  — the earcon boundary moves outward almost as fast as the attach boundary does. At
  σ = 5 m the user still hears the chime 8.978 m before anything can
  speak. Whether that reads as anticipation or as a broken promise is M4's question,
  and lowering `0.35` is the lever, not the radius.

## Sources

- `docs/02-bubble-attachment-spec.md` §Containment probability (corrected by FG-15 —
  §3 above is what it used to say), §Three modes, §Parameters, G2b.
- `docs/06-ambient-presence-and-earcons.md` §Trigger and delivery — `0.35`.
- `db/001_phase1.up.sql` — `agent_bubble` column defaults, pinned to
  `src/constants.ts` by `test/constants-match-db.test.ts`.
- Rice distribution / Marcum Q-function, for the integral itself.
