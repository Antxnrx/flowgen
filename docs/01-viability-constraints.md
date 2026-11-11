# 01 — Viability Constraints

## Motive

Three things can kill FlowGen before a positioning bug ever matters: a business model whose
costs grow faster than its price, a platform choice that forbids the core interaction, and a
privacy law that outlaws the memory design.

This document settles all three from published evidence, so the build starts with the
constraints already priced in. It is deliberately scope-independent — these findings hold
whichever deployment context we target.

> **Partly superseded by [03 — Technical Stack](03-technical-stack.md).**
> Everything below assumes **cloud** inference. Choosing a local, mobile-sized LLM overturns
> rows 4, 5, 7 and 8 of the summary table — the cost structure and the capability wall — and
> greatly reduces rows 9–11. Rows 1–3 survive and become the dominant cost instead.
> Doc 03 carries the amended table. Read that first if you are making a build decision.
>
> **Row 9 and the memory section are further revised by
> [04 — Venue Sessions and Identity](04-venue-sessions-and-identity.md).**
> A QR scan at a venue entrance creates the onboarding moment this document said did not
> exist, which makes accounts lawful. It also means Rule 8(3)'s one-year **minimum** log
> retention now applies — so "keep nothing" below is not the compliant answer, it is the
> non-compliant one.

---

## Graphs

### G1 — Download friction dominates adoption

The decisive variable is not content quality. It is whether the user must install anything.

```
                      ├────┼────┼────┼────┼────┼────┼────┼────┼────┼────┤
                      0    5   10   15   20   25   30   35   40   45   50 %

  native app, 1 venue  ██                                                  2.5%
  QR web app           ███████████████░░░░░                                15–20%
  audio guide, tourist ███████████████████████████████████░░░░░░░░░░░░░░░  35–50%

  █ measured floor   ░ measured ceiling      1 block = 1% of visitors
```

A native app at a *single* venue reaches ~2.5% of visitors. Removing the install step moves
that by 6–8×. Paid handset guides do better still among tourists, which matters: it proves
people will pay for a guided experience when friction is near zero.

### G2 — Flat annual pricing inverts as the product succeeds

Voice costs ~$0.05/minute all-in, so a 10-minute conversation costs ~$0.50. Plot that against
what incumbent guide platforms charge a venue **per year, in total**.

```
  Annual cost     1 block = $500
                      ├────┼────┼────┼────┼────┼────┤
                      0   2.5k  5k  7.5k  10k 12.5k 15k

   2,000 convos/yr    ██                                 $1.0k
   5,000 convos/yr    █████                              $2.5k
  10,000 convos/yr    ██████████                         $5.0k
  15,000 convos/yr    ███████████████                    $7.5k
  30,000 convos/yr    ██████████████████████████████     $15.0k

  incumbent SaaS fee      ▒▒▒▒▒                          $2.3k–4.4k  flat, any usage
```

The crossover sits near **5,000 conversations a year**. Past it, every additional engaged
user makes a flat-fee deal lose more money. The better the product performs, the worse the
unit economics get — a pricing model that punishes success.

### G3 — The capability wall

Each platform choice forecloses something the design depends on. This is a chain, not a menu.

```mermaid
flowchart TD
    A["Need: walk up and talk, no friction"] --> B{"Native app or web"}
    B -- "native" --> C["2.5 percent adoption per venue"]
    C --> D["Dead on arrival for walk-up"]
    B -- "web" --> E["15 to 20 percent adoption"]
    E --> F["No Web Bluetooth on any iOS version"]
    F --> G["No BLE beacons"]
    G --> H["No indoor positioning"]
    H --> I["GPS-only, outdoor contexts"]
    E --> J["No background execution on iOS"]
    J --> K["Foreground only, screen stays on"]
    K --> L["Loses phone-in-pocket magic"]
```

Two independent consequences fall out of choosing web: indoor venues become unreachable, and
the user must hold the phone with the screen lit. The second one costs us the feeling that
motivated the whole project.

---

## Summary

| # | Constraint | Evidence | Consequence for the build |
| --- | --- | --- | --- |
| 1 | Per-venue native apps do not get installed | 2.47% across 175 apps; 90% under 3% | Never ship a per-venue app. One app across many places, or web |
| 2 | Removing the install step is the single biggest lever | QR web 15–20% vs native 2–5% | Web entry point at the location; native only as an upgrade |
| 3 | A one-app-many-venues platform is the proven answer | Bloomberg Connects, 1750+ institutions, free | Validates the platform shape — and names the structural competitor |
| 4 | Voice cost is ~$0.05/min, ~$0.50 per 10-min visit | Cartesia $0.03/min + LLM | Cost scales with engagement, linearly and forever |
| 5 | Flat annual SaaS is structurally unprofitable | Incumbents charge £1,800–3,500/yr total | Price per-minute, visitor-paid, or sponsor-paid. Never a flat venue fee |
| 6 | Visitors do pay, and payers engage more | $6–8 guides at 25–35% take rate | Visitor-paid is evidenced, not speculative |
| 7 | iOS has no Web Bluetooth, in any version | WebKit gap, inherited by all iOS browsers | Beacons impossible from web ⇒ GPS-only ⇒ outdoor-first |
| 8 | iOS suspends web apps in the background | No background geolocation or sync | Foreground-only; screen-on is a product constraint, not a bug |
| 9 | Under-18s need verifiable parental consent | DPDP Rules 2025, Digital Locker / verified ID | ~~An open walk-up agent cannot age-gate ⇒ no accounts in v1~~ **Resolved by [04](04-venue-sessions-and-identity.md):** the QR scan at a venue entrance *is* the age gate. Accounts are lawful via a DigiLocker token. Rule 10 commences 13 May 2027 |
| 10 | Profiling and ad-targeting children is banned outright | DPDP Rules 2025 | No behavioural profiling anywhere in the product |
| 11 | Penalties reach ₹200 crore; deadline 14 May 2027 | DPDP Rules 2025 | Compliance is a launch gate, not a later milestone |

---

## Detail

### The 2.47% number argues *for* the platform, not against it

The first reading of low app adoption is that it is a wall in front of us. It is not — it is a
wall in front of *per-venue* apps. One app that works everywhere the user goes amortises the
install across a lifetime of visits instead of a single afternoon.

This is precisely why Bloomberg Connects exists and now spans 1750+ institutions on one free
download. Our platform shape is the industry's proven response to that statistic.

Two things follow. First, the structural competitor is not any single venue's app; it is a
free, philanthropically funded aggregator already in that slot. Second, we inherit a cold
start: nobody installs an app for a place they have not arrived at yet. That argues for a web
entry point at the location, with native reserved as an upgrade for repeat users.

### Pricing must track usage

The cost structure is unavoidable: speech in, tokens through, speech out, metered per minute.
There is no version of this where cost stops scaling with engagement.

Against that, the market's reference price for "a guide experience" was set by vendors whose
marginal cost per visitor is effectively zero. Benchmarking a flat annual fee against them
guarantees that the deals we most want — high-engagement venues — are the ones that lose the
most money.

The models that survive: usage pass-through with margin, visitor-paid per conversation, or
sponsor-paid. Visitor-paid has the strongest evidence behind it, including the useful finding
that people who pay use the guide *more* thoroughly than people handed it free. The open
question is price sensitivity against a free aggregator comp.

### DPDP settles the memory question

The prior design session left one question open: does a user's memory pool persist past a
single visit? In India that is not a preference call.

Cross-visit memory requires identity. Identity requires accounts. Accounts require knowing
whether the user is under 18, and if they are, obtaining verifiable parental consent through
Digital Locker or verified ID. An agent standing in a public place that anyone may walk up to
and talk to **cannot** establish age before the first word is spoken.

So v1 is: no accounts, per-visit ephemeral pools, no raw-audio retention, no profiling. The
instinct to give each user a private pool was already the legally correct architecture; it
now also has a legal reason to stay that way.

One useful side effect: a private per-visit pool contains the memory-poisoning risk explored
in the earlier session. An attacker who poisons their own pool mostly harms their own
session, and the pool evaporates at the end of the visit.

> **Revised by [04 — Venue Sessions and Identity](04-venue-sessions-and-identity.md).**
> Two of the three steps above no longer hold. The venue-entrance QR scan creates a moment
> *before the first word* at which age can be screened, so accounts are lawful. And DPDP
> Rule 8(3) requires a minimum of **one year** of retained processing logs, so the compliant
> design is "erase content on purpose-fulfilment, retain contentless logs" — not "keep
> nothing". Doc 04 G4 carries the three-tier model that satisfies both.
>
> What survives: no profiling, no raw-audio retention, and the warning in this paragraph —
> a pool that persists across venues loses the containment that evaporation gave it, which
> doc 04 treats as a cost of the new design rather than a solved problem.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| ~~Is screen-on tolerable, or does this force a native shell?~~ | **Resolved** by [03](03-technical-stack.md): native is forced by on-device inference, which restores background location. [04](04-venue-sessions-and-identity.md) goes further — an earpiece plus a dark screen is now the primary interaction | Settled |
| What price survives a free aggregator comp? | No evidence found for willingness-to-pay against a free alternative | Needs user research |
| ~~Does a platform-owned earpiece recover the 35–50% band in G1?~~ | **Closed 2026-11-11.** No FlowGen hardware — the user brings any earpiece. G1's 35–50% band belonged to *issued* handsets and is not reachable this way, but neither is the purchase gate that would have sat in front of a product nobody had tried. Row 1's free-download wall remains the one to beat | Settled |
| What replaces the revenue line hardware would have given? | A device sale was non-metered revenue, attacking row 5 from a second direction. Without it, row 5 is back to per-minute economics — though [03](03-technical-stack.md) already drove marginal cost toward zero | **Anton** |

---

## Sources

- [Museum audio guide app adoption: 2.47% across 175 apps](https://www.nubart.eu/audio-guides/museum-audio-guide-app-adoption-rates.html)
- [Web app vs native adoption comparison](https://www.musa.guide/en/resources/web-app-vs-native-museum-audio-guide)
- [Bloomberg Connects — 1750+ institutions, free](https://www.bloombergconnects.org/about/)
- [Cartesia pricing — $0.03/min agents](https://www.cartesia.ai/pricing)
- [Cartesia pricing breakdown](https://www.cekura.ai/blogs/cartesia-pricing)
- [Smartify partner pricing — £1,800–3,500/yr](https://smartify.org/partners/pricing)
- [Audio guide revenue, take rates, and payer engagement](https://www.musa.guide/en/resources/best-audio-guide-revenue-generation)
- [PWA iOS limitations — background execution](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide)
- [Web Bluetooth browser support — no iOS](https://www.testmuai.com/learning-hub/web-bluetooth-browser-support/)
- [DPDP Rules 2025 overview](https://www.ey.com/en_in/insights/cybersecurity/transforming-data-privacy-digital-personal-data-protection-rules-2025)
- [DPDP children's data requirements](https://ksandk.com/data-protection-and-data-privacy/childrens-data-protection-under-indias-dpdp-rules/)
