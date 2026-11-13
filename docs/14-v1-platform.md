# 14 — v1 Platform

## Motive

[03](03-technical-stack.md) chose **React Native + Expo, for both platforms**, in one table row.
[07](07-audio-path-and-voice-loop.md) then specified the whole audio path in iOS API names —
`AVAudioSession`, `MPRemoteCommandCenter.togglePlayPauseCommand`, `SpeechAnalyzer`,
`CMHeadphoneMotionManager` — and left Android ASR open. [06](06-ambient-presence-and-earcons.md)
left Android Doze open. [09](09-v1-milestones.md) made the Android device floor (`FG-13`) one of
M3's five undischarged assumptions. India, where FlowGen starts, is roughly **95% Android**.

Nothing in docs 01–09 says which platform v1 is built on. Nor does anything say whether React
Native can carry doc 07's audio session, or whether it becomes a thin JavaScript skin over
mostly native code. This document answers both questions with evidence and makes a
recommendation. **It does not decide anything.** Anton makes the call, and this document
feeds `FG-13` without deciding it.

The question looks like a market-share question, and that is the first thing to correct. Doc 09
defines v1 as **an internal build**. It is shown on our phone at M6, a stranger walks with our
phone, and App Store submission is out of scope. So market share cannot decide v1. Market
share decides **v1.1**, the first build anyone else installs. For v1 the question is narrower:
*which platform proves doc 09's sentence with the fewest unanswered questions between here and
M6?* Those two questions have different answers, so this document gives two recommendations.

Status: **recommendation, researched. Nothing measured, nothing decided.**

---

## Graphs

### G1 — India is an Android country, and the beachhead is less Android by an amount nobody has measured

```
  iOS share of Indian phones, by measure          1 block = 1%
                        ├────┼────┼────┼────┼────┼────┼────┤
                        0    5   10   15   20   25   30   35%

  usage, StatCounter     █████                                5.1%   Oct 2026
  ownership, online      ████████                             8.3%   91mobiles buyer survey 2026
    buyer survey
  shipments, units       █████████                            8.5–9% IDC Q2 2026 / Counterpoint 2025
  shipments, value       ████████████████████████████        28%    Counterpoint 2025

  beachhead user         ?????????????????                    not found — see below
  (urban, 18–40, at a
   bounded outdoor venue)
```

Every hard number puts iOS between 5% and 9% of devices. The value share of 28% shows who
buys iPhones: people paying ₹30,000 and up, and 75% of iPhone sales in Jan–Aug 2025 came from
metros (Croma). That describes the beachhead user better than the national average does. **No
source found breaks platform share down by age, or by city below state level.** A plausible
reading is that iOS reaches the low double digits among urban 18–40 smartphone users. That is
an inference, not a figure, and even at that level **roughly four in five people at a venue
carry Android.**

One trend helps Android. The memory-price shock of 2026 cut sub-₹15,000 shipments by **45%
year on year** in Q2 (Counterpoint), and the sub-$100 segment fell from 15.6% to 4.5% of the
market (IDC). The Indian market is moving upmarket quickly, which pushes the realistic Android
floor up whatever `FG-13` decides.

### G2 — What each platform still has open, surface by surface

Every surface that doc 06 and doc 07 depend on, with its status on each platform as of this
research. Nothing in this table has been run on hardware.

```
                                         iOS                   Android
                                         ───────────────────   ─────────────────────
  A2DP out + built-in mic (path B)       specified (07 G2)     likely the default · untested
  HFP for the utterance (path C)         specified · untested  documented · async · untested
  talk button, backgrounded              specified (07)        documented · untested
  START capture while backgrounded       ▓▓ OPEN ▓▓            ▓▓ OPEN ▓▓
  earcon with ducking                    specified (06)        standard (audio focus)
  wake from a terminated app             specified (06 G3)     needs native · Expo cannot
  1 Hz location for two hours            specified             ▓▓ OPEN ▓▓ OEM killers
  OS-supplied ASR                        SpeechTranscriber     ▓▓ OPEN ▓▓ FG-29, blocked on FG-13
  OS-supplied LLM                        Foundation Models     flagships only (Gemini Nano)
  head-tracked spatial voice             CMHeadphoneMotion…    not available to apps
  device floor                           iOS 26, hardware TBC  ▓▓ OPEN ▓▓ FG-13

  ▓▓ OPEN ▓▓ = no answer exists yet, and building on this platform would mean guessing one
```

Only one row is open on iOS, and it is open on Android as well (§Starting capture from the
background is restricted on both platforms). That row is a new finding: docs 06 and 07 never
raised it. Android has **five** open rows, and three of them trace back to the same unmade
decision.

### G3 — The critical path into M3, under each choice

```mermaid
flowchart TD
    subgraph iOS_first ["v1 on iOS"]
        A1["FG-10 TTS"] --> M3a["M3 · One turn"]
        A2["FG-11 mic outdoors"] --> M3a
        A3["FG-12 route switch"] --> M3a
        A4["FG-34 Voxora"] --> M3a
    end
    subgraph Android_in_v1 ["v1 includes Android"]
        B1["FG-10 · FG-11 · FG-12 · FG-34"] --> M3b["M3 · One turn"]
        B2["FG-13 device floor<br/>Anton, product call"] --> B3["FG-29 Android ASR<br/>evaluate at the floor"]
        B3 --> M3b
        B2 --> B4["Model fit, 03"] --> M3b
        B2 --> B5["Doze under OEM managers, 06"] --> M4b["M4 · The chime"]
    end
```

Under iOS-first, M3 waits on **four measurements and one conversation**. With Android in v1, it
waits on those **plus a product decision, then an engine evaluation that cannot start until
that decision is made**. `FG-29` is already labelled `state:blocked`. That is the cost of
Android in v1, and it falls on the most expensive milestone in the plan (09 G4).

### G4 — Where React Native ends and native begins

```mermaid
flowchart LR
    subgraph JS ["TypeScript, shared across platforms"]
        UI["UI, map, picker"]
        AC["attach-core · attach-state<br/>already built, about 3.5k lines"]
        EP["earcon selection policy<br/>06 selectEarcon"]
        SY["data, sync, telemetry"]
    end
    subgraph NAT ["Native, one implementation per platform"]
        VC["voice core<br/>session, route, button,<br/>capture, earcon playback,<br/>turn state machine 07 G5"]
        WK["wake<br/>region or geofence,<br/>foreground service"]
        ASR["ASR binding"]
    end
    AC -->|"containment, attach events"| VC
    EP -->|"play earcon"| VC
    VC -->|"turn events, transcripts"| UI
    WK -->|"fixes"| AC
    VC --> ASR
```

The boundary follows a single rule: **anything on the path from a button press to an open
microphone is native.** That path has latency budgets of 250 ms for the press acknowledgement
(07) and 200–300 ms for a route switch (07 G1). It also has to work while the app is in the
background, and it carries the platform rules described in §Detail. Everything above that
path is ordinary app code, and React Native is good at it. That includes the containment maths
already written in TypeScript.

---

## Summary

### Recommendation — for Anton to accept, amend or reject

| | Recommendation | Main reason | What it costs |
| --- | --- | --- | --- |
| **v1** (M0–M6, internal) | **iOS only.** React Native + Expo shell, with one **native Swift voice-core module** | Removes `FG-13` and `FG-29` from M3's critical path. iOS has one open surface in G2 and Android has five | v1 proves the sentence on the minority platform, and an Android-specific failure would surface late. Mitigated by the spike below |
| **Alongside M3** | **An Android feasibility spike.** A throwaway Kotlin probe on any Android phone: geofence wake → foreground service → media button → microphone open, with the screen dark | The cheapest kill test for the Android build. It applies doc 09's cheapest-kill-first rule to the platform question | Two to three days on the field/device track. Uses no FlowGen code |
| **v1.1** (first external users) | **Add Android**, as a Kotlin voice core behind the same TypeScript interface. `FG-13` decided before v1.1 starts, and `FG-29` built at that floor | About four in five people at a venue carry Android (G1). An iOS-only v1.1 is a demo, not a launch | A second native implementation of the hardest code in the project |
| **Not recommended** | Both platforms in v1 | Doubles the native voice core before either copy is proven, and puts a product decision on M3's path | — |
| **Not recommended** | Android only in v1 | It is the honest alternative and is argued in §Detail. It loses on ASR and on the number of open rows, not on reach | — |

### Doc 07 and doc 06, translated — the Android equivalent of every iOS API

| Surface | iOS (as specified) | Android equivalent | Android evidence | React Native / Expo coverage |
| --- | --- | --- | --- | --- |
| Output and capture device | `.playAndRecord` + `.allowBluetoothA2DP`, **without** `.allowBluetooth` | Media output stays on A2DP. `AudioRecord` takes the built-in mic unless a communication device is set | Platform default. Untested on Indian OEM builds | **expo-audio does not expose Bluetooth category options or session mode** → native |
| HFP for the utterance (path C) | Add HFP per turn | `AudioManager.setCommunicationDevice` (API 31+), **wait until SCO is active**, then `AudioRecord.setPreferredDevice` | Async call. Starting capture before the link is up falls back to the built-in mic silently (reported) | None → native |
| Talk button | `MPRemoteCommandCenter.togglePlayPauseCommand`, `audio` mode, Now Playing | `MediaSession.Callback.onMediaButtonEvent`. On 8.0+, buttons go to **the last app whose session played audio locally** | Documented. **Playing the earcon through our own session is what makes us the target** — the Android version of claiming Now Playing | react-native-track-player and expo-audio lock-screen controls are shaped around a playback queue, and expo-audio requires `doNotMix` → native |
| Start capture while backgrounded | Restricted — see §Detail | Microphone is a *while-in-use* permission. A `microphone` foreground service must be created while an activity is visible | Documented (Android 14+). Media-button presses are **not** on the exemption list | Native, on both platforms |
| Earcon | `.playback` + `.duckOthers` (06) | `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`, plus a `mediaPlayback` foreground service for background playback | Standard | expo-audio partly, but it must share a session with the voice core → native |
| Wake from terminated | Region monitoring relaunches the app (06 G3) | Geofencing API. Latency **up to ~2 min** (06 G2). A geofence event exempts a foreground-service start; a `location` service with `ACCESS_BACKGROUND_LOCATION` may read location | **expo-location: "a terminated app will not automatically restart"** on Android → native, or Transistor's SDK (paid licence for release builds) | iOS: expo-location. Android: native |
| Two-hour 1 Hz location | `location` background mode | `location` foreground service. App Standby exempts foreground services; **OEM battery managers do not respect that exemption** | Open — 06's Doze question, now an OEM question | Native on Android |
| ASR | `SpeechAnalyzer` / `SpeechTranscriber` (iOS 26, hardware floor, `DictationTranscriber` for older devices) | `createOnDeviceSpeechRecognizer` (API 31+, language pack download, some OEM ROMs strip it), ML Kit GenAI Speech (**alpha**; Advanced mode on Pixel 10 only), whisper.cpp, Gemma 3n audio | `FG-29`, blocked on `FG-13` | iOS: `@react-native-ai/apple` (experimental). Android: none chosen |
| LLM, OS-supplied | Foundation Models — Apple Intelligence devices only | Gemini Nano via AICore — flagship lists only | Effectively the bundled-Gemma tier on the Indian floor | `@react-native-ai/apple` on iOS |
| Head-tracked voice | `CMHeadphoneMotionManager` | **None for apps.** `Spatializer` reports only whether a head tracker exists. The pose drives the platform spatializer and is not exposed to apps | Unavailable for this purpose, as far as this research found | — |

### What each platform blocks

| | iOS | Android |
| --- | --- | --- |
| Blocks M3 | Nothing beyond the four M0 gates it shares with Android | `FG-13` → `FG-29`, plus model fit |
| Blocks M4 | Background capture start (shared) | Background capture start (shared), OEM process killing, Expo's missing Android relaunch |
| Blocks the exclusive tiers | Nothing | AirPods head tracking has no Android equivalent. The Ray-Ban toolkit covers both platforms (04) |
| Blocks India-first | Apple Intelligence lists **English only**, with no Hindi and no regional variant. `SpeechTranscriber` support for `en-IN` and `hi-IN` is unverified | Reach is fine, but Hindi ASR on-device means a bundled or downloaded model |
| Blocks distribution after v1 | `togglePlayPause` App Store review risk (07) | Play policy on battery-optimisation exemptions. Any request needs a justified core-function case |

---

## Detail

### Why iOS first, stated as a case with its strongest objection

**The case.** Doc 09 says v1 exists to prove that *a person walking outdoors, phone in a
pocket, discovers an agent they cannot see, and has a conversation with it*. Proving that is a
feasibility question, and a feasibility question should be asked first on the platform where
fewer things are unknown. G2 counts them: iOS has one open surface, and Android has five.
Building v1 on Android means waiting for `FG-13`, then for `FG-29`, and only then starting the
code that M3 is about. Building on iOS means M3 waits only on the measurements M0 is already
taking. Doc 09 says M3 is where five assumptions fall due at once. This choice removes two of
them by scope, without deciding them.

**The objection, at full strength.** The users are on Android. The failure modes that would
actually kill FlowGen in India are Android's: OEM battery managers killing a two-hour walk, no
OS speech model, and Bluetooth stacks that vary by vendor. Proving the sentence on an iPhone
could prove something that does not transfer. Doc 09's own rule is cheapest kill first, and on
that rule the Android unknowns are the ones to test early.

**The answer to it.** The objection is right about *what* to test early and wrong about *how*.
Building the whole of v1 on Android is not the cheap way to test Android's kill conditions. A
throwaway probe is. It is two to three days of Kotlin with no FlowGen code, and it answers the
one question that decides whether v1.1 is a port or a redesign: **can a dark-screen Android
phone, woken by a geofence, take an earbud press and open the microphone?** That is the
§Recommendation spike, and it fits the existing parallel structure of doc 09 G5. There is also
an asymmetry. If the sentence fails on iOS, the better-documented platform for this use, it
fails everywhere. If it passes, the spike shows how far Android is from it.

### Starting capture from the background is restricted on both platforms

Doc 07 specifies how the button press *arrives* in the background. It does not say whether the
app may then *open the microphone* from the background. On both platforms that is a separate
permission, and neither document mentions it.

- **iOS.** Developer forum reports since iOS 12.4 show capture that *starts* while the app is
  backgrounded failing with `cannotStartRecording`, and a log line stating the app *"is in the
  background and doesn't have the entitlement to start recording in the background."* Capture
  that started in the foreground continues. The sanctioned route for "headset button starts a
  transmission from the background" is Apple's **PushToTalk framework** (iOS 16+), which maps
  accessory button events to begin and end transmission. Its background behaviour is reported
  as inconsistent across versions, and it carries a system UI and a product framing ("channel")
  that FlowGen would have to fit.
- **Android.** The microphone is a *while-in-use* permission. From Android 14, a foreground
  service of type `microphone` must be **created while an activity is visible**, and the
  exemption list does not include a media-button press. The workable shape is to start one
  foreground service with `location | microphone | mediaPlayback` types **when the user starts
  the walk in the foreground**, and keep it running for the visit.

The Android shape has a consequence for scope. **A walk has to begin with a foreground action.**
Doc 04 already has one, the QR scan at the venue entrance, and doc 09 cut it from v1. Doc 06's
coarse-ring wake for an app that is *not running* can still deliver a chime and location on
Android. It cannot deliver a conversation without the user taking the phone out once.

This is the real gate for **M4** ("a tap starts the conversation", app not foregrounded), and it
applies to v1 whichever platform is chosen. It is cheap: about an hour with a Swift probe on an
iPhone. It belongs in M0's spirit and should run before M3 code is written around an assumption.

### Claiming the button conflicts with ducking — a doc 06 and doc 07 tension

Doc 06 configures the session as `.playback` + `.mixWithOthers` + `.duckOthers`, so the earcon
ducks the user's music rather than stopping it. Doc 07 needs FlowGen to be the **Now Playing**
app to receive `togglePlayPause`. Third-party integration guides consistently report that **a
session with `.mixWithOthers` is not eligible to become Now Playing**. expo-audio's docs say
the same about their own lock-screen controls, which require `doNotMix`. These are not Apple
documentation, so the claim is unverified. If it holds, the session options have to change at
the `Idle → Armed` transition of 07 G5. Doc 07 already says the button should be claimed
narrowly at that point, so the design survives, but the session is no longer "configured once,
at app start, and left configured" as doc 06 states. The Android analogue: the button goes to
the last session that *played audio*, so while the user's music keeps playing under a duck, the
music app may still be the target. Both are device tests and are listed in §Open questions.

### React Native versus native, for the audio, location and background parts specifically

The question in the ticket is whether RN "can carry doc 07's audio session without becoming
mostly native modules". The honest answer has two parts:

1. **For the audio, location and background parts, it becomes native modules.** It does so on
   any cross-platform framework, and it would be all native in a fully native app anyway. No
   existing RN library can express doc 07's configuration:
   - expo-audio's `AudioMode` has seven fields and **none** of them is a Bluetooth option or a
     session mode. Doc 07 G2's entire resolution is the difference between `.allowBluetoothA2DP`
     and `.allowBluetooth`, so a library that does not expose that choice makes it for you,
     somewhere you cannot see. That is exactly how doc 04's contradiction arose.
   - expo-audio's lock-screen controls require `doNotMix`, which conflicts with doc 06's ducking.
   - react-native-track-player models a playback queue. Its remote events assume the button
     means "play the next thing", not "open the microphone".
   - expo-location will not relaunch a terminated Android app on a geofence event, which is
     doc 06 G3's whole wake mechanism.
   - The Transistor background-geolocation SDK fills that gap but needs a paid licence for
     Android release builds.
   - `@react-native-ai/apple` binds `SpeechAnalyzer` and Foundation Models, but is marked
     experimental.

2. **Everything else stays in React Native, and that part is larger.** UI, the map, the picker,
   data and sync are ordinary app code. Above all, **`attach-core` and `attach-state` are
   already written in TypeScript**: about 3.5k lines including tests, with the containment
   maths specified in doc 02 and exercised by M1. A fully native Swift v1 would mean porting
   them or embedding a JavaScript runtime to run them, and then porting them again to Kotlin for
   v1.1. React Native runs them unchanged on both platforms.

So the recommendation keeps doc 03's choice and changes what it means. **React Native is the
shell, and there is one native voice core per platform**, written with the Expo Modules API in
Swift and later Kotlin, in an Expo development build. Expo Go cannot load custom native code.
The voice core owns doc 07 G5's turn state machine, not just its API calls. This is the
deliberate part. If the state machine lived in JavaScript, every transition from button press
to open microphone would depend on the JS thread being scheduled promptly while the app is
backgrounded, which this research did not verify. The native core sends coarse events to
JavaScript (`armed`, `capturing`, `transcript`, `speaking`, `routeLost`) and receives coarse
commands (`arm(agentId)`, `playEarcon()`, `release()`).

**Rough cost of the native layer, from scope and not measured:** three modules on iOS (voice
core, ASR binding, thermal probe) and four on Android (the same three plus wake). The voice
core is the largest and is most of M3's real work on either framework. React Native adds a
development-build and config-plugin layer on top. It does not add the native work, which exists
either way.

### What changes for India-first, whichever platform

- **Language.** Apple's Apple Intelligence page lists "English" with no regional variant, and
  no Hindi. The OS-supplied LLM tier in 03 G6 is therefore English-only in India.
  `SpeechTranscriber`'s locale list is a runtime query, and no source confirms `en-IN` or
  `hi-IN`. If Hindi or code-switched Hinglish is a v1.1 requirement, **both** platforms need a
  bundled or downloaded speech model, and doc 07's "solved on iOS" becomes "solved on iOS, in
  English".
- **The Apple Intelligence install base is small.** Apple does not publish it. Eligible phones
  are the iPhone 15 Pro and Pro Max, iPhone 16 and later, and iPhone Air. India's best seller in
  2025 was the iPhone 16, which is eligible (about 6.2M units), but the iPhone 15, which is not,
  was fifth (about 3.3M by November). iOS 26 and 27 together are about 70% of Indian iOS usage.
  On those proxies, Foundation-Models-capable phones are **a fraction of the 5% iOS slice,
  probably 2–3% of Indian smartphone users**. This is an estimate. It matters only if Voxora
  does not own the LLM (`FG-34`).
- **The Android model tier is the bundled one.** Gemini Nano device lists are flagship models,
  and ML Kit's speech Advanced mode runs only on the Pixel 10. At the Indian floor, the
  "system-provided model" branch of doc 03 G6 is effectively empty, and Android uses the bundled
  Gemma 3n tier. This is input to `FG-13`, not a decision on it.

### Effect on milestones M3 and M4

Under the v1 recommendation, doc 09 G4's ledger would change as follows. **Proposed only — doc
09 is not edited here.**

```
  MILESTONE   ASSUMPTION                                   TODAY              PROPOSED
  ─────────   ───────────────────────────────────────────  ─────────────────  ─────────────────────
  M3          a reply can be synthesised in time           M0 · FG-10         unchanged
              one consumer mic can hear you outdoors       M0 · FG-11         unchanged, on iPhone
              the route switch is not audible              M0 · FG-12         unchanged, on iPhone
              Voxora runs where doc 03 assumes             M0 · FG-34         unchanged
              an Android device target exists              M0 · FG-13         moves to v1.1 gate
  M3 build    Android ASR                                  FG-29, ms:3        moves to v1.1
  M4          M3's audio session survives a second sound   M3 exit            unchanged
              capture can START from the background        (not listed)       NEW · device test
              Doze does not end the walk                   06 OQ, via FG-13   moves to v1.1
  v1.1        Android parity of M3–M4                      (no milestone)     NEW · gated by FG-13,
                                                                              FG-29, the spike
  ─────────   ───────────────────────────────────────────  ─────────────────  ─────────────────────
```

**M3** gets shorter on the critical path, because it loses a product decision and an engine
evaluation. It gets slightly longer in build effort, because it gains Expo development-build
setup and the first native module. Neither change moves its exit criterion: *press the earbud
button, speak, hear a reply*, on an iPhone.

**M4** loses Doze and gains the background-capture question. That question is a better fit,
since it is the M4 exit criterion stated as a platform rule. M4's demo is unchanged.

**M0** goes from six gates to five *for v1*, and `FG-13` becomes the gate for v1.1. This is
the single most consequential change proposed here. Doc 09 placed `FG-13` in M0 on purpose,
and only Anton can move it.

Board changes this would imply, **none of them applied**:

1. A `kind:measure` ticket for the background-capture probe (iOS), `ms:0` or `ms:4`.
2. A `kind:measure` ticket for the Android feasibility spike, `needs:device`, no `ms:` label.
3. A `kind:build` ticket for Expo development-build scaffolding and the voice-core module
   skeleton, `ms:3`, `doc:14`.
4. If v1.1 is accepted as a milestone, the `ms:` label in doc 08 gains a value, and `FG-13` and
   `FG-29` are relabelled.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| **v1 on iOS only, on both, or on Android only?** | This document recommends iOS-only for v1 and Android in v1.1. The recommendation rests on doc 09's framing of v1 as an internal build. If v1 is actually meant to be shown to venues or users on their own phones, the answer flips toward Android | **Anton** |
| **Does `FG-13` stay an M0 gate, or become the v1.1 gate?** | Doc 09 put it in M0 deliberately. Moving it removes a product decision from M3's path but leaves Android unproven for longer. The spike is the proposed mitigation | **Anton** |
| What is the iOS share among the actual beachhead user? | G1 rests on national data and one online survey. No source breaks share down by age or city. The answer decides how urgent v1.1 is, not what v1 is | Measure: ask a pilot venue, or count at one event |
| Can an iPhone start capture from the background when the earbud is pressed, without PushToTalk? | Not addressed by docs 06 or 07. Forum evidence says no. It is M4's exit criterion stated as a platform rule | **Device test**, about an hour, Swift probe |
| Is PushToTalk an acceptable route if the answer above is no? | It is the sanctioned path for exactly this, but it brings system UI, a "channel" framing, and reported background inconsistencies | Megh-agent investigates, Anton decides |
| On Android, does a foreground service started at walk start keep the microphone usable, and does the earbud press reach it while music is ducked? | The core of the Android spike. Documented in pieces, never tested together, and OEM behaviour varies | **Android spike**, two to three days |
| Does `.mixWithOthers` stop FlowGen becoming Now Playing? | If so, doc 06's "configured once" session and doc 07's button claim need a session change at `Armed`. The only evidence is third-party guides and expo-audio's `doNotMix` requirement | **Device test**, same session as 06's earcon test |
| Does `SpeechTranscriber` support `en-IN` and `hi-IN`, and what hardware does it need? | Supported locales are a runtime query. An Apple forum answer mentions a hardware floor, with `DictationTranscriber` for older devices | One hour on device: print `supportedLocales` |
| Is Hindi or Hinglish a v1.1 requirement? | If yes, iOS loses its main advantage (no ASR model to ship), and both platforms need a bundled speech model | **Anton**, product |
| What iPhone and Android hardware does the team actually have, and is an Apple Developer account in place? | v1 on iOS needs an iPhone on iOS 26 or later, plus a Mac, which megh-agent's environment is. The spike needs any Android 12+ phone. The doc 09 M6 stranger walks with our phone | Anton and Megh |
| **Contradiction:** README §Scope and doc 03 §Stack say "React Native + Expo" for both platforms | This document keeps React Native + Expo but proposes v1 on iOS only, with a native voice core. The README and doc 03 would need amending if accepted | Anton accepts, then a `DOC` ticket |
| **Contradiction:** doc 09 G4 lists "an Android device target exists" as an M3 assumption, and `FG-29` carries `ms:3` | Inconsistent with an iOS-only v1 | Follows the first question |
| **Contradiction:** doc 07 says the media remote is "the only public route to a headset button press" | Apple's PushToTalk framework (iOS 16+) also maps accessory button events to begin and end transmission | `DOC` ticket against 07 |
| **Contradiction:** doc 06 G3 relies on region monitoring relaunching a terminated app | True on iOS. On Android with expo-location, a terminated app is **not** restarted by geofence events, so G3 needs native code there | `DOC` ticket against 06, at v1.1 |
| **Gap:** doc 07's AirPods tier has no Android equivalent | `Spatializer` does not expose head pose to apps. The exclusive tier is iOS-only by platform, not by choice | Note in 07 at v1.1 |

---

## Sources

**India market**

- [StatCounter — mobile OS market share, India](https://gs.statcounter.com/os-market-share/mobile/india) — Android 94.84%, iOS 5.1%, Oct 2026
- [StatCounter — iOS version share, India](https://gs.statcounter.com/ios-version-market-share/mobile/india) — iOS 26.x ≈ 45%, iOS 27 ≈ 25%, Oct 2026
- [StatCounter — Android version share, India](https://gs.statcounter.com/android-version-market-share/mobile-tablet/india) — Android 13+ ≈ 79%, Oct 2026
- [TechCrunch — Apple iPhone's best year in India, Counterpoint 2025: ~14M units, 9%](https://techcrunch.com/2026/01/23/apple-iphone-just-had-its-best-year-in-india-as-the-smartphone-market-stays-broadly-flat)
- [9to5Mac — Apple expands iPhone share in India as shipments flatten](https://9to5mac.com/2026/01/26/apple-expands-iphone-share-in-india-as-overall-smartphone-market-shipments-flatten/)
- [Counterpoint — premiumisation in 2025, Apple's highest value share](https://counterpointresearch.com/en/insights/Premiumization-Gains-Strength-in-India-Smartphone-Market-in-2025-Apple-Records-its-Highest-Ever-Value-Share)
- [Storyboard18 — Apple's India value share 23% → 28%](https://www.storyboard18.com/brand-marketing/apples-india-value-share-rises-from-23-to-28-on-iphone-16-boost-88677.htm)
- [Business Standard — Apple's record Q3 2025 India share, IDC 10.4%](https://www.business-standard.com/companies/news/apple-india-market-share-record-q3-2025-iphone-shipments-125112000857_1.html)
- [Digit — India Q2 2026 −11.1%, Apple 8.5%, iPhone 17 most shipped (IDC)](https://www.digit.in/news/mobile-phones/indias-smartphone-market-falls-111-pct-in-q2-2026-iphone-17-remains-the-most-shipped-unit-in-the-country.html)
- [TechCrunch — memory crunch: sub-₹15,000 shipments −45% in Q2 2026 (Counterpoint)](https://techcrunch.com/2026/07/17/ai-driven-memory-crunch-jolts-indias-smartphone-market/)
- [Business Today — iPhone 16 India's highest-selling phone of 2025](https://www.businesstoday.in/technology/news/story/iphone-16-is-indias-highest-selling-smartphone-of-2025-report-508434-2025-12-29)
- [DT Next — iPhone 16 ~6.5M units; iPhone 15 ~3.3M by November](https://www.dtnext.in/news/business/apples-iphone-16-becomes-indias-highest-selling-phone-in-2025-65-million-units-sold)
- [India TV — Croma: 75% of iPhone sales from metros, Jan–Aug 2025](https://www.indiatvnews.com/technology/news/25-of-iphone-buyers-opt-for-emi-75-of-sales-come-from-metro-cities-report-2025-09-10-1007615)
- [91mobiles — Smartphone Buyer Insights Survey 2026: Apple ownership 4.6% → 8.3%](https://www.91mobiles.com/hub/91mobiles-smartphone-buyer-insights-survey-2026-summary/)
- [Storyboard18 — Apple's installed base in India at a record, figure undisclosed](https://storyboard18.com/brand-marketing/india-central-to-apples-global-growth-story-hits-record-high-as-iphone-demand-soars-83483.htm)

**iOS**

- [Apple — Apple Intelligence: eligible iPhones, languages, regions](https://support.apple.com/121115)
- [MacRumors — English (India) added to Apple Intelligence plans](https://www.macrumors.com/2024/09/18/apple-intelligence-even-more-countries-next-year/)
- [Apple — SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber)
- [Apple — DictationTranscriber](https://developer.apple.com/documentation/speech/dictationtranscriber)
- [Apple forums — SpeechTranscriber hardware requirements, DictationTranscriber for older devices](https://developer.apple.com/forums/thread/801197)
- [Apple forums — SpeechTranscriber supported devices](https://developer.apple.com/forums/thread/807739)
- [Apple forums — `cannotStartRecording` when starting capture in the background](https://developer.apple.com/forums/thread/120038)
- [Apple forums — cannot start recording when the app is in the background](https://developer.apple.com/forums/thread/674632)
- [Apple — PushToTalk `requestBeginTransmitting(channelUUID:)`](https://developer.apple.com/documentation/pushtotalk/ptchannelmanager/requestbegintransmitting(channeluuid:))
- [Apple — PTChannelManager](https://developer.apple.com/documentation/pushtotalk/ptchannelmanager)
- [Apple forums — PushToTalk from the background via an accessory](https://developer.apple.com/forums/thread/804205)
- [Apple forums — PushToTalk: AVRCP Play routes to Music instead of transmitting](https://developer.apple.com/forums/thread/850343)
- [Axiom — Now Playing integration: `.mixWithOthers` makes an app ineligible (third-party)](https://charleswiltgen.github.io/Axiom/skills/integration/now-playing.html)
- [Apple forums — MPRemoteCommandCenter controls not showing](https://developer.apple.com/forums/thread/690354)

**Android**

- [Android — Responding to media buttons: 8.0+ routes to the last session that played audio](https://developer.android.com/media/legacy/media-buttons)
- [Android — Background playback with a MediaSessionService](https://developer.android.com/media/media3/session/background-playback)
- [Android — Restrictions on starting a foreground service from the background, and while-in-use permissions](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start)
- [Android — Foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types)
- [Android — Optimize for Doze and App Standby](https://developer.android.com/training/monitoring-device-state/doze-standby)
- [Android — Bluetooth audio recording with `setPreferredDevice`](https://developer.android.com/develop/connectivity/bluetooth/ble-audio/audio-recording)
- [Bug write-up — `setCommunicationDevice` returns before SCO is active; capture falls back to the phone mic](https://encache.pages.dev/bugs/2026-04-18-glasses-audio-records-from-phone-mic-android/)
- [Android — SpeechRecognizer, `createOnDeviceSpeechRecognizer`](https://developer.android.com/reference/android/speech/SpeechRecognizer)
- [Android on-device speech recognition, API 31 to Android 16 (developer blog)](https://xckevin.github.io/en/blog/android-on-device-speech-recognition/)
- [HackerNoon — Android on-device recognition with Hindi–English code-switching](https://hackernoon.com/testing-androids-on-device-speech-recognition-with-hindi-english-code-switching)
- [Google — ML Kit GenAI Speech Recognition API (alpha; Advanced mode on Pixel 10)](https://developers.google.com/ml-kit/genai/speech-recognition/android)
- [Google — ML Kit GenAI APIs overview and device support](https://developers.google.com/ml-kit/genai)
- [Android — Spatializer API](https://developer.android.com/reference/android/media/Spatializer)
- [AOSP — Spatial audio and head tracking](https://source.android.com/docs/core/audio/spatial)
- [dontkillmyapp — Vivo](https://dontkillmyapp.com/vivo)
- [Gigazine — 14 manufacturers that close background apps](https://gigazine.net/gsc_news/en/20231210-dont-kill-my-app)

**React Native and Expo**

- [Expo — expo-audio reference (SDK 58): `AudioMode` fields, lock-screen controls require `doNotMix`, Android 3-minute limit](https://docs.expo.dev/versions/latest/sdk/audio.md)
- [Expo — expo-location reference: background limits, Android terminated apps not restarted](https://docs.expo.dev/versions/v57.0.0/sdk/location.md)
- [Expo — building a resilient activity tracker](https://expo.dev/blog/how-to-build-a-resilient-activity-tracker-with-expo)
- [react-native-track-player — playback service and remote events](https://rntp.dev/docs/basics/playback-service)
- [react-native-track-player — changelog: `Remote*` events deprecated](https://www.rntp.dev/changelog)
- [Transistor — react-native-background-geolocation: licence required for Android release builds](https://github.com/transistorsoft/react-native-background-geolocation)
- [Callstack — on-device Apple LLM support comes to React Native](https://callstack.com/blog/on-device-apple-llm-support-comes-to-react-native)
- [Callstack — on-device transcription with Apple SpeechAnalyzer (`@react-native-ai/apple`)](https://www.callstack.com/blog/on-device-speech-transcription-with-apple-speechanalyzer)
- [AI SDK — React Native Apple provider: iOS 26+](https://ai-sdk.dev/providers/community-providers/react-native-apple)
- [Expo Modules API skill — Swift and Kotlin module DSL, config plugins](https://skills.sh/expo/skills/expo-module)

**Internal**

- Jira `FG-44` (this ticket), `FG-13`, `FG-29`, read 2026-11-14.
- [03 §Stack](03-technical-stack.md), [06 G2–G4](06-ambient-presence-and-earcons.md),
  [07 G2, G5, §Where the button actually comes from](07-audio-path-and-voice-loop.md),
  [09 G4, G5, §What v1 deliberately leaves out](09-v1-milestones.md),
  [04 §The earpiece](04-venue-sessions-and-identity.md).
