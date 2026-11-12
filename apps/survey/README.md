# `@flowgen/survey`

The instrument for M0's σ gate. One page, no build, no network after load, and
nothing about it reaches a database.

## Motive

Doc 09's gate ledger has one row that can end the project in an afternoon:

> **σ scatter, three environments** — *M5's radius, and whether auto-attach mode exists at all.*

Everything downstream of a GPS fix is sized from σ. `R_TARGET = 2.61` turns a σ into a
radius; `FLOOR = 2.15` decides whether that radius may auto-attach at all. Neither number
means anything until someone stands outside and measures the σ that feeds them. Doc 02 says
so plainly — *"every number above is a hypothesis"* — and lists the measurement as
falsification test 1, first, because it is the cheapest way for the project to die.

This page is that test. It is **not** the placement survey tool (`FG-30`), which writes an
agent anchor to the database and belongs to phase 3. The two are the same gesture — *stand
still, log fixes, compute the scatter* — and `FG-30` is that plus **press save**. Pulling
the measurement half forward costs a page and buys the gate.

## The chain this measures

```
  stand still
  for 10 min  ──►  ~600 fixes  ──►  centroid  ──►  σ = √(Σd²/n/2)   ← doc 02 sigmaFrom
                                                      │
                        ┌─────────────────────────────┴───────────────────────────┐
                        ▼                                                         ▼
              R = 2.61 σ                                             is R ≥ 2.15 σ ?
              how big an agent                                       may it auto-attach
              must be built here                                     at the size we wanted
                        │                                                         │
                        ▼                                                         ▼
              σ = 3 m  →   R =  7.8 m                              R = 8 m needs σ ≤ 3.72 m
              σ = 5 m  →   R = 13.1 m                              σ = 5 m  →  picker only
              σ = 8 m  →   R = 20.9 m                              σ > 50 m →  unavailable
```

The second branch is the kill condition. An 8 m agent — the size doc 02's worked examples
use throughout — needs **σ ≤ 3.72 m**. If ordinary Indian street-level σ comes in at 8 m,
auto-attach does not exist and v1 becomes picker-first. That is a product decision, and it
costs an afternoon to make instead of five milestones.

## What to run, and what each number kills

| readout | lands on | if it does not | doc 02 test |
| --- | --- | --- | --- |
| **σ** | whatever the place gives | — this *is* the measurement | 1 |
| **verdict for R** | `auto-attach` at R = 8 m | `picker only` ⇒ v1 is picker-first, and M5's radius grows | 1 |
| **accuracy ÷ σ** | `2.45` if the platform reports the W3C 95% radius | `≈ 1.00` means it reports 1σ and `SIGMA_FALLBACK_DIV` is wrong for this device | 2 |
| **axis ratio** | `1.00` if the scatter is isotropic | past **1.50**, containment needs an error *ellipse* and σ stops being one number | 7 |
| **d₉₀ ÷ σ** | `2.146` if the scatter is Rayleigh | a heavy tail means `P_ATTACH = 0.90` is not a calibrated 90% | 7 |

Tests 2 and 7 are free once test 1 has run — same fixes, different questions — which is why
the page computes all five live rather than making three trips outside.

## Running it

```bash
brew install cloudflared                   # once; no account needed
npm run serve --workspace @flowgen/survey  # serves the page and raises the tunnel
```

One command, one terminal. It prints the HTTPS URL in a box and copies it to the clipboard,
so on the phone you tap the Safari address bar and paste rather than typing four random
words outdoors — Universal Clipboard, same Apple ID, Bluetooth and Wi-Fi on. `ctrl-c` stops
both. `--no-tunnel` serves locally only, for working on the page itself.

The tunnel is **delivery only**: once the page has loaded it makes no further request, so
the laptop can sleep and the tunnel can die mid-walk without costing a fix.

Two failure modes this deliberately removes, both of which look like a broken tunnel and
are not:

- Running the server and the tunnel as two commands, and stopping one before starting the
  other. The tunnel comes up perfectly and every request 502s against a dead origin.
- Pointing the tunnel at `localhost`. `cloudflared` resolves that to `::1` first and reports
  `connection refused on [::1]:8080`. It spawns against `127.0.0.1` explicitly now.

Plain `http://<lan-ip>` does **not** work and never will: `navigator.geolocation` requires a
secure context, and the page says so rather than silently collecting nothing. `ngrok` is
also on this machine and works, but wants a free signup for an authtoken.

## The field protocol

Three sites, ten minutes each, one afternoon.

| | |
| --- | --- |
| **where** | open sky · tree cover · between buildings. Doc 02 test 1's three environments, and the spread between them matters more than any single value |
| **how long** | 10 min ≈ 600 fixes. The `n − 1` correction on σ is 7% at the `n ≥ 8` floor doc 05 puts on `placement_survey` and 0.1% at 600 — ten minutes is what makes the estimator's own bias stop mattering |
| **hold it** | in your hand, screen up, stationary. **Not** in a pocket: the body blocks sky and you would be measuring your trouser leg |
| **stand still** | genuinely still. Any walking contaminates the scatter with real displacement, and σ reads high |
| **screen** | the page takes a wake lock where the browser has one. On iOS also set Auto-Lock to Never — Safari suspends the tab on lock and the run silently stops |
| **write down** | the device, the OS version, the browser, the weather, and whether the sky was clear overhead. All of it ends up in the JSON except the weather and the sky |

**Keep a GPS-logger app running at the same time, on the same phone, if you have one.**
It costs nothing and it answers test 2 properly: a logger reads the *native* location API,
the page reads the *W3C* one, and the whole question is whether those two report accuracy on
the same convention. Two files from one stand is the measurement; one file is half of it.

## Handing the data back

Press **Save / Share** at the end of each site.

- **iOS** — Share sheet → AirDrop to the Mac. This is the only route out of Safari that
  does not go through a cloud.
- **Android / desktop** — downloads a `.json`.

Drop the files into `apps/survey/data/` and say the word. They are the evidence behind the
gate row, so they are committed, not scratch — doc 09's M0 is done when *"six rows carry a
date, a device and a value"*, and a value with no fixes behind it is a claim again.

**Send the raw file, not the summary.** The page's own `derived` block is a convenience and
is recomputed on the laptop from `fixes`; if the two ever disagree, `fixes` is the
measurement. σ comes from the scatter, and `coords.accuracy` is precisely the number doc 02
§"Getting σ" showed lies by about 1.6×. A summary cannot be re-asked a different question —
test 7 needs every point.

```jsonc
{
  "schema": "flowgen.survey.v1",
  "site": "cubbon-park-lawn",
  "environment": "open_sky",            // open_sky | tree_cover | urban_canyon | indoor
  "intended_radius_m": 8,
  "started_at": "2026-11-13T09:12:03.421Z",
  "ended_at":   "2026-11-13T09:22:04.887Z",
  "accuracy_convention": "unknown",     // test 2 decides this; the page will not guess
  "device": { "user_agent": "…", "platform": "…", "dpr": 3, "screen": "393x852", "tz": "Asia/Kolkata" },
  "geolocation_options": { "enableHighAccuracy": true, "maximumAge": 0, "timeout": 30000 },
  "derived": { "n": 600, "sigma_m": 3.15, "axis_ratio": 1.07, "…": "convenience only" },
  "fixes": [
    { "t": "…", "lat": 12.9716, "lon": 77.5946, "accuracy_m": 7.6, "speed_mps": null,
      "heading": null, "altitude_m": 912.4, "altitude_accuracy_m": 3.2 }
  ]
}
```

`t`, `lat`, `lon`, `accuracy_m` and `speed_mps` are named for the `fix` table in
`db/001_phase1.up.sql` on purpose: a survey file is a `fix` insert with `source = 'live'`,
and the first real track FG-20 replays can be one of these.

## Layout

| path | what |
| --- | --- |
| `index.html` | The screen. No maths — it imports `survey-math.js` and renders. |
| `survey-math.js` | The arithmetic. Plain `.js` because a browser must load it verbatim. |
| `serve.ts` | Static file server, and the tunnel it spawns beside itself. Zero dependencies. |
| `test/survey-math.test.ts` | The cross-checks. `npm test --workspace @flowgen/survey`. |
| `data/` | Measured runs land here. Committed — they are the gate's evidence. |

## Three things worth defending

**The maths is in a separate `.js` file, not inline in the page.** Inline would have been one
file instead of three, and untestable: Node cannot import a `<script>` block. Splitting it
means `test/survey-math.test.ts` imports the exact file Safari loads, so there is no second
implementation that passes here and differs in the field — the same argument that keeps
`attach-core` pure.

**Four constants are duplicated, and a test pins them.** A browser cannot import
`attach-core`'s `.ts` sources — there is no build step, by design. So `FLOOR`, `R_TARGET`,
`SIGMA_MAX_M` and `SIGMA_FALLBACK_DIV` exist twice. Doc 08 **Invariant C** allows that only
with a test, and `survey-math.test.ts` asserts all four against the originals, plus a test
that the page still *imports* the module rather than having had the maths pasted back into
it during a quick fix. Without that second test the first four go vacuous.

**The projection is checked against the published WGS84 degree lengths.** This is the first
code in the repo that converts latitude and longitude into metres, and a wrong projection
does not throw — it returns a σ that is plausibly sized and quietly wrong by a few percent,
which is the size of the effect being measured. The test compares the ellipsoid radii at six
latitudes against standard reference values that share no code and no derivation with
`metresPerRadian`, to within 2 m per degree. When `attach-core` grows a geo→metres function,
this is the reference it should be checked against.

## What it deliberately does not do

- **No database.** It does not write `placement_survey`, which is not in the phase-1
  migration anyway. The gate needs a number, not a row.
- **No agent placement.** It never asks "where is the agent" — only "how badly does this
  phone know where *it* is". Anchoring an agent is `FG-30`, phase 3.
- **No containment.** It imports none of `attach-core`'s probability code and does not need
  to: the three thresholds it reports are ratios, and the exact Rice integral has nothing to
  say about a scatter plot.
- **No guess at the accuracy convention.** `accuracy_convention` is written as `"unknown"`
  in every file. The ratio readout is evidence; deciding what it means is test 2's job and
  it happens on the laptop, against more than one device.

## Open questions

| question | why unresolved |
| --- | --- |
| Does browser σ match native σ on the same phone? | The page reads the W3C API; a logger app reads the platform's. Doc 02 test 2 assumes the gap is in the *reported accuracy*, not in the *positions* — but Chrome on Android may also use a different location provider than a native app, which would move the scatter too. Running both at once is the only way to find out, and it is why the protocol above asks for two files |
| Is 10 minutes long enough? | It kills the estimator bias, but GPS error is correlated over minutes — 600 fixes are not 600 independent samples, so the σ it reports has a wider confidence interval than √n suggests. Three sites and a re-run at one of them is the cheap check |
| Should `sigmaFrom` keep dividing by `n`? | Doc 02 specifies `n`, so the page ships `n` and shows the `n − 1` form beside it. At the `n ≥ 8` floor `placement_survey` allows, the two differ by 7% — which matters for a 30-second survey and not for a 10-minute one. Resolve it when `FG-30` picks a survey duration, not before |
| Do the survey files belong in a public repo one day? | They are precise coordinates of where Anton stood, with timestamps. The repo is private, which is why committing them is fine today. If it is ever opened, this directory is the first thing to check |

## Sources

- [`docs/02-bubble-attachment-spec.md`](../../docs/02-bubble-attachment-spec.md) — §Getting σ,
  §Three modes, the `sigmaFrom` reference implementation, and falsification tests 1, 2 and 7.
- [`docs/05-data-model-and-contracts.md`](../../docs/05-data-model-and-contracts.md) —
  §Provenance (why we survey rather than source coordinates), and the `placement_survey`
  sketch this page deliberately stops short of.
- [`docs/08-work-tracking-and-agent-conventions.md`](../../docs/08-work-tracking-and-agent-conventions.md)
  — §Invariant C, which the four mirrored constants are governed by.
- [`docs/09-v1-milestones.md`](../../docs/09-v1-milestones.md) — M0's gate ledger, and the
  cost-of-the-kill graph that puts this measurement first.
- [`packages/attach-core`](../../packages/attach-core/README.md) — `FLOOR`, `R_TARGET` and
  `mode()`, which `verdict()` is checked against.
