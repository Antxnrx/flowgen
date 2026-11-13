# 11 — Beachhead: Who Is the First Customer

## Motive

The documents describe two different first markets and never choose between them.

- Doc 03 §Why this choice is coherent says *"You chose a consumer open world"*. It rests the
  on-device decision on one image: *"trails have no signal, so a cloud agent is a silent agent
  exactly where your use case lives."*
- Doc 04 §"Enclosed" means bounded, confirmed by Anton on 2026-11-11, describes a perimeter, a
  gate and stalls: *"a festival, expo, fairground or campus."*
- The README's scope table keeps both: *"Bounded outdoor venues … + sparse open-world
  placement"*, and *"anyone may place in the open world."*
- Doc 09's v1 sentence leaves out the word *venue* on purpose, so v1 can be built without
  answering the question.

v1 can avoid this question. The four things that come after v1 cannot, because each one
depends on the answer:

1. **Pricing.** We either invoice a venue or charge a stranger on a trail.
2. **Onboarding.** Doc 04's QR gate does three jobs at once (install prompt, age gate,
   position anchor). It exists only where there is a gate.
3. **Who surveys coordinates.** Doc 04 and doc 05 settled this: *we do*, by walking to each
   one. That cost grows with the number of venues. In the open world it grows with the number
   of kilometres.
4. **Where the M6 walk happens.** This is open in doc 09, and it is better answered by the
   beachhead than by convenience.

This memo sets out the candidate segments and compares them on the five axes the ticket names:
adoption friction, density of agents, who pays, signal and GPS, and legal exposure. The
evidence added two more axes the ticket did not name: **how often the ground can be re-tested**,
and **how often it must be re-surveyed**.

It ends with a recommendation and the conditions that would overturn it.

Status: **decision memo. Nothing here is decided.** The decider is Anton.

**Short version.** Start with bounded venues. Do not use the open world as the beachhead.
Among bounded venues, start with **a campus that runs an annual outdoor fest**. It gives
ground that exists every day of the year for re-testing, one festival-scale crowd a year on
ground that is already surveyed, and one gatekeeper to ask. **Outdoor melas and fairs come
next**: the same product, with the best GPS and the largest crowds, but organised by state
governments and held once a year. **Heritage sites come third**: they have the strongest
evidence that visitors will pay, but they bring a licensing regime and a free government
incumbent. **Expos are out of v1**, because India's largest one is held indoors. **Trails are
not a beachhead.** They have the lowest density and no gate. Forest departments control them.
And they cannot coexist with "we survey every coordinate ourselves."

---

## Graphs

### G1 — Visitors per day: a trail is two orders of magnitude thinner than any venue

An agent's audience is the number of people who walk past it. The figures below are published
event totals divided by event days. **The division is ours, so every bar is an estimate.**

```
  visitors per day                         1 block = 4,000 visitors
                      ├────┼────┼────┼────┼────┼────┤
                      0   20k  40k  60k  80k 100k 120k

  Surajkund Mela 2025 ██████████████████████░░░░░░░   88k–118k   outdoor, 43.5 acres
  IITF 2024           ██████████████████░░░░░░░       71k–100k   ROOFED — exhibition halls
  Mood Indigo, IITB   ████████▎                       ~32k       campus fest, 2014–15 data
  Hornbill 2024       █████▏                          ~20.6k     outdoor heritage village
  Taj Mahal FY25      ████▋                           ~18.9k     ticketed ASI monument
  Karnataka trail     ▏                               ≤300       cap announced at launch

  █ floor   ░ ceiling   (event total ÷ event days; trail is a regulatory cap, not a count)
```

Now apply doc 01's per-venue native-app adoption floor of 2.47% to these figures, so that
nothing is flattered. Surajkund yields roughly **2,200–2,900 app users a day**. A capped trail
yields about **seven**. Even if the trail figure were ten times better, the gap stays
categorical. A trail agent would hear from a handful of people a day, and none of the M0
measurements could be repeated there at any useful sample size.

The IITF bar is shown because doc 04 names *expo* as a venue type. The fair runs inside the
Bharat Mandapam exhibition halls. That makes it **roofed**, and doc 04 puts roofed venues at v2
or later. India's largest public expo is therefore outside v1 scope.

### G2 — GPS: the open mela ground is the best environment of any candidate, the trail the worst

Doc 02 sets the feasibility floor at `R ≥ 2.15σ`. The published error figures below are
**not all σ**. Each uses a different statistic, so they are shown as published, and converting
them is left to the σ gate.

```
  published horizontal error              1 block = 2 m
                      ├────┼────┼────┼────┼────┼────┤
                      0   10   20   30   40   50   60 m

  open sky, 95% r.    ██▍                         4.9 m     ← mela ground, lawns
  moderate canopy     ▌░░░                        1–7 m     mean ← campus, gardens
  closed canopy       █▌░░░░                      3–11 m    mean ← forest trail
  urban canyon        █████░░░░░░░░░░░░░░░░░░░░   10–50 m   ← old-city heritage walk

  █ floor   ░ ceiling
```

The open-sky figure is gps.gov's, citing ION. A 4.9 m radius that holds 95% of the time
corresponds to σ ≈ 2.0 m, because a 2-D Gaussian's 95% radius is about 2.45σ. **That
conversion is ours.** It is also the 2 m that doc 02 models. So doc 02's numbers describe an
open field. They do not describe a tree-lined campus, and they describe a forest trail even
less.

The canopy rows come from consumer GPS receivers, not phones. A 2023 study recorded a Pixel 5
at about 1.5 m under canopy, so modern dual-frequency phones may do much better than these
rows suggest. That spread is why FG-39 measures σ instead of quoting it.

One gap matters for festivals: **no source was found for GNSS through festival tents and
shamianas.** Melas are covered in fabric roofs. The σ gate should include one reading taken
under a tent.

### G3 — Who has to walk to each coordinate, and why that rules the open world out as a beachhead

```mermaid
flowchart TD
    A["Settled 2026-11-11: we survey agent coordinates ourselves (04, 05)"] --> B{"Where are the agents"}
    B -- "bounded venue" --> C["Dozens of agents inside 40 acres"]
    C --> D["One survey visit per venue, per layout"]
    B -- "open world" --> E["Agents strung along kilometres of trail"]
    E --> F["One walk per agent, repeated on every change"]
    F --> G{"Scale it"}
    G -- "we keep surveying" --> H["Survey labour grows with distance, not customers"]
    G -- "let anyone place" --> I["Crowd placement returns"]
    I --> J["Provenance: Google Maps coordinates prohibited (05 G3)"]
    I --> K["Dedup becomes moderation (02 Placement-time dedup)"]
    I --> L["We host third-party content: IT Rules 2021 intermediary duties"]
    I --> M["Precedent: Pokemon Go PIL, Gujarat HC 2016"]
```

This is the strongest argument in the memo, and it comes from the docs rather than from the
web. Doc 04's settled answer, that **we** survey every coordinate, works for a venue: one
survey visit, a known floor plan, and a venue with a commercial interest in the layout. In the
open world the only ways to scale are to keep paying for kilometres of survey walking, or to
reopen the four problems on the right-hand branch. The README currently promises both "we
survey ourselves" and "anyone may place in the open world." Those two promises cannot both
hold at scale.

### G4 — What overturns the recommendation, keyed to the M0 gates already on the board

```mermaid
flowchart TD
    S["Recommendation: campus with an outdoor fest"] --> A{"FG-39 sigma result"}
    A -- "fatal under trees, fine in open" --> B["Mela ground first: open sky is G2's best row"]
    A -- "fatal everywhere" --> C["Picker-first v1. Bounded venue even more strongly: designed density"]
    A -- "fine under trees" --> D{"FG-34 Voxora"}
    D -- "calls a server" --> E["Campus strengthened: Wi-Fi. Trails ruled out entirely"]
    D -- "on device" --> F{"FG-11 earbud mic in crowd noise"}
    F -- "fails" --> G["Campus off-fest and heritage before any festival"]
    F -- "passes" --> H["Recommendation holds"]
    S -.-> I{"A named venue offers a dated pilot"}
    I -- "outdoor" --> J["Take it, whatever its type: 09 Sizes, a date is a fixed point"]
```

None of these gates is new work. **This memo adds no measurement to M0.** It only records which
existing result would change the answer, so that when the result arrives, the decision can be
re-read instead of re-argued.

---

## Sources

### Visitor numbers

- [Taj Mahal most-visited ticketed ASI monument in 2024-25 — 6.26M domestic, 0.645M foreign](https://www.theweek.in/wire-updates/national/2025/09/27/del25-tourism-day-india.html)
- [38th Surajkund Mela concluded — ~15 lakh visitors, 7–23 Feb 2025](https://www.drishtiias.com/state-pcs-current-affairs/38th-surajkund-international-crafts-mela-concluded)
- [Surajkund Mela concludes — over 20 lakh visitors (All India Radio)](https://www.newsonair.gov.in/surajkund-international-crafts-mela-concludes-over-20-lakh-visitors-celebrate-art-culture)
- [Surajkund ground 43.5 acres, 1,183 work huts (Ministry of Tourism release)](https://tourism.gov.in/sites/default/files/2022-03/PIB1807354.pdf)
- [Surajkund organised by the Surajkund Mela Authority and Haryana Tourism](https://haryanatourism.gov.in/fair-and-festivals/surajkund-international-craft-mela/)
- [IITF 2024 wraps up — over one million visitors](https://www.millenniumpost.in/delhi/iitf-2024-wraps-up-with-record-visitors-588505)
- [IITF 2024 — 107,000 m² of Bharat Mandapam halls, 3,500+ exhibitors](https://www.siliconindia.com/news/general/iitf-2024-to-feature-3500-exhibitors-new-delhi-hosts-major-event-nid-232830-cid-1.html)
- [IITF 2024 — ~1 lakh visitors a day expected, 14–27 Nov](https://etvbharat.com/en/!bharat/india-international-trade-fair-begins-today-heres-what-you-need-to-know-enn24111401736)
- [Hornbill Festival 2024 — 205,968 visitors at Kisama](https://www.easternmirrornagaland.com/25th-hornbill-festival-winds-up-draws-205968-footfall)
- [Mood Indigo 2014 — footfall over 1,26,000](https://www.knowafest.com/explore/events/2014/11/2701-mood-indigo-2014-asias-largest-college-cultural-festival-iit-bombay-mumbai)
- [Mood Indigo 2015 — 1,31,000+ students from 1,650 colleges](https://www.knowafest.com/explore/events/2015/11/2902-mood-indigo-2015-cultural-fest-iit-bombay-mumbai)
- [AISHE 2021-22 — 1,168 universities, 45,473 colleges](https://education.gov.in/sites/upload_files/mhrd/files/statistics-new/AISHE%20Book_2021-22_4.pdf)

### Trails

- [Karnataka online trek booking — 300 trekkers a day, five trails at launch (Oct 2024)](https://www.nativeplanet.com/news/new-online-system-for-trekking-in-karnataka-300-trekkers-a-day-and-plastic-ban-013899.html)
- [Karnataka makes certified nature guides mandatory on all official trekking routes](https://www.outlooktraveller.com/News/karnataka-makes-certified-nature-guides-mandatory-for-all-official-trekking-routes)
- [Ahmedabad heritage walk — AMC and CRUTA Foundation, since November 1997](https://ahmedabadcity.gov.in/StaticPage/heritage_dept)
- [The AMC heritage walk — Ahmedabad University case study](https://ahduni.edu.in/academics/schools-centres/amrut-mody-school-of-management/research/case-studies/the-amc-heritage-walk-from-temple-to-mosque/)

### GPS and signal

- [GPS.gov — smartphones typically within a 4.9 m radius under open sky](https://www.gps.gov/systems/gps/performance/accuracy/)
- [Smartphone positioning under different canopy openness](https://mdpi.com/1999-4907/13/10/1591)
- [Static positioning under tree canopy — Pixel 5 ~1.5 m under canopy](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10056071/)
- [Effects of nearby trees on GNSS accuracy in forest](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10016660/)
- [Multi-frequency smartphone GNSS in forest canopy](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8838512/)
- [Maha Kumbh 2025 — 816 new BTS, 35 MHz temporary spectrum (Rajya Sabha answer)](https://rsdebate.nic.in/bitstream/123456789/759274/1/PQ_267_20032025_S213_p14_p15.pdf)
- [Maha Kumbh 2025 — 5G median fell from 259.67 to 151.09 Mbps at peak (Ookla, via Tribune)](https://www.tribuneindia.com/news/business/reliance-jio-leads-5g-performance-at-maha-kumbh-2025-delivering-highest-median-download-speed-report)
- [Villages with mobile connectivity — 6,34,019 of 6,44,131 (Oct 2025)](https://www.newkerala.com/news/o/india-bolsters-digital-infra-634-lakh-villages-covered-mobile-150)

### Comparable products

- [Bose acquires Detour's software and content, April 2018](https://techcrunch.com/2018/04/24/bose-acquires-andrew-masons-walking-tour-startup-detour)
- [Detour shuts down after May 31, 2018](https://www.afar.com/magazine/our-favorite-walking-tour-app-is-totally-free-through-may-31)
- [Detour "never able to gain a sizable following"](https://www.tapsmart.com/apps/review-detour-immersive-audio-tours/)
- [VoiceMap publishing agreement — 50% royalty after processing fees](https://docs.voicemap.me/tour-publishers/publishing-agreement/)
- [Audio Odigos — Ministry of Tourism audio guide, 12 sites at launch](https://www.outlooktraveller.com/amp/story/News/ministry-of-tourism-launches-audio-guide-facility-app-audio-odigos)
- [AudioCompass — ~300 points of interest across 15 tours, 2014](https://yourstory.com/2014/02/audiocompass-raises-400k-seed-funding)
- [HopOn India — GPS tours of large open monuments, App Store listing and reviews](https://apps.apple.com/us/app/hopon-india/id1205385874)
- [Event app adoption benchmarks — 20–30% unpromoted, 55–65% good](https://lineupr.com/en/blog/event-app-adoption)
- [Event app adoption rate benchmarks — Cvent 48.5% across 2,000+ events](https://www.nunify.com/blogs/event-app-adoption-rate-benchmarks)

### Legal

- [Gujarat HC issues notice to Niantic on PIL — Pokémon Go eggs at places of worship (2016)](https://www.livelaw.in/amp/gujarat-hc-issues-notice-pil-pokemon-go-hurting-religious-sentiments)
- [Pokémon Go nuisance class action settles — removal on complaint, audited (2019)](https://journals.law.harvard.edu/jsel/2019/04/pokemon-go-class-action-settles-as-augmented-reality-legal-questions-remain/)
- [IT Rules 2021 — grievance officer: acknowledge in 24 h, resolve in 15 days](https://www.nishithdesai.com/fileadmin/user_upload/Html/Hotline/Technology_Law_Hotline_M_Nov0322.htm)
- [ASI policy — only ASI-licensed guides inside centrally protected monuments](https://www.casemine.com/act/in/5f5f13139fca195c05cd0374)
- [Only licensed guides allowed at the Taj and other ASI monuments](https://theprint.in/india/unlicensed-guide-escorts-vietnam-defence-minister-in-taj-mahal-authorities-flummoxed/1632680)

### Internal

- [01 §Graphs G1, Summary rows 1–6](01-viability-constraints.md) — adoption floor 2.47%, visitor-paid evidence, the free-aggregator open question.
- [02 §Placement-time dedup, §Falsification tests](02-bubble-attachment-spec.md) — `R ≥ 2.15σ`, and open-world dedup as moderation.
- [03 §Why this choice is coherent with your scope](03-technical-stack.md) — the open-world premise and the trail-signal argument.
- [04 §"Enclosed" means bounded, §The entry gate](04-venue-sessions-and-identity.md) — the bounded venue and the QR gate's three jobs.
- [05 G3, §Provenance](05-data-model-and-contracts.md) — we survey coordinates; Google Maps coordinates are prohibited.
- [09 §What v1 deliberately leaves out, §Open questions](09-v1-milestones.md) — the sentence without *venue*, and the M6 location.
- README §Scope as of 2026-11-11 — the deployment-context and placement-authority rows.
