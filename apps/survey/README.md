# `@flowgen/survey`

The instrument for M0's σ gate, and the placement survey tool for M5. One page, no
build, no network after load. The page never talks to a database; a placement file
reaches one through `ingest.ts`, on the laptop.

## Motive

Doc 09's gate ledger has one row that can end the project in an afternoon:

> **σ scatter, three environments** — *M5's radius, and whether auto-attach mode exists at all.*

Everything downstream of a GPS fix is sized from σ. `R_TARGET = 2.61` turns a σ into a
radius; `FLOOR = 2.15` decides whether that radius may auto-attach at all. Neither number
means anything until someone stands outside and measures the σ that feeds them. Doc 02 says
so plainly — *"every number above is a hypothesis"* — and lists the measurement as
falsification test 1, first, because it is the cheapest way for the project to die.

This page is that test. Since `FG-30` it is also the placement survey tool, which writes an
agent anchor to the database and belongs to phase 3. The two are the same gesture — *stand
still, log fixes, compute the scatter* — and `FG-30` is that plus **press save**. Pulling
the measurement half forward cost a page and bought the gate; the placement half is a
**Purpose** switch on the same page, so the two cannot drift into different maths. See
[§Placement](#placement-fg-30).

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
| **how long** | 10 min ≈ 600 fixes. The `n − 1` correction on σ is 7% at `sigmaFrom`'s `n ≥ 8` floor, 0.17% at the 300-fix placement floor and 0.08% at 600 — ten minutes is what makes the estimator's own bias stop mattering |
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

## Placement (FG-30)

Set **Purpose** to *agent placement*. The page then asks for three more things and saves
a different file:

| field | stored as | why |
| --- | --- | --- |
| agent name | `agent.name` | The label field doubles as it. Each name remembers its agent id on this phone, so standing at `gate-west` again re-surveys the same agent |
| agent id | `placement_survey.agent_id` | Minted at the first Start. Paste an id from the database to re-survey that agent from a different phone |
| operator | `surveyed_by` and `operator` | One opaque uuid per browser until `account` exists, plus the name you type |
| sky overhead | `sky` | Asked in both modes. FG-30 wants it, and the comparison is what will show whether it matters |

Time of day is recorded with the device's IANA zone. Environment is the same sky-view list
FG-39 uses.

The hold is the same ten minutes. **The floor is 300 fixes**, about five minutes. Below it
the page still saves the file, because losing a stand to a validation rule is the worst
outcome available, but warns that ingest will refuse it. The refusal lives at the database
boundary, in `ingest.ts` and in the migration's own constraint.

```bash
# on the laptop, after AirDrop
mv ~/Downloads/placement-*.json apps/survey/data/
npm run db:up && npm run db:migrate          # once
node apps/survey/ingest.ts apps/survey/data/placement-gate-west-*.json | npm run -s db:sql
```

`ingest.ts` recomputes σ, the centroid and every ratio from `fixes` with the same
`summarise` the page ran. The page's `derived` block is ignored, and if it disagrees you
get a warning. One bad file refuses the whole batch, so a half-ingested afternoon never
exists. The schema and its seven deviations from doc 05 are in
[`db/README.md`](../../db/README.md#migration-002-placement_survey-fg-30).

### Re-survey is comparable, not just possible

GPS error changes with time of day and with which satellites are overhead, so a second
number taken under a different sky is not a before-and-after. Two things make it one:

- **Where.** `compareSurveys` measures how far the centroid moved and checks it against a
  90% noise bound, `2.146 × √(σ₁² + σ₂²)`. The bound assumes each centroid is a single draw
  of its own σ, which is the loose end of what correlated fixes allow. A move past it means
  the point moved, or the operator stood somewhere else. A move inside it proves nothing.
- **Under what sky.** GPS satellites orbit twice per *sidereal* day, so the constellation
  over a point repeats every 23 h 56 m 4 s, about four minutes earlier each calendar day.
  The page shows the sidereal offset between the two surveys: near 0 means the same GPS sky,
  near ±12 h the most different one. It is a proxy, because phones also use Galileo and
  GLONASS, which repeat over 10 and 8 days, and the W3C API exposes no satellite list.

While a placement runs, the page shows this live against the last saved survey of the same
agent id on this phone. In the database, `placement_survey_drift` gives every survey's
distance from the anchor and its local hour.

**A re-survey never moves the agent.** The first survey of an id creates the agent at its
centroid; later ones are stored beside it. Moving an anchor is a decision, not a side effect
of standing somewhere again.

### Which σ is stored

The `n` form, doc 02's `sigmaFrom`. The `FG-30` handoff left this open; the reasoning is in
[`db/README.md`](../../db/README.md#migration-002-placement_survey-fg-30). In short, an
anchor's σ has to come from the same estimator as the live σ it gets compared with. At 300
fixes the two forms differ by 0.17%. `fix_count` is stored beside it, so the `n − 1` form
is recoverable exactly if the decision is ever reversed.

## Layout

| path | what |
| --- | --- |
| `index.html` | The screen. No maths — it imports `survey-math.js` and renders. |
| `survey-math.js` | The arithmetic, including `compareSurveys` and the placement constants. Plain `.js` because a browser must load it verbatim. |
| `serve.ts` | Static file server, and the tunnel it spawns beside itself. Zero dependencies. Serves an **allowlist**, `index.html` and `survey-math.js`, and nothing else. |
| `ingest.ts` | A placement file in, the SQL that stores it out. Laptop only; never served. |
| `test/survey-math.test.ts` | The cross-checks. `npm test --workspace @flowgen/survey`. |
| `test/placement.test.ts` | FG-30: migration 002 against the code, ingest, and comparability. |
| `test/fixture.ts` | Synthetic surveys with a known answer. Also run by `db/verify.sh`. |
| `data/` | Measured runs land here. Committed, because they are the evidence. **Never served, never deployed.** |

**Deploying the page means copying exactly the files in `serve.ts`'s `PUBLIC` set.** Before
FG-30 the server handed out anything under this directory, `data/` included, to anyone
with the tunnel URL. A test now fails if `data/` or any `.ts` file is on the list, or if the
page imports a module that is not.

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

FG-30 added a second set with the same rule. The 300-fix floor, the `environment`, `sky`
and `method` lists, and `ingest.ts`'s column list each also live in
`db/002_placement_survey.up.sql`, and the environment and sky lists live in the page's
`<select>`s as well. `placement.test.ts` reads the migration and the page as text and
asserts all of them, both ways.

**The projection is checked against the published WGS84 degree lengths.** This is the first
code in the repo that converts latitude and longitude into metres, and a wrong projection
does not throw — it returns a σ that is plausibly sized and quietly wrong by a few percent,
which is the size of the effect being measured. The test compares the ellipsoid radii at six
latitudes against standard reference values that share no code and no derivation with
`metresPerRadian`, to within 2 m per degree. When `attach-core` grows a geo→metres function,
this is the reference it should be checked against.

## What it deliberately does not do

- **No database, from the page.** In gate mode nothing is written anywhere but a file; the
  gate needs a number, not a row. In placement mode the page still only writes a file.
  `ingest.ts` turns it into rows on the laptop, so a hold never depends on the laptop being
  awake or the tunnel staying up.
- **No agent placement in gate mode.** A gate run never asks "where is the agent", only
  "how badly does this phone know where *it* is". Placement mode is the one that anchors.
- **No coordinates from anywhere but this phone's own receiver.** Never Google Maps or any
  Google Maps Platform API: doc 05 §Provenance, three separate licence violations, and a
  surveyed agent set is exactly the derivative dataset their terms forbid. A test greps the
  whole placement path for Google endpoints and for any network call from the page.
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
| ~~Should `sigmaFrom` keep dividing by `n`?~~ | **Resolved by `FG-30`, pending Anton's review.** It keeps `n`, and `placement_survey` stores the `n` form. The placement floor rose from 8 to 300 fixes, where the two forms differ by 0.17%, and `fix_count` is stored so the `n − 1` form stays recoverable. Reasoning in [`db/README.md`](../../db/README.md#migration-002-placement_survey-fg-30) |
| What is the GPS correlation time? | It decides how long a placement must be, which matters more than the divisor. 300 fixes is a floor on the estimator, not a claim that five minutes samples the error well. FG-39's three runs are the first data |
| Do the survey files belong in a public repo one day? | They are precise coordinates of where Anton stood, with timestamps. The repo is private, which is why committing them is fine today. If it is ever opened, this directory is the first thing to check |

## Sources

- [`docs/02-bubble-attachment-spec.md`](../../docs/02-bubble-attachment-spec.md) — §Getting σ,
  §Three modes, the `sigmaFrom` reference implementation, and falsification tests 1, 2 and 7.
- [`docs/05-data-model-and-contracts.md`](../../docs/05-data-model-and-contracts.md) —
  §Provenance (why we survey rather than source coordinates), and the `placement_survey`
  sketch that migration 002 implements, with seven deviations.
- [`docs/08-work-tracking-and-agent-conventions.md`](../../docs/08-work-tracking-and-agent-conventions.md)
  — §Invariant C, which the four mirrored constants are governed by.
- [`docs/09-v1-milestones.md`](../../docs/09-v1-milestones.md) — M0's gate ledger, and the
  cost-of-the-kill graph that puts this measurement first.
- [`packages/attach-core`](../../packages/attach-core/README.md) — `FLOOR`, `R_TARGET` and
  `mode()`, which `verdict()` is checked against.
