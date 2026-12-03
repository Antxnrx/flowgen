# 15 — User Experience: Every Screen, Permission and Sound

## Motive

FlowGen is meant to be used with the screen dark. The phone stays in a pocket, the earpiece is
in, a soft chime says something is nearby, a tap on the earbud starts a conversation, and walking
away ends it. Docs 02, 06 and 07 specify that loop in detail, down to the audio-session options
and the containment integral. **None of them specifies a screen.**

That leaves a problem. Because the product is mostly screenless, the few screens it does have
carry the whole first impression, and they also carry every decision the operating system
insists on making *with the screen lit*. A permission prompt cannot appear in a pocket. A user
who said "Keep Only While Using" never learns why the chime did not come. A chime the user
cannot later explain is noise (06 G4). The screens are few, but each one is a place the dark
interaction can fail without anyone noticing.

This document lists what the user sees, hears and is asked, from install to deletion, for two
products:

1. **v1**, as doc 09 defines it in one sentence: *"A person walking outdoors, phone in a pocket,
   discovers an agent they cannot see, and has a conversation with it."* One agent, no venue,
   no account, an internal build (09 §What v1 deliberately leaves out).
2. **The venue product**, as doc 04 defines it: a QR gate, an offline map, a personal agent, an
   action board, and no open chat.

Everything here traces to a doc section. Where the docs say nothing, this document says
**unspecified** and offers a **[Proposal]**, which stays a proposal until someone decides it.
Contradictions between docs are listed in §Open questions and are not resolved here (doc 08
§What an agent may do: flag the contradiction, do not quietly pick a side).

Status: **specification, nothing built.** ASCII wireframes only; there is no visual design here.

One finding changes how the rest of this document should be read, so it comes first:

> **Every permission has to be granted on screen, before the walk.** The moment FlowGen is
> used, the screen is dark. A system prompt that fires in a pocket goes unanswered, and on iOS
> an unanswered "Always" upgrade throws away the location event that triggered it (§iOS
> "Always"). Platform guidance says to ask in context, at the moment of use. For FlowGen the
> moment of use has no screen, so the nearest moment with a screen is the **start of the walk**,
> and every prompt has to happen there.

---

## Graphs

### G1 — v1 in one walk: what the user hears, sees and is asked, against containment

```
  containment p  (doc 02, containment(d, R, σ))
  0 ───────────────────────── 0.35 ──────────────── 0.90 ════════ attached ════════ break ── 0
       walking toward it      │ earcon band         │ conversation                  │ walking away
                              │                     │                               │
  EAR  (silence)              ♪ presence chime      (nothing on attach —            ↘ (unspecified:
                              │  06 §Summary          see OQ "greeting")            │  no release cue)
                              │                 tap ▸ ♪ press ack (07)               │
                              │                     speak … tap ▸ agent answers      │
                              │                                                     │
  SCREEN (dark)               lock screen card:     card updates:                   card withdrawn
  (if user looks)             "Agent nearby ·       "You can talk now ·             (06 §The chime
                              walk a little closer" tap your earbud"                is a promise)
                              │                     │                               │
  SYSTEM idle ─ coarse ring ─►│ Armed: ASR warm,    │ Attached / Capturing /        │ Cooldown →
  1 Hz loop inside ring       │ button claimed (07) │ Thinking / Speaking (07 G5)   │ button released

  ASKED  ▲ every permission, once, on screen, BEFORE this line ever starts (G4)
```

The **visual counterpart of the chime** is not a second alert. It is a notification posted with
`sound = nil` (06 §Trigger and delivery), a record the user reads *after* hearing the sound, and
it must be **withdrawn** if they walk out without attaching. The left half of this graph is
specified in 06 and 07. The right edge (what plays on release) and the moment of attach (whether
the agent speaks first) are not; see §Open questions.

### G2 — The venue product's journey, and where it adds to v1

```mermaid
flowchart TD
    A["Sees QR at venue entrance"] --> B["Scans with the phone's own camera"]
    B --> C{"App installed?"}
    C -- "no" --> D["Store page, install, open"]
    C -- "yes" --> E["App opens on the venue link"]
    D --> E
    E --> F["Age gate - DigiLocker token, 04 G1"]
    F --> G["Account - verified phone, opaque ID, 04 One human"]
    G --> H["Permission sequence - G3, same as v1"]
    H --> I["Bundle and offline map download, 04 G5"]
    I --> J["Position anchor at the surveyed QR, 04 entry gate job 3"]
    J --> K["Venue home - map and action board"]
    K --> L["Phone in pocket - the v1 loop from G1, many agents"]
    L --> M["Actions land on the board, never a transcript"]
    M --> L
    L --> N["Leaves perimeter or lease expires"]
    N --> O["Visit summary - Tier 1 discarded, Tier 2 kept"]
    O --> P["History - user may delete Tier 2"]
```

The QR to bundle steps (B to J) are specified in principle by 04 and 05 and are new screens. The
loop at L is **the v1 loop unchanged**, multiplied across agents, which is why v1's screens are
designed first and the venue screens are additions rather than replacements.

### G3 — Permission order, and the degraded mode behind every "no"

```mermaid
flowchart TD
    S["Start of first walk - screen lit"] --> L1{"Location - While Using"}
    L1 -- "Don't Allow" --> X1["No product. Explain, link to Settings"]
    L1 -- "Allow Once" --> W1["This walk only. Always cannot be asked"]
    L1 -- "While Using" --> P{"Precise location on?"}
    P -- "no" --> W2["Ask temporary full accuracy, else Unavailable mode"]
    P -- "yes" --> L2{"Upgrade to Always - asked on screen now"}
    W2 --> L2
    L2 -- "Keep While Using" --> W3["Walk mode - start each walk by hand"]
    L2 -- "Always" --> M{"Motion and fitness"}
    W3 --> M
    M -- "no" --> W4["Hand-rolled step detection from raw accelerometer"]
    M -- "yes" --> MIC{"Microphone, plus speech on iOS"}
    W4 --> MIC
    MIC -- "no" --> W5["Chime and listen-only. No conversation"]
    MIC -- "yes" --> N{"Notifications - alert, no sound"}
    W5 --> N
    N -- "no" --> W6["Chime still plays. No lock-screen record"]
    N -- "yes" --> T["Sound and tap check, quiet mode choice"]
    W6 --> T
    T --> GO["Walk"]
```

Only one refusal ends the product: location itself. Every other "no" has a degraded mode, and
each degraded mode says out loud what it costs (§Permission sequence). That is a requirement of
App Store Review Guideline 5.1.1(iv), *"Where possible, provide alternative solutions for users
who don't grant consent"*, and of Android's background-location guidance, which says users who
decline "should be able to continue using your app."

### G4 — The one-moment problem: why permissions cannot be asked in context

```
  platform advice:   ask at the moment the feature is used
                     ─────────────────────────────────────►
  FlowGen's moment of use:   in a pocket, screen dark, app backgrounded

                 screen lit                        screen dark
           ┌──────────────────────┐   ┌─────────────────────────────────────┐
  time ──► │ install · onboarding │──►│ walk · chime · tap · talk · release │
           └──────────────────────┘   └─────────────────────────────────────┘
               ▲ every prompt goes here      ▲ any prompt that fires here is
                                               unanswered, and on iOS the
                                               "Always" upgrade drops the
                                               region event that triggered it

  iOS "Always", left to the system:    asked "typically when your app isn't running"
                                       (Apple, requestAlwaysAuthorization) — i.e. HERE ▲
  Android mic foreground service:      must be CREATED while an activity is visible
                                       (Android, FGS while-in-use restrictions) — i.e. HERE ▲ left
```

Both platforms push the same way, for different reasons. The resolution is a single, deliberate
**"Start walk"** moment that is the context: the user is about to put the phone away, and every
prompt explains what will happen once it is in the pocket.

### G5 — Every sound, and the pixel that answers it

```
  STATE (07 G5 / 02 G5)   SOUND                         PIXELS                          SOURCE
  ─────────────────────   ───────────────────────────   ─────────────────────────────   ──────────
  Idle → Armed  p≥0.35    E1 presence chime             N1 "nearby" card posted          06
  Armed, suppressed       (none)                        (none) — earcon_event row only    06
  Armed → Attached        (unspecified)                 N1 → N2 "you can talk" [Prop.]   —
  tap → Capturing         E2 press acknowledgement      in-app: "Listening"              07
  Capturing → Idle        E3 descending "heard nothing" in-app: "Didn't catch that"      07
  Thinking, not warm      E2 again? (ambiguous)         in-app: "Getting ready"          07
  Thinking → Speaking     agent voice (T-templates)     in-app: "Speaking" — no text     07, 04
  Speaking, route lost    playback STOPS, no sound      in-app: "Earpiece disconnected"  07
  Attached → Stretching   "thin audio" (undefined)      in-app: "Walking out of range"   02 G4
  Stretching → Cooldown   (unspecified)                 N2 withdrawn                     —
  p<0.35 never attached   (none)                        N1 WITHDRAWN                     06
```

Three rows say **unspecified** or **undefined**. They are the three moments where a user is most
likely to wonder whether something happened: the agent became available, the agent let go, and
the voice started to thin. §Audio-cue inventory proposes answers to the first two and leaves
the third to whoever implements 02 G4.

---

## Summary

### Screens

| ID | Screen | Product | Purpose | Spec |
| --- | --- | --- | --- | --- |
| S1 | Welcome and earpiece check | v1, venue | Say what this is in one breath; confirm an earpiece is connected | unspecified; [Proposal] |
| S2 | Permission primer (one per permission) | v1, venue | Explain a prompt before the system shows it | unspecified; platform rules in §Permission sequence |
| S3 | Sound, tap and quiet-mode check | v1, venue | Play the one chime once; prove the earbud tap reaches us; offer quiet mode | 06 §The silent switch says quiet mode is "surfaced during onboarding" |
| S4 | Walk (home) | v1 | Start/stop a walk, show mode, quiet toggle, permission health | unspecified; 02 §Three modes, 06 §Suppression |
| S5 | Nearby | v1, venue | The band between chime and conversation | 06 §The chime is a promise |
| S6 | Picker | v1, venue | Choose an agent when GPS cannot | 02 §Three modes, 06 §The earcon rescues picker mode |
| S7 | Conversation | v1, venue | State of the turn, never its text | 07 G5, 04 §No open chat |
| S8 | Unavailable | v1, venue | GPS too poor to say anything | 02 §Three modes, "say so rather than guess" |
| S9 | Permission recovery | v1, venue | What was refused, what it costs, one link to Settings | unspecified; [Proposal] |
| S10 | Settings and data | v1, venue | Quiet mode, permissions, delete local data | 06 §Suppression; 04 G4 for venue |
| V1 | QR landing | venue | Install prompt at the gate | 04 §The entry gate |
| V2 | Age and account | venue | DigiLocker token, verified phone | 04 G1, §One human |
| V3 | Venue download | venue | Bundle plus offline map | 04 G5, 05 §Agent bundle |
| V4 | Venue map | venue | Offline map, agents, you | 04 §Spec item "personal agent renders the map" |
| V5 | Agent detail | venue | What an agent knows, before walking to it | 05 §Agent bundle `topics` |
| V6 | Action board | venue | Structured actions, not chat | 04 §No open chat, 05 `action` |
| V7 | Visit summary | venue | What was kept, what was discarded | 04 G4 |
| V8 | History and deletion | venue | Tier 2 history, user-deletable | 04 G4 |
| N1–N4 | Lock-screen surfaces | v1, venue | The pixels behind the sounds | 06 G4, 06 §Battery (Android FGS) |

### Permissions

| # | Permission | Why FlowGen needs it | If refused | Platform |
| --- | --- | --- | --- | --- |
| P1 | Location, While Using | Containment needs position at all | **No product.** S9 | iOS, Android |
| P2 | Precise location | Bubbles are ~16 m across (06 G2); approximate is far coarser | Ask temporary full accuracy per walk; else S8 Unavailable | iOS 14+, Android 12+ |
| P3 | Location, Always / all the time | Region monitoring relaunches a closed app (06 G3) | **Walk mode**: user starts each walk on screen; no wake after force-quit | iOS, Android 10+ |
| P4 | Motion & Fitness / Physical activity | Step counts drive 02's G1 freeze and G5 break | Hand-rolled step detection from the raw accelerometer | iOS, Android 10+ |
| P5 | Microphone | The user's half of the conversation | Chime plus listen-only [Proposal]; v1 sentence fails | iOS, Android |
| P6 | Speech recognition | `SpeechAnalyzer` almost certainly needs it (verify) | Same as P5 | iOS only |
| P7 | Notifications | The visual record of the chime, and its withdrawal | Chime still plays; no lock-screen record; on Android the walk notification hides in Task Manager | iOS, Android 13+ |
| — | Bluetooth | **Not requested in v1.** Audio routing needs none on iOS; BLE is unused (README §Scope) | — | — |
| — | Camera | **Not requested.** The QR is scanned with the system camera [Proposal] | — | — |

### Audio cues

| ID | Cue | Trigger | Duration, level | Visual counterpart | Source |
| --- | --- | --- | --- | --- | --- |
| E1 | Presence chime | `containment ≥ 0.35` and `selectEarcon` allows | 250–400 ms, one slow pulse, soft attack, small rising interval; ducks; follows system volume | N1, posted with `sound = nil`; withdrawn on exit | 06 §Summary |
| E2 | Press acknowledgement | Earbud tap that starts capture | "Well under" 250–400 ms | S7 "Listening" | 07 §Endpointing |
| E3 | "Heard nothing" | Empty transcript | Short, **descending** | S7 "Didn't catch that" | 07 §Recovery |
| E4 | "Got it, getting ready" | Tap before preheat completes | "Short" | S7 "Getting ready" | 07 §Recovery — may be E2; see OQ |
| E5 | Release | Bubble breaks | **unspecified** | N2 withdrawn | [Proposal]: none |
| E6 | Thinning | Attached → Stretching | **undefined** ("thin audio") | S7 "Walking out of range" | 02 §Gates G4 |
| T1–T7 | Spoken templates | See §Audio-cue inventory | — | No text shown, ever | 03 G5, 04, 07 |

---

## Detail

### Journey map — v1

v1 has no venue, no account and no QR (09 §What v1 deliberately leaves out). It is an internal
build on "our phone at M6" (09 §Open questions). The journey is therefore short, and the user in
it is first a builder and then, at M6, **one stranger who did not build it** (09 §Exit criteria).
The stranger is the user these screens are written for: 09 notes that a builder "knows where to
stand, how long to wait and when to tap," and the screens have to carry that knowledge instead.

| # | Stage | User does | User hears | User sees | System state | Spec | Risk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | First open | Opens the app, earpiece in | — | S1 | — | unspecified | Earbud not connected: everything below silently fails. S1 checks the route |
| 2 | Permissions | Taps Continue through primers | — | S2 ×5–6, system prompts | Authorisation states | §Permission sequence | One "no" degrades a mode; the user must be told which |
| 3 | Sound and tap check | Hears E1 once; taps the earbud once | E1, E2 | S3 | `togglePlayPause` target registered briefly | 06 §Silent switch; 07 §Where the button comes from | **Earbuds that do not send play/pause are discovered here, not in the field** |
| 4 | Start walk | Taps "Start walk", pockets the phone | — | S4 → dark | Region registered (Always) or continuous location (walk mode); Android FGS started | 06 G3, 06 §Battery | Android: FGS must start now, while visible (G4) |
| 5 | Approach | Walks | silence | dark | Idle, 1 Hz inside the coarse ring | 06 G3 | — |
| 6 | Discovery | Keeps walking | **E1** | dark; N1 on lock screen | Armed: ASR locale allocated, model warm, button claimed | 06 G1, 07 §Preheat | The chime promises a conversation that is ~9 m away at σ = 5 m (02 §Open questions) |
| 7 | Closing in | Slows, maybe lifts the phone | — | S5: name, direction, "walk a little closer" | Pulling | 06 §The chime is a promise | A tap here: is it allowed? Docs disagree — OQ 2 |
| 8 | Attach | Stops near the anchor | **unspecified** | N1 → N2 [Proposal] | Attached | 02 G5 | Does the agent speak first? OQ 3 |
| 9 | Talk | Taps, speaks, taps again [Proposal] | E2, then the agent | S7 if looking | Capturing → Thinking → Speaking | 07 G5 | `togglePlayPause` has no "button up": OQ 1 |
| 10 | Misheard | — | E3, or T3 "did you mean…?" | S7 | Recovering | 07 §Recovery | — |
| 11 | Walk away | Walks off | thinning (undefined), then silence | N2 withdrawn | Stretching → Cooldown → Idle; button released | 02 G5, 07 §Button | No release cue: the user cannot tell "let go" from "broken". OQ 5 |
| 12 | End | Taps "End walk", or leaves the ring | — | S4 | Continuous location stopped | 06 §Battery | Battery, if they never end it |

Stage 3 is new and is the cheapest insurance in this document. 07 §Where the button comes from
says the only public route to a headset press is the media remote, and cheap earbuds vary in
what a single press sends. Discovering that in a field walk costs the walk. Discovering it on
the sofa costs one tap.

### Journey map — venue product

Same loop, plus a gate before it and a record after it. Columns as above, with the stages v1
already covers collapsed into one row.

| # | Stage | User does | User sees | Spec | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | Arrival | Sees a QR sign at the entrance | Signage (venue-supplied) | 04 §The entry gate, job 1 | Signage copy is the venue's, and it is the first impression. **unspecified**; [Proposal] FlowGen supplies the sign text |
| 2 | Scan | Points the phone's own camera | System QR banner → store or app | [Proposal]: system camera, universal / app link | In-app scanning would need a camera permission for one scan. Not worth it |
| 3 | Install | Installs from the store | Store page | 04 §Entry gate | Install over venue mobile data; the bundle and map are *also* downloaded here (V3) |
| 4 | Age | Proves age, or a parent consents | V2 | 04 G1, DPDP Rule 10 (commences 13 May 2027) | DigiLocker flow is an external hand-off; the gate queue grows while it runs |
| 5 | Account | Verifies a phone | V2 | 04 §One human | Account keyed on an opaque ID, never the phone (04 rule 2) — invisible to the user, but the copy must not say "your number is your account" |
| 6 | Permissions | As v1 | S2, S3 | §Permission sequence | Now happening in a queue at a gate. Time pressure on exactly the screens that need reading |
| 7 | Download | Waits | V3 | 05 §Agent bundle | Must finish before the user walks off with signal they may lose |
| 8 | Anchor | Nothing — it is automatic | V3 "You're at the entrance" | 04 §Entry gate, job 3 | **The scan and the first app fix may be minutes apart** if the install ran in between. OQ 15 |
| 9 | Orient | Looks at the map once | V4 | 04 §Spec item | — |
| 10 | Walk and talk | The v1 loop, across many agents | dark; N1/N2; S5–S7 | 06, 07 | Five chimes per visit (06 §Suppression); agents beyond the budget are only on the map |
| 11 | Act | "Add a latte to my tab", "route me to the stage" | V6 gains a row | 04 §No open chat, 05 `action` | The user sees *what happened*, never *what was said* |
| 12 | Leave | Walks out, or the lease expires | V7 | 05 §Agent bundle `lease_expires_at` | What "leave" means is **unspecified**: perimeter exit, lease expiry, or a button. OQ 13 |
| 13 | Later | Opens history; maybe deletes | V8 | 04 G4 Tier 2 | Tier 3 logs cannot be deleted for a year; the delete screen must say so |

### Screen inventory

Every screen lists its purpose, its content, and four states: **empty**, **loading**, **error**
and **denied** (a permission it depends on was refused). A state that cannot occur says so.

#### S1 — Welcome and earpiece check

Purpose: say what FlowGen is in one breath, and make sure there is an earpiece, because without
one every later step fails silently.

```
┌──────────────────────────────┐
│                              │
│  Voices are waiting at       │
│  places around you.          │
│                              │
│  Put your earpiece in. Walk. │
│  When one is near, you'll    │
│  hear a soft chime. Tap your │
│  earbud to talk.             │
│                              │
│  Earpiece: <device name>     │
│     connected ✓              │
│                              │
│        [ Continue ]          │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | n/a |
| Loading | n/a |
| Error: no earpiece | "Connect an earpiece to continue. FlowGen never plays through the phone's speaker." — Continue stays enabled [Proposal]; the route check repeats at S3 and at Start walk |
| Denied | n/a |

The "never plays through the phone's speaker" line is not decoration. It is 07 §Summary's route-
loss rule ("Never fall back to the loudspeaker") stated as a promise the user can rely on. Reading
the device name from the current audio route needs no Bluetooth permission on iOS; on Android it
is believed not to either, but verify (OQ 9).

#### S2 — Permission primer (template)

Purpose: one short screen before each system prompt that needs one. Per-permission copy is in
§Permission sequence. The screen **differs by platform**, because the platforms' rules differ:

```
iOS                                   Android
┌──────────────────────────────┐      ┌──────────────────────────────┐
│ Step 2 of 5                  │      │ Step 2 of 5                  │
│                              │      │                              │
│ <one-sentence why>           │      │ <one-sentence why>           │
│                              │      │                              │
│ <what happens if you say no> │      │ <what happens if you say no> │
│                              │      │                              │
│                              │      │                              │
│        [ Continue ]          │      │  [ Not now ]   [ Continue ]  │
└──────────────────────────────┘      └──────────────────────────────┘
  one button, no cancel, never          a decline option is required
  the word "Allow" (Apple HIG)          (Android background-location
                                        guidance; Play policy)
```

Apple's Human Interface Guidelines are specific: a custom screen before a system alert must
"include only one button," titled with a term like "Continue" or "Next", must not offer "an
option to cancel" or "an option to close the view," and must never use "Allow." Android's
background-location guidance requires the opposite — "an option for users to decline." The same
primer therefore cannot be one shared component, which matters for a React Native codebase (03).

| State | Shows |
| --- | --- |
| Empty, loading | n/a |
| Error | The system prompt did not appear because the permission was already decided. Skip to the next step, or to S9 if it was refused |
| Denied | Handled by S9 after the prompt, never on the primer itself |

#### S3 — Sound, tap and quiet-mode check

Purpose: teach the only sound in the product once, prove the earbud tap reaches the app, and ask
about quiet mode where 06 §The silent switch says it belongs, "during onboarding rather than
buried."

```
┌──────────────────────────────┐
│ This is the chime.           │
│        [ ▶ Play it ]         │
│                              │
│ Now tap your earbud once.    │
│        ( waiting … )         │
│        ✓ Got it              │
│                              │
│ ─────────────────────────── │
│ Your phone's silent switch   │
│ can't silence FlowGen.       │
│ Quiet mode turns the chime   │
│ off. You can still talk.     │
│                              │
│ Quiet mode        [  off  ]  │
│                              │
│        [ Continue ]          │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | n/a |
| Loading | "waiting…" for the tap, no timeout shown |
| Error: no tap after ~10 s [Proposal] | "We didn't hear a tap. Some earbuds don't send it. You can still talk by tapping the screen." Sets an `on-screen talk` fallback, and records the earbud model so M6 knows |
| Error: chime played to the speaker | Route check failed. Back to S1's earpiece error |
| Denied | n/a (no permission involved) |

The silent-switch sentence is 06 §The silent switch made explicit: `.playback` ignores the
ringer switch, there is no public API to read it, so the honest move is to say so.

#### S4 — Walk (v1 home)

Purpose: the one screen a v1 user returns to. Start and end a walk, see the positioning mode,
toggle quiet mode, and see whether anything is degraded.

```
┌──────────────────────────────┐
│ FlowGen                  ⚙   │
│                              │
│  ● Walking                   │
│    Agents can find you.      │
│    Positioning: precise      │   ← auto | picker | unavailable (02 §Three modes)
│                              │
│  Chimes left this walk: 4    │   ← 06 per-visit budget
│  Quiet mode         [ off ]  │
│                              │
│  ⚠ Started by hand. If you   │   ← only in walk mode (P3 refused)
│    close FlowGen, it stops.  │
│                              │
│        [ End walk ]          │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty (no walk) | "Not walking. [ Start walk ]" — and, with Always granted, "FlowGen will also wake on its own near an agent" |
| Loading | "Finding your position…" until the first σ estimate (02 §Getting σ needs ≥ 8 stationary fixes; the fallback applies before that) |
| Error | Location services off system-wide: "Location is off for this phone. [ Open Settings ]" |
| Denied | P1 refused: the whole screen is S9 |

"Chimes left this walk" is a **[Proposal]**. It makes the 06 budget legible, so that a sixth
agent's silence reads as policy rather than failure. Showing the number may also invite people
to spend it, which is worth testing at M6.

#### S5 — Nearby (0.35 ≤ p < 0.90)

Purpose: the screen 06 §The chime is a promise requires so the chime is not a lie: "named agent,
plus a direction and a 'walk a little closer' affordance."

```
┌──────────────────────────────┐
│ ← Walk                       │
│                              │
│  Banyan Tree                 │
│  is nearby                   │
│                              │
│          ↗                   │   ← bearing to anchor, rotates with heading
│       ~10 m                  │   ← banded, never to the metre [Proposal]
│                              │
│  Walk a little closer and    │
│  stop. You'll be able to     │
│  talk.                       │
│                              │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | Not reachable: the screen exists only while p ≥ 0.35 |
| Loading | n/a |
| Error: heading unavailable or poor | Hide the arrow, keep the distance band. 02 G4: phone heading is ±15° at best |
| Denied | P2 refused (approximate only): this screen never appears; S8 instead |

Distance is shown as a band, not a number **[Proposal]**, because the number is a σ-wide guess
and 02 G1 says the bubble *is* the uncertainty. "~10 m" that jumps to "~4 m" and back reads as a
broken app.

#### S6 — Picker (σ > R / 2.15)

Purpose: 02 §Three modes says when GPS cannot support auto-attach, show "3 agents near you",
ranked, and the user taps. 06 §The earcon rescues picker mode adds that the chime is the only way
a pocketed user ever reaches this screen.

```
┌──────────────────────────────┐
│ ← Walk                       │
│                              │
│ GPS is rough here, so you    │
│ choose.                      │
│                              │
│  Banyan Tree        ~10 m  ▸ │
│  Old Well           ~25 m  ▸ │
│  Clock Tower        ~40 m  ▸ │
│                              │
└──────────────────────────────┘
```

v1 has one agent (09 §What v1 leaves out), so the v1 picker is one row: "Talk to Banyan Tree?"
That is still worth building, because 09 §The three ways v1 fails says a failed σ gate makes v1
**picker-first**, and then this is the main screen.

| State | Shows |
| --- | --- |
| Empty | No candidate above 0.35: screen closes, back to S4 |
| Loading | n/a |
| Error | The chosen agent dropped below 0.35 before the tap: "Banyan Tree is out of range now." |
| Denied | As S5 |

"The picker is not an error state. Urban canyons are permanent, so it should look deliberate"
(02 §Three modes). The copy above says *why* without apologising.

#### S7 — Conversation (attached)

Purpose: show the state of the turn when someone looks. **No transcript**, in v1 as well as in the
venue product. 04 §No open chat gives three reasons, and the DPDP one ("no transcript rendered
means no transcript to retain or erase") applies from the first build.

```
┌──────────────────────────────┐
│ Banyan Tree                  │
│                              │
│                              │
│        ◉  Listening          │   ← Capturing
│                              │      Thinking · Speaking · Getting ready
│                              │      Didn't catch that · Earpiece disconnected
│                              │
│  Tap your earbud to talk.    │
│  Tap again when you're done. │   ← [Proposal], depends on OQ 1
│                              │
│        [ ● Talk ]            │   ← on-screen fallback for S3's no-tap case
│                              │
│  Walking out of range…       │   ← Stretching only
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | Attached, nothing said yet: "Tap your earbud to talk." |
| Loading | "Getting ready" (07 §Recovery: model not warm on first tap) |
| Error | "Didn't catch that" (empty transcript); "Earpiece disconnected — answer paused" (route lost; 07 holds the answer and resumes if the route returns) |
| Denied | P5/P6 refused: "Talking needs the microphone. [ Open Settings ]" — the agent's templated introduction still plays [Proposal], OQ 10 |

The on-screen Talk button is a **[Proposal]**, and it costs the dark-screen premise only for users
whose earbuds failed S3. 07 §The remaining hole names the same trade for capture path B.

#### S8 — Unavailable (σ > 50 m)

Purpose: 02 §Three modes: "Say so rather than guess."

```
┌──────────────────────────────┐
│ ← Walk                       │
│                              │
│  Can't place you right now.  │
│                              │
│  GPS is too rough here to    │
│  tell which place you're at. │
│  Open sky usually helps.     │
│                              │
│  Still walking — we'll chime │
│  when it improves.           │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty, loading | n/a |
| Error | Same screen; this *is* the error state of positioning |
| Denied | P2 refused and temporary full accuracy declined: replace the last line with "Precise location is off for FlowGen. [ Open Settings ]" |

#### S9 — Permission recovery

Purpose: one screen per refused permission saying what was refused, what it costs, and one link
to Settings. Neither platform will show its prompt again (Apple: "After the initial interruption,
the system stores your app's authorization status and doesn't prompt again"), so Settings is the
only path back.

```
┌──────────────────────────────┐
│ Location is off for FlowGen  │
│                              │
│ Without it FlowGen can't     │
│ tell when you're near an     │
│ agent, so nothing will       │
│ happen on a walk.            │
│                              │
│      [ Open Settings ]       │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty, loading | n/a |
| Error | Returned from Settings unchanged: stay, no nagging |
| Denied | This *is* the denied state; per-permission copy is in §Permission sequence |

Never block a degraded-but-working product behind this screen. Only P1 makes it full-screen; the
others are a line on S4.

#### S10 — Settings and data

Purpose: quiet mode, permission status, and deletion of what is on the device.

```
┌──────────────────────────────┐
│ ← Settings                   │
│ Quiet mode            [ on ] │
│ ─────────────────────────── │
│ Location       Always     ✓  │
│ Precise        On         ✓  │
│ Motion         On         ✓  │
│ Microphone     On         ✓  │
│ Notifications  Off        ⚠  │ ▸ S9
│ ─────────────────────────── │
│ Delete walk data on this     │
│ phone                     ▸  │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | n/a |
| Loading | Permission rows fill in after the status reads |
| Error | Deletion failed: "Couldn't delete. Nothing was removed." Deletion is all-or-nothing [Proposal] |
| Denied | Rows show the refused state with ⚠ |

v1 stores `fix`, `attach_event`, `earcon_event`, `session` and `turn` rows (05 §Tables). Whether
any of these leave the phone is **unspecified** (05 §Open questions, sync). Until that is decided,
the delete row can only promise "on this phone."

#### V1 — QR landing

Purpose: 04 §The entry gate, job 1 — the install prompt at the moment of intent.

**[Proposal]**: the QR encodes an HTTPS universal / app link for `venue_id` plus `entrance_id`.
Scanned with the system camera, an installed app opens on it, and an uninstalled phone goes to a
small web page:

```
┌──────────────────────────────┐
│ Riverside Fair (example)     │
│ uses FlowGen.                │
│                              │
│ Talk to the stalls, stages   │
│ and statues as you walk.     │
│ Bring any earphones.         │
│                              │
│   [ Get FlowGen — free ]     │
│                              │
│ ~40 MB app + ~8 MB venue map │   ← 04: venue extract is single-digit MB
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | n/a |
| Loading | Page load over gate mobile data |
| Error: no signal at gate | Nothing FlowGen can show. A printed fallback on the sign is a venue question — **unspecified** |
| Denied | n/a |

Carrying the venue ID across a fresh install (deferred deep linking) is **unspecified** and needs
a choice of mechanism. App Clips are a possible shortcut but cannot hold the "Always" permission
this product depends on, so they would only defer the install.

#### V2 — Age and account

Purpose: 04 G1 (the gate makes accounts lawful) and §One human.

```
┌──────────────────────────────┐
│ Before you start             │
│                              │
│ Are you 18 or older?         │
│  ( ) Yes   ( ) No            │
│                              │
│ If not, a parent confirms    │
│ with DigiLocker. We never    │
│ see or keep the document.    │   ← 04 G1: "never retained by us"
│                              │
│ Phone  [ +91 _________ ]     │
│        [ Send code ]         │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | Fields empty |
| Loading | DigiLocker hand-off; OTP sending |
| Error | DigiLocker failed or the parent is absent: "You can still walk the venue map. Agents need an account." [Proposal] |
| Denied | n/a |

The detailed age-gate flow is **unspecified** beyond 04 G1. Whether a self-declared "Yes" is
enough for adults is a legal question for Anton and counsel, and is not answered here.

#### V3 — Venue download

Purpose: fetch the signed bundle (`manifest.json`, `persona.md`, `knowledge/*.md`, `tools.json`,
`tiles.pmtiles`, per 05 §Contracts) while there is still signal, and anchor position at the QR.

```
┌──────────────────────────────┐
│ Getting the venue ready      │
│                              │
│ Map              ████████ ✓  │
│ 23 agents        █████░░░    │
│                              │
│ You're at the North Gate.    │   ← anchor, 04 §Entry gate job 3
│ Stay in signal until this    │
│ finishes.                    │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | n/a |
| Loading | Progress per part. Map first, so a failed agent download still leaves a usable map [Proposal] |
| Error: signature invalid | "This venue's data couldn't be verified." No partial use. Signing is load-bearing (04 G5, 05 §Agent bundle) |
| Error: offline | "Move back toward the entrance for signal." |
| Denied | P1 refused: map works, agents do not; say so |

#### V4 — Venue map

Purpose: 04 §Spec item, "Personal agent renders the map." Offline PMTiles via MapLibre (03 stack
row; 04 §Spec item).

```
┌──────────────────────────────┐
│ Riverside Fair  ⚙   ☰ Board  │
│ ┌──────────────────────────┐ │
│ │  ◉ Coffee     ◉ Stage    │ │
│ │                          │ │
│ │      ( · )  you          │ │   ← circle radius = live σ [Proposal]
│ │                          │ │
│ │  ◉ Old Well   ▣ Gate     │ │
│ └──────────────────────────┘ │
│ Walking · Chimes left: 3     │
│ Quiet mode           [ off ] │
└──────────────────────────────┘
```

Drawing the user as a circle of radius σ, not a dot, is a **[Proposal]** that makes 02 G1 ("the
bubble is the uncertainty distribution") visible, and explains in advance why a bubble did not
attach.

| State | Shows |
| --- | --- |
| Empty | Venue with zero agents published: the map only, with "No agents here yet." |
| Loading | Tiles render from disk; nothing should be network-bound |
| Error | Tiles missing: list view of agents instead of the map |
| Denied | P1 refused: the map without the user's circle |

#### V5 — Agent detail

Purpose: what an agent can talk about, before walking to it. Content comes from the bundle's
`topics` list (05 §Agent bundle), the same list 07 §Recovery uses for out-of-scope answers, so the
screen and the voice cannot disagree.

```
┌──────────────────────────────┐
│ ← Map                        │
│ Coffee Stall                 │
│ Can tell you about:          │
│  · the menu                  │
│  · today's specials          │
│  · queue length   (live)     │   ← endpoint-backed; offline → "unavailable now"
│                              │
│ ~60 m · north-east           │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | No topics: should not ship. A bundle-validation rule [Proposal] |
| Loading | n/a, all local |
| Error | Live topic offline: per 04 §Offline versus live, stale-OK data shows its age ("as of 3:10 pm"), decline-mode data says "unavailable right now" |
| Denied | n/a |

#### V6 — Action board

Purpose: 04 §No open chat: "a structured action board, not a chat transcript." Rows are `action`
records (05 §Tables) with `status` = open | done | abandoned, created from validated structured
intents `{ kind, topic, ref, confidence }`.

```
┌──────────────────────────────┐
│ ← Map         This visit     │
│                              │
│ ○ Route to Main Stage        │   open
│   from Old Well · 2:41 pm    │
│ ✓ Latte, ₹180                │   done
│   Coffee Stall · 2:15 pm     │
│ ✕ Book the 4 pm tour         │   abandoned
│   Clock Tower · 1:58 pm      │
│                              │
│ What you said isn't kept —   │
│ only what you did.           │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | "Nothing yet. Things you do with agents show up here. What you say to them doesn't." |
| Loading | n/a, local |
| Error | A queued action could not reconcile with an endpoint after reconnect: row shows "not confirmed." Must never replay against another venue (04 §Offline versus live, tenant metadata) |
| Denied | n/a |

The footer is the user-visible form of 04 G4's Tier 1 / Tier 2 split. It is the one place a user
can learn the product's memory model without reading a privacy policy.

#### V7 — Visit summary

Purpose: say the visit is over and what happened to its data (04 G4: Tier 1 discarded, Tier 2
kept).

```
┌──────────────────────────────┐
│ Visit ended · Riverside Fair │
│ 1 h 12 min · 4 agents        │
│ 3 actions saved to history   │
│                              │
│ Your conversations from this │
│ visit have been deleted.     │
│                              │
│ [ View history ] [ Done ]    │
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | No agents talked to: "Visit ended. Nothing to save." |
| Loading, denied | n/a |
| Error | Tier 1 discard failed: must not say "deleted". "Couldn't clear this visit — we'll retry." |

What ends a visit is **unspecified** (OQ 13).

#### V8 — History and deletion

Purpose: Tier 2, "structured actions only, user may delete" (04 G4). The screen must also be honest
about Tier 3, which the user cannot delete (DPDP Rule 8(3), at least one year, 04 G4).

```
┌──────────────────────────────┐
│ ← History                    │
│ Riverside · 14 Nov  3 acts  ▸│
│ Hill Park · 2 Nov  1 act    ▸│
│                              │
│ [ Delete all history ]       │
│                              │
│ We also keep a record that   │
│ each visit happened — no     │
│ words, no actions — for one  │
│ year, as Indian law requires.│
└──────────────────────────────┘
```

| State | Shows |
| --- | --- |
| Empty | "No visits yet." |
| Loading | n/a, on-device |
| Error | Partial deletion: none; all-or-nothing [Proposal] |
| Denied | n/a |

The Tier 2 retention period is open (04 §Open questions, "Anton + counsel"). Until it is decided,
this screen cannot show an expiry date and should not promise one. Whether the Tier 3 log record
contains location is **unspecified**; the footer copy above is only true if it does not.

#### N1–N4 — Lock-screen surfaces

| ID | Surface | Text [Proposal unless noted] | Posted | Withdrawn | Spec |
| --- | --- | --- | --- | --- | --- |
| N1 | Nearby | **Banyan Tree is nearby** · Walk a little closer to talk. With several: **3 places nearby** · Banyan Tree and 2 more | With E1, `sound = nil` | On coarse-ring exit, or containment < 0.35 for the exit hold (06 §The chime is a promise) | 06 G4 (mechanism); text unspecified |
| N2 | Attached | **You can talk to Banyan Tree** · Tap your earbud. | Replaces N1 on attach | On break | unspecified |
| N3 | Android walk notification | **FlowGen is walking with you** · Using location to find agents. Actions: [Quiet mode] [End walk] | Walk start (FGS) | Walk end | 06 §Battery: "the surface the quiet-mode toggle should live on" |
| N4 | iOS "Always" second prompt | System text, our `NSLocationAlwaysAndWhenInUseUsageDescription` | **System-timed.** Must not be left to the system — §iOS "Always" | — | Apple, requestAlwaysAuthorization |

Suppressed chimes post nothing. If a suppressed candidate posted a card, the per-visit budget
would stop the sound but not the interruption, which defeats its purpose (06 G5). The exception
is **quiet mode** **[Proposal]**: a user who silenced the chime has chosen pixels over sound, so N1
is still posted for them. 06 does not say either way.

### Permission sequence

Order is chosen by **dependency**, then by **cost of refusal**: location first because nothing
works without it; precise location next because without it "Always" is useless (region monitoring
needs full accuracy; see below); motion before microphone because a refusal of motion degrades
quietly and a refusal of the microphone does not; notifications last because the chime works
without them.

All prompts are asked at one moment, the first **Start walk** (G4). On iOS each has a primer (S2)
only where the system prompt alone would mislead; on Android the background step needs one by
Play policy.

#### iOS

| # | Permission | API / key | Primer copy (S2) | Purpose string (system prompt) | If refused |
| --- | --- | --- | --- | --- | --- |
| P1 | Location, When In Use | `requestWhenInUseAuthorization`, `NSLocationWhenInUseUsageDescription` | "FlowGen needs your location to know when you're standing near an agent." | "FlowGen uses your location to tell when you're near a voice agent, so it can chime in your earpiece." | **Don't Allow** → S9, no product. **Allow Once** → works for this walk only, and Apple ignores any later `requestAlwaysAuthorization` call "due to the temporary authorization" |
| P2 | Precise location | `accuracyAuthorization`; `requestTemporaryFullAccuracyAuthorization(withPurposeKey:)`, `NSLocationTemporaryUsageDescriptionDictionary` | (none — iOS shows the precise toggle inside P1) | Purpose key `AgentProximity`: "Agents are only a few metres wide. FlowGen needs precise location for this walk to tell whether you're standing at one." | Temporary full accuracy is asked per walk. If declined → S8 Unavailable. Region monitoring "does not function" with approximate location (Radar; WWDC20 notes), so P3 is moot too |
| P3 | Location, Always | `requestAlwaysAuthorization` **immediately after** P1 is granted, `NSLocationAlwaysAndWhenInUseUsageDescription`, `UIBackgroundModes: location` | "After you put your phone away, FlowGen can wake up by itself when you walk near an agent — even if the app is closed. On the next screen, choose **Change to Always Allow**." | "With Always, FlowGen wakes up when you walk near an agent, even if you haven't opened it. It doesn't track you anywhere else." — **last clause only if 06 G3's ring design holds; see note** | **Walk mode**: continuous location still runs in the background if the walk was started on screen (Apple: "an app with When in Use authorization continues to run in the background when location services are active"), but nothing relaunches a closed app. S4 shows the ⚠ line |
| P4 | Motion & Fitness | `CMPedometer`, `NSMotionUsageDescription` | — | "FlowGen counts your steps so a conversation doesn't end just because GPS drifted while you stood still." | Hand-rolled step detection from raw `CMMotionManager` accelerometer data (no permission needed) — the method 03 replaced, kept as a fallback. 02 measured why G1 matters: 166 audio-thinning transitions without it, 0 with the crudest version |
| P5 | Microphone | `AVAudioSession` record permission, `NSMicrophoneUsageDescription` | "FlowGen only listens after you tap your earbud." | "FlowGen listens only after you tap your earbud to talk to an agent." | Chime and listen-only [Proposal]. The v1 sentence ("has a conversation") is not met |
| P6 | Speech recognition | `NSSpeechRecognitionUsageDescription` — **believed required** for `SpeechAnalyzer` (third-party sources; verify on device) | — | "FlowGen turns what you say into text on this phone so the agent can answer." | As P5 |
| P7 | Notifications | `requestAuthorization(options: [.alert])` — **no `.sound`**, since the chime is played by the audio session (06 G4) | "If you look at your phone after a chime, it'll say what was nearby." | (system text) | Chime still plays. No lock-screen record, so a chime can no longer be explained after the fact. S4 line |

**iOS "Always": do not let the system ask it.** If an app calls `requestAlwaysAuthorization` from
the not-determined state, Apple's documentation describes two prompts. The first, shown at once,
offers "Allow While Using App", which grants **Provisional Always**. The second "displays when Core
Location prepares to deliver an event to your app requiring `authorizedAlways`" and "Core Location
will typically display the second prompt when your app isn't running." For FlowGen that event is
the coarse-ring region entry (06 G3), and the app "isn't running" because the phone is in a pocket.
The second prompt therefore lands **on a dark lock screen, mid-walk**. Apple says the event is
delivered only "if the user responds to the prompt near the time it was delivered." So the user
misses the prompt, the region event is dropped, and the first walk produces no chime. Nothing on
screen explains why.

The fix is the sequence Apple also documents: "If the user grants When In Use permission after
your app calls `requestWhenInUseAuthorization()`, then calling `requestAlwaysAuthorization()`
immediately prompts the user." Ask P1, and on grant show the P3 primer and ask P3 at once, on
screen. Apple allows **one** such request ("further calls have no effect"), so the primer matters:
it is the only explanation the user will ever get before choosing.

Note on P3's last clause: 06 G3 registers a 500 m ring per agent *cluster* and runs 1 Hz location
only inside it. That supports "doesn't track you anywhere else" as a claim about *continuous*
tracking, but region monitoring is itself location-derived. Copy should be reviewed against 06
before it ships. It is marked here because a purpose string that overclaims is a 5.1.1(ii)
problem ("purpose strings clearly and completely describe your use of the data").

#### Android

| # | Permission | Primer copy | If refused |
| --- | --- | --- | --- |
| P7 | `POST_NOTIFICATIONS` (13+) — **asked first** [Proposal] | "FlowGen shows a notification while you walk, so you can see it's on and switch the chime off." | The walk's FGS still runs ("Apps don't need to request the `POST_NOTIFICATIONS` permission in order to launch a foreground service"), but its notice appears only in the Task Manager, not the drawer. N3's quiet-mode action is lost; S4 is the only place to toggle it |
| P1 | `ACCESS_FINE_LOCATION` + `ACCESS_COARSE_LOCATION` | As iOS P1 | As iOS P1 |
| P2 | Approximate chosen (12+) | "FlowGen needs precise location — agents are only a few metres wide." | S8. Background access inherits it: "if the user grants … `ACCESS_BACKGROUND_LOCATION` but grants only approximate location access in the foreground, your app has only approximate location access in the background as well" |
| P4 | `ACTIVITY_RECOGNITION` (10+) | As iOS P4 | Raw accelerometer fallback, as iOS |
| P5 | `RECORD_AUDIO` | As iOS P5 | As iOS P5. **Must be granted before the walk starts**, because a microphone-type FGS checks it at creation (below) |
| P3 | `ACCESS_BACKGROUND_LOCATION` (10+; on 11+ a trip to Settings) | **Play-mandated prominent disclosure**, shown before the request, dismissible: "FlowGen collects location data to chime when you walk near a voice agent, **even when the app is closed or not in use**. Next, choose **{getBackgroundPermissionOptionLabel()}**." | Walk mode, as iOS. Geofences (06 G3's wake) need background location |

**The microphone constraint is the Android version of G4.** On Android 14+, "if your foreground
service needs a while-in-use permission, you must call `Context.startForegroundService()` …
while your app has a visible activity," and a microphone-type FGS fails with a
`SecurityException` if `RECORD_AUDIO` is not held at creation. The pocketed tap cannot start one.
So **Start walk** must create the FGS on screen, declaring `location` and `microphone` types
together **[Proposal]**, after P5 is granted. Whether one service may declare both types, and how
Android delivers a headset press to a backgrounded app, are both **unspecified**: 07 specifies the
button for iOS only (`MPRemoteCommandCenter`). OQ 8.

**The Play policy is a product risk, not a form.** Google Play approves background location only
for features with "a significant benefit to users," and lists "entertainment" and "convenience"
among *minimal* benefits. A talking statue reads as entertainment. v1 is not affected (internal
build, 09), but the venue product is. OQ 9.

#### What is deliberately not asked

| Not asked | Why |
| --- | --- |
| Bluetooth (iOS `NSBluetoothAlwaysUsageDescription`) | Only Core Bluetooth needs it. Audio routing through `AVAudioSession` (07 G2) does not, and BLE is "available via native but unused in v1" (README §Scope) |
| Bluetooth (Android `BLUETOOTH_CONNECT`) | Believed unnecessary for routing audio through `AudioManager`; required for named-device APIs. **Verify** before relying on S1's device-name line |
| Camera | QR scanned with the system camera (V1 [Proposal]) |
| Battery-optimisation exemption (Android) | 06 §Open questions leaves Doze open pending the device floor (FG-13). Requesting it is a Play-policy-sensitive permission; defer |
| Contacts, photos, tracking | No use |

### Audio-cue inventory

There are two families: **earcons** (non-speech sounds) and **spoken templates** (agent speech that
never touches the LLM, per 03 G5 and 03 §Thermal: "Greetings, navigation, acknowledgements, and
out-of-scope deflections are templates").

#### Earcons

| ID | Name | Trigger, exactly | Sound | Suppression | Visual counterpart | Spec |
| --- | --- | --- | --- | --- | --- | --- |
| E1 | Presence | `selectEarcon` returns an agent: `containment(d, R, σ) ≥ 0.35`, no dwell, no speed gate, not quiet mode, budget < 5, ≥ 20 s since any chime, agent not greeted, < 2 ignored, ≥ 45 min since this agent's last chime | 250–400 ms, one slow pulse, soft attack, small rising interval. Ducks other audio (`.duckOthers`), level follows system volume. **One chime ever** for overlapping bubbles | 06 §Suppression; every candidate writes an `earcon_event` row, chimed or not | N1 (`sound = nil`); count in text when several overlap; withdrawn on exit | 06 §Summary, §Reference implementation |
| E2 | Press acknowledgement | Earbud tap that moves `Armed → Capturing` or `Speaking → Capturing` | "Well under" 250–400 ms. Plays *before* anything is understood | None. Every press | S7 "Listening" | 07 §Endpointing |
| E3 | Heard nothing | `Capturing → Idle` on empty transcript | "Short descending earcon" | None | S7 "Didn't catch that" (2 s) | 07 §Recovery |
| E4 | Getting ready | Tap while preheat incomplete | "A short earcon so the button feels answered" | None | S7 "Getting ready" | 07 §Recovery. **Possibly identical to E2**; OQ 4 |
| E5 | Release | `Stretching → Cooldown` | **unspecified**. [Proposal]: **no sound.** The agent's voice simply stops being available; N2 is withdrawn | — | N2 withdrawn | — |
| E6 | Thinning | `Attached → Stretching` | **undefined**: 02 §Gates G4 says "thin audio, never cut a sentence." Volume, filtering or neither is not stated | — | S7 "Walking out of range…" | 02 §Gates |

What none of these do is change with the agent. 06 §What it should sound like rejects varying the
signal: "Variation means the user must learn a vocabulary. Prefer scarcity." That is a decision
about **E1**. It is not obviously compatible with E2 to E4, which add a vocabulary of three or four
sounds; OQ 4.

E5's proposal is silence because 06's habituation argument cuts against a second ambient sound per
agent, and because the only thing a release cue would tell the user is "you walked away," which
they know. Its cost is that a user cannot distinguish *released* from *broken*; S7 and N2's
withdrawal carry that instead.

#### Spoken templates

Template wording is **unspecified** in every doc; the docs specify only *that* these are templates
and what each must convey. The wording below is a **[Proposal]**, written short because 03
§Thermal asks for "short answers by design."

| ID | When | Must convey (spec) | Proposed wording | Spec |
| --- | --- | --- | --- | --- |
| T1 | Greeting | "Agent greets on arrival — templated turn" | "Hi, I'm the Banyan Tree. Ask me about {topic₁} or {topic₂}." | 04 §Spec item, 03 G5. **When it plays is contested** — OQ 3 |
| T2 | Out of scope | "State what this agent does know, from the bundle's `topics` list. Do not improvise" | "I only know about {topics}. Want to hear about one?" | 07 §Recovery |
| T3 | Low confidence | "Speak the interpretation back as a question" | "Did you mean {interpretation}?" (07's example: "did you mean the north gate?") | 07 §Recovery |
| T4 | Stale live data | "Serve with stated staleness" | "As of {time}, {answer}. That might have changed." | 04 §Offline versus live |
| T5 | Live data unavailable | "Decline, with the reason" | "I can't check {thing} right now — no signal." | 04 §Offline versus live |
| T6 | Cannot answer, offline / no headroom | "Decline honestly, offer to note it" | "I don't know that. Want me to note it for later?" | 03 G5 — "note it" implies an `action` row in the venue product; in v1 there is no board, so T6 drops the offer |
| T7 | Navigation / "next agent" | Templated | "{Agent} is about {band} {direction}." | 03 G5 |

Two recovery rows in 07 produce **no speech by design**: a result arriving after the user left is
discarded ("Do not speak into an empty bubble"), and an answer interrupted by route loss is held and
resumed, never played to the loudspeaker. Both are absences of sound, and both are correct.

### What the screens must never do

These follow from the docs and are listed so the screens cannot quietly undo them.

| Never | Because |
| --- | --- |
| Show what the user or agent said | 04 §No open chat: DPDP, thermal, model capability |
| Play agent speech through the phone speaker | 07 §Summary, route loss: "a privacy failure" |
| Show a nearby card for an agent the user has left | 06 §The chime is a promise: "worse than no card" |
| Promise a deletion the system cannot perform | 04 G4: Tier 3 logs are kept ≥ 1 year |
| Hold the headset button outside a bubble | 07 §Where the button comes from: "Outside one, it is theft" |
| Ask a permission from the background | G4 |

---

## Open questions

Contradictions between existing docs are rows 1 to 5. None is resolved here; each needs whoever
owns the doc it touches.

| # | Question | Why still open | Who decides |
| --- | --- | --- | --- |
| 1 | **`togglePlayPause` has no "button up". How does an utterance end?** | 07 G4 draws the mic "open only while the button is held", G5 has `Capturing → Thinking: button up`, and §Endpointing says "Button up ends the utterance." But 07 §Where the button comes from routes the press through `MPRemoteCommandCenter.togglePlayPauseCommand`, which delivers a single press as one event. There is no hold and no release. The options are tap-to-start/tap-to-stop (this doc's S7 copy assumes it) or tap-to-start with VAD endpointing, which brings back the 300–800 ms band 07 G1 hoped to collapse | **Anton**, after a device check of what common earbuds send. Amend 07 |
| 2 | **Can the user talk between 0.35 and 0.90?** | 07 G5 has `Idle → Armed` at 0.35 and `Armed → Capturing` on a tap, which allows it. 06 §The chime is a promise says that in that band the user "cannot yet talk to the agent, because attachment needs 0.90." A tap is explicit intent, which is what 02's dwell and speed gates exist to infer, so there is an argument for letting it attach | **Anton.** Amend 06 or 07 |
| 3 | **Does the agent speak first on attach?** | 04 §Spec item: "Agent greets on arrival." 02 §Gates G6 guards against "repeated greetings while loitering", implying greet-on-attach. 07 G5 has no transition that speaks without a tap: `Speaking` is reachable only from `Thinking`. Unprompted speech into a pocketed user's ear is also a product choice in its own right | **Anton.** Amend 07 G5 if yes |
| 4 | **How many earcons are there?** | 06 §What it should sound like: "there is exactly **one** earcon with one meaning" and rejects a vocabulary. 07 adds press-down (E2), descending no-speech (E3) and warm-up (E4), possibly the same as E2. That makes three or four | **Anton.** Probably "one ambient earcon, plus interaction feedback that only follows a tap", which keeps 06's habituation argument intact. Amend 06 |
| 5 | Is a release or thinning sound needed? | E5 unspecified, E6 undefined (02 §Gates "thin audio") | Whoever implements 02 G4 (FG-16 lineage); test at M6 |
| 6 | Does asking Always on screen (§iOS "Always") lose more grants than provisional Always gains? | The on-screen ask is one shot, before the user has experienced anything. Provisional asks after experience but in a pocket, where it is likely missed. This doc argues on-screen; no data | **M6 walk**, then Anton |
| 7 | Is `NSSpeechRecognitionUsageDescription` required for `SpeechAnalyzer`? | Third-party sources say yes; Apple's page does not say. A sixth iOS prompt at the start of a walk is a real cost | One hour on device |
| 8 | Android: can one FGS declare `location` and `microphone`, and how does a headset press reach a backgrounded app? | The mic FGS must be created on screen (§Android). 07 specifies the button for iOS only. Android ASR is already open (07 §Open questions) for the same unset device floor | After FG-13 (device floor) |
| 9 | Will Play approve background location for FlowGen? | Play lists "entertainment" and "convenience" as minimal benefits. Not a v1 blocker (internal build), but it decides the venue product's Android story | **Anton**, before any Play submission |
| 10 | What happens if the microphone is refused? | This doc proposes "chime and listen-only": T1 plays on tap, nothing is captured. Whether that is a product or a confusion is untested | Anton; observe at M6 |
| 11 | Should quiet mode still post N1? | 06 defines quiet mode as "disables earcons while leaving positioning and conversation intact" and says nothing about the visual record. This doc proposes yes | Anton |
| 12 | Is "Chimes left: N" on S4 helpful or a game? | Makes 06's budget legible; might invite spending | M6 observation |
| 13 | What ends a visit? | 05 `session` "closes on exit"; 05 bundle has `lease_expires_at`; doc 06's budget is "per visit". Perimeter exit, lease expiry and a button are all candidates, and in v1 (no venue, no QR) a session has no natural start either. This doc assumes v1 session = coarse-ring entry to exit | Anton; amend 05 |
| 14 | What may copy promise about where location goes? | 05 §Open questions (sync, `fix` storage) and the content of Tier 3 logs are both undecided. Every "stays on this phone" sentence here is conditional on them | Anton + counsel |
| 15 | Does the QR anchor survive an install? | 04 §Entry gate job 3 treats the scan as "a fix with σ ≈ 0." Scanned with the system camera by a user without the app, the first app fix may come minutes later, somewhere else. In-app scanning fixes it but needs a camera permission | Anton; amend 04 |
| 16 | How does the user talk to the **personal agent**? | 04 says it renders the map and owns the pool, but gives it no voice surface. The earbud tap is claimed only inside a bubble (07), so the personal agent would be on-screen only | Anton |
| 17 | Who writes the venue's entrance signage and the V1 landing copy? | First impression of the venue product; FlowGen or the venue | Anton |

---

## Sources

**In this repository**

- [README](../README.md) §Scope — BLE unused in v1; audio path; presence cue.
- [02 — Bubble attachment](02-bubble-attachment-spec.md) G1, G4, G5, §Gates, §Three modes,
  §Getting σ, §Open questions (earcon-to-attach distance).
- [03 — Technical stack](03-technical-stack.md) G5 (templated turns), §Thermal shapes the product,
  §Stack (pedometer, MapLibre).
- [04 — Venue sessions and identity](04-venue-sessions-and-identity.md) G1, G4, G5, §The entry
  gate, §One human, §No open chat, §Offline versus live, §Spec item by item.
- [05 — Data model and contracts](05-data-model-and-contracts.md) §Tables, §Contracts, §Agent
  bundle, §Open questions.
- [06 — Ambient presence and earcons](06-ambient-presence-and-earcons.md) G1–G5, §Summary,
  §The chime is a promise, §The silent switch, §What it should sound like, §Battery.
- [07 — Audio path and voice loop](07-audio-path-and-voice-loop.md) G4, G5, §Summary, §Recovery
  behaviour, §Where the button comes from, §Endpointing, §Preheat.
- [08 — Work tracking](08-work-tracking-and-agent-conventions.md) §What an agent may do — flag,
  do not resolve.
- [09 — v1 milestones](09-v1-milestones.md) G1, §What v1 deliberately leaves out, §Exit criteria,
  §The three ways v1 fails.

**Apple**

- [requestAlwaysAuthorization() — Provisional Always, the second prompt "when your app isn't
  running", one call only](https://developer.apple.com/documentation/corelocation/cllocationmanager/requestalwaysauthorization())
- [Requesting authorization to use location services — When In Use keeps running in the
  background while location is active; Always relaunches for region monitoring](https://developer.apple.com/documentation/corelocation/requesting-authorization-to-use-location-services)
- [Handling location updates in the background](https://developer.apple.com/documentation/corelocation/handling-location-updates-in-the-background)
- [Monitoring the user's proximity to geographic regions — 20-condition cap, relaunch](https://developer.apple.com/documentation/corelocation/monitoring-the-user-s-proximity-to-geographic-regions)
- [requestTemporaryFullAccuracyAuthorization(withPurposeKey:)](https://developer.apple.com/documentation/corelocation/cllocationmanager/requesttemporaryfullaccuracyauthorization(withpurposekey:))
- [Asking permission to use notifications — provisional delivery is quiet, not on the lock
  screen](https://developer.apple.com/documentation/usernotifications/asking-permission-to-use-notifications)
- [CMPedometer — `NSMotionUsageDescription`](https://developer.apple.com/documentation/coremotion/cmpedometer)
- [Human Interface Guidelines — Privacy: pre-alert screens, one "Continue" button, no cancel,
  never "Allow"](https://developer.apple.com/design/human-interface-guidelines/privacy)
- [App Store Review Guidelines — 2.5.4, 5.1.1(ii)–(iv), 5.1.2(i), 5.1.5](https://developer.apple.com/app-store/review/guidelines/)

**Android and Google Play**

- [Request background location — Android 11+ settings page, `getBackgroundPermissionOptionLabel`,
  decline option, approximate inherited](https://developer.android.com/develop/sensors-and-location/location/permissions/background)
- [Restrictions on starting a foreground service from the background — while-in-use
  permissions, microphone FGS must start while visible](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start)
- [Notification runtime permission — FGS notices go to Task Manager if denied](https://developer.android.com/develop/ui/views/notifications/notification-permission)
- [Create and monitor geofences](https://developer.android.com/develop/sensors-and-location/location/geofencing)
- [Foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types)
- [Android Developers Blog — privacy protections for physical activity (`ACTIVITY_RECOGNITION`)](https://android-developers.googleblog.com/2019/11/privacy-protections-for-physical.html)
- [Google Play — background location policy: prominent disclosure, significant vs minimal
  benefit](https://support.google.com/googleplay/android-developer/answer/9799150)

**Third-party, flagged as such**

- [Radar — approximate location in iOS 14 disables region monitoring](https://radar.com/blog/understanding-approximate-location-in-ios-14)
- [WWDC20 "What's new in location" notes — region APIs disabled under reduced accuracy](https://mackuba.eu/notes/wwdc20/whats-new-in-location)
- [SpeechAnalyzer vs SFSpeechRecognizer — shared speech-recognition permission](https://blakecrosley.com/blog/speech-framework-vs-sfspeechrecognizer)
- [Implementing advanced speech-to-text with SpeechAnalyzer — microphone plus speech recognition
  permission](https://www.createwithswift.com/implementing-advanced-speech-to-text-in-your-swiftui-app/)
