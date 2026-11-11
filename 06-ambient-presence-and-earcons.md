# 06 — Ambient Presence and Earcons

## Motive

Nobody holds their phone for a whole walk. The screen is dark, the phone is in a pocket, the
earpiece is in. If presence is only visible on screen, the user discovers agents by accident
or not at all, and every bubble we place is wasted.

So: **when the user enters an agent's bubble, a soft sound tells them something is there.**
No screen, no interaction required. Like a macOS notification chime — a cue, not a demand.

This document specifies that cue. It turns out to be three separable problems that have
almost nothing to do with each other:

1. **When** does it fire? Not the same test as attachment.
2. **How** does the sound reach the ear? Not the mechanism you would reach for first.
3. **How often** may it fire before the user stops hearing it? This is the one that kills the
   feature if it is got wrong.

Status: **specified and phase-1 implementable.** One delivery-path assumption needs a device
test before phase 2 — flagged in Open questions.

> **This closes a thread running through all five earlier documents.** [01](01-viability-constraints.md)
> G3 said web forces a lit screen and "loses phone-in-pocket magic". [03](03-technical-stack.md)
> went native, which restored background location. [04](04-venue-sessions-and-identity.md) made
> earpiece-plus-dark-screen the primary interaction. None of them said *how the user would ever
> know an agent was there.* The earcon is that mechanism. It is the thing that makes the dark
> screen work rather than merely permitted.

---

## Graphs

### G1 — The earcon is the other half of doc 02's confidence test

[02](02-bubble-attachment-spec.md) already computes `containment(d, R, σ)` — the probability the
user is actually inside the bubble, given that their position is a distribution and not a point.
Attachment fires at high confidence. The earcon fires at *low* confidence, on the same number.

```
   P(user is inside the bubble)   —   doc 02 containment(d, R, sigma)

   0.0                   0.35                         0.90          1.0
    ├─────────────────────┼────────────────────────────┼─────────────┤
    │       silent        │          earcon            │   attach    │
    │                     │  "something is near you"   │ conversation
    └─────────────────────┴────────────────────────────┴─────────────┘
                          ▲                            ▲
                    no dwell gate                 2.5 s dwell
                    no speed gate                 speed < 1.0 m/s
```

This is the whole trigger design. The earcon adds **no new positioning maths** — it reuses doc
02's function with a lower threshold and both behavioural gates removed.

Removing the gates is the point. Doc 02's dwell and speed gates exist to stop a passer-by being
dragged into a conversation they did not ask for. The earcon is for exactly that passer-by: it
must fire *while they are still walking*, or it fires after they have left.

### G2 — The operating system's geofence fires far too late to be the trigger

The obvious implementation is an OS geofence per agent. Measure what that actually costs in
metres, at a 1.4 m/s walking pace.

```
  Distance the user walks before the trigger fires, at 1.4 m/s
  1 block = 10 m
                  ├────┼────┼────┼────┼────┼────┼────┼────┼────┤
                  0   20   40   60   80  100  120  140  160  180 m

  app's own loop  ▏                                             1.4 m   at 1 Hz
  iOS region      ███                                          ≥28 m    20 s dwell, minimum
  Android fence   ████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░   up to 168 m   "usually <2 min"

  typical bubble  ▓▓  16 m diameter   (R = 8 m, doc 02 worked example)
```

The bubble is **16 metres across.** iOS region monitoring requires a boundary cross, a minimum
distance, *and* a 20-second dwell before it will emit an event — by which point the walker is
28 m past the entry point and out the other side. Android's documentation is blunter: alerts
are not continuous polling, "usually the latency is less than 2 minutes," and raising
`setNotificationResponsiveness` to save battery makes it worse on purpose.

**Conclusion: an OS geofence cannot decide when to chime.** It is a *wake* mechanism, not a
trigger. This is not a tuning problem; the dwell requirement is the opposite of what the feature
needs.

### G3 — Two stages: the OS wakes us, we decide

```mermaid
flowchart TD
    A["App terminated or suspended"] --> B["Coarse ring, 500 m, one per agent cluster"]
    B -- "OS region entry" --> C["App relaunched in background"]
    C --> D["Start continuous location at 1 Hz"]
    D --> E["Own containment maths per nearby agent"]
    E -- "p >= 0.35 and suppression allows" --> F["Earcon through the active audio route"]
    F --> G["Silent notification posted as the visual record"]
    E -- "p >= 0.90, dwell, slow" --> H["Attach - doc 02 takes over"]
    D -- "coarse ring exited" --> I["Stop continuous location, back to A"]
```

Two consequences fall out of this that are worth more than the architecture itself.

**The iOS 20-region cap stops mattering.** The app is limited to 20 monitored regions — a shared
system resource, not a per-app allowance that grows. One region per *agent* exhausts that at the
twenty-first agent. One region per *cluster* — a venue, a park, a street — costs one slot for
dozens of agents, because inside the ring we are running our own loop anyway.

**It must be region monitoring specifically, not `startUpdatingLocation`.** Region monitoring
relaunches a terminated app; standard location updates do not survive a user force-quit. The
coarse ring is the only part of this that works when the app is not running, so it has to be
the mechanism that survives.

### G4 — The notification sound is the wrong delivery channel

The reflex is `UNNotificationSound`. It fails on the exact configuration this feature exists
for: pocket, dark screen, earpiece in.

```mermaid
flowchart TD
    A["Chime must reach the ear"] --> B{"Delivery channel"}
    B -- "UNNotificationSound" --> C["Routing to Bluetooth is reported inconsistent"]
    C --> D["On HFP accessories tones go to the built-in speaker"]
    D --> E["Sound comes from a pocket, not the ear"]
    B -- "UNNotificationSound" --> F["Focus modes and the ringer switch suppress it"]
    B -- "UNNotificationSound" --> G["No control over timing or level"]
    B -- "Own audio session" --> H["Playback category, mixWithOthers plus duckOthers"]
    H --> I["Follows the active output route - the earpiece"]
    I --> J["Ducks the user's music instead of stopping it"]
    J --> K["Chosen"]
    K --> L["Notification still posted, with sound nil, as the visual record"]
```

The split is the answer: **the notification carries the pixels, the audio session carries the
sound.** They are two different jobs and we were about to ask one API to do both.

A second reason the split is right: a chime the user cannot later explain is noise. If they
reach for the phone thirty seconds later, something must be on the lock screen saying what
made the sound. And if they have walked out of range by then, that notification has become a
lie and must be withdrawn — see §The chime is a promise.

### G5 — Habituation, not latency, is what kills this feature

A signal that repeats without consequence gets filtered out. The alarm literature is unanimous
and it is the dominant risk here, because a venue has dozens of agents and a visit lasts an hour.

```
  Chimes heard in one 45-minute visit across 30 placed agents
  modelled, not measured — the ordering is the claim, not the numbers

  no suppression            ████████████████████   ~20   user learns to ignore all of them
  + doc 02's 20 s cooldown  ██████████████████     ~18   barely helps; bubbles are far apart
  + already-greeted         ████████                ~8   never re-announce a known agent
  + per-visit budget of 5   █████                    5   scarcity restores meaning
  + ignore-decay            ███                      3   stop pitching what was declined twice
```

The 20-second cooldown inherited from doc 02 does almost nothing, and that is the instructive
part: a cooldown is a defence against *one* agent firing repeatedly, and the actual problem is
*thirty* agents firing once each. The suppression policy has to be stateful per agent and
budgeted per session, not merely rate-limited.

---

## Summary

### Trigger and delivery

| Decision | Choice | Why |
| --- | --- | --- |
| Trigger test | `containment(d, R, σ) ≥ 0.35`, no dwell, no speed gate | Same function as doc 02 at a lower threshold — G1. The passer-by is the user this is for |
| Trigger owner | The app's own 1 Hz loop | OS geofence is 28–168 m late at walking pace — G2 |
| Wake mechanism | **Region monitoring** on a 500 m ring per *cluster* | Survives force-quit; one region slot serves dozens of agents — G3 |
| Region budget | 1 per cluster, nearest-N re-registered dynamically | iOS caps 20 regions per app as a shared system resource; Android caps 100 |
| Sound delivery | App's own `AVAudioSession`, `.playback` + `.mixWithOthers` + `.duckOthers` | Notification sound is reported not to route to HFP accessories — G4 |
| Visual delivery | Local notification with **`sound = nil`** | The record the user reads after the sound, not the sound itself |
| Concurrency | **One chime, ever**, regardless of how many bubbles overlap | Concurrent earcons need ~300 ms onset separation to be identifiable; we have one meaning, so collapse |
| Duration | 250–400 ms, single pulse, soft attack, small rising interval | Below the 920 ms medium-priority alarm band. Slow and low-density deliberately, because density reads as urgency |
| Level | Ducks the user's audio; absolute level follows system volume, never set independently | An ambient cue that startles is a failed ambient cue |

### Suppression policy

| Rule | Parameter | What it defends against |
| --- | --- | --- |
| Global cooldown | 20 s (doc 02 `T_COOL`) | A chord of chimes when bubbles overlap |
| Per-agent re-arm | 45 min | The same agent announcing itself on every pass |
| Already-greeted | Permanent for the session | Re-introducing an agent the user has already talked to |
| Ignore-decay | Silent after 2 unanswered chimes | Pitching an agent the user has twice declined |
| Per-visit budget | 5 chimes | Habituation across many agents — G5 |
| Quiet mode | User toggle, in-app | We cannot read the hardware ringer switch; see §The silent switch |

### Phase mapping

| Phase | What the earcon is | What it tests |
| --- | --- | --- |
| 1 — simulator | Same code, `fix.source = 'synthetic'` | Suppression policy and threshold, at a thousand synthetic walks per minute |
| 2 — talking | Chime, then the conversation actually starts | Audio-session contention: the chime shares a session with the voice loop |
| 3 — real geography | Coarse ring, real GPS, real pocket | Whether 0.35 is the right threshold, and battery over a real walk |

---

## Detail

### The earcon rescues doc 02's degraded mode

Doc 02 defines three modes. When `σ > R / 2.15` the auto-attach test cannot reach 90%
confidence, so the app falls back to **picker mode** — a list the user chooses from. That mode
was specified as a graceful degradation and quietly assumed the user was looking at the screen.

They are not. Picker mode with a dark screen is indistinguishable from nothing happening.

The earcon fixes this, and it fixes it precisely because its threshold is 0.35 rather than 0.90.
In poor GPS the containment probability may never reach the attach threshold but will comfortably
clear the notify threshold. So the user hears *something is here*, lifts the phone, and sees the
picker — which is exactly the interaction picker mode was designed for and previously had no way
to initiate.

The feature Anton asked for as a convenience turns out to be the missing half of the fallback
path. In picker mode it is not a nicety; it is the entire entry point.

### The chime is a promise, and the margin is where it lies

A trigger at p ≥ 0.35 means roughly: *there is a one-in-three chance you are inside.* Two thirds
of the time, the user who hears a chime and lifts the phone **cannot yet talk to the agent**,
because attachment needs 0.90.

That gap is the main design risk of a loose threshold, and silence is the wrong response to it.
If the chime fires and the screen shows nothing, the chime is a lie and the user learns to
distrust it within an afternoon — which is G5's failure mode arriving by a different road.

So the state between the two thresholds must be *shown*, not hidden:

- `0.35 ≤ p < 0.90` → named agent, plus a direction and a "walk a little closer" affordance.
- `p ≥ 0.90` → attached, conversation available.
- Exited without ever reaching 0.90 → **withdraw the notification.** A stale lock-screen card
  for an agent 200 m behind the user is worse than no card. `removeDeliveredNotifications` on
  coarse-ring exit, and on per-agent containment falling back under 0.35 for the exit hold.

Withdrawal is the detail most likely to be skipped and the one most likely to be noticed.

### The delivery channel, concretely

```swift
// Configured once, at app start, and left configured.
try session.setCategory(.playback, mode: .default,
                        options: [.mixWithOthers, .duckOthers])
```

Three properties of this choice, each load-bearing:

- **`.playback` works from the background.** `.ambient` does not — it has no background playback
  and is muted by the ringer switch. For an app woken by a region crossing, `.ambient` is simply
  the wrong category, despite being the one most tutorials reach for.
- **`.duckOthers` implies `.mixWithOthers`.** Setting duck alone already mixes. The user's podcast
  dips for 300 ms and comes back; it does not stop. Stopping someone's music to tell them a
  statue is nearby is a product failure dressed as an audio bug.
- **It follows the active route.** The session plays to whatever output is current, which is the
  earpiece. This is the property `UNNotificationSound` is reported to lack.

The background-execution contract is worth stating precisely, because it is easy to get
backwards: **the `location` background mode is what keeps the process alive**, since a delivered
location update refreshes the background execution budget. The `audio` background mode is not
what keeps us running — an audio session that plays nothing gets suspended regardless. We declare
`location` for liveness and use `.playback` for the right to emit sound from the background. Two
mechanisms, two jobs.

> `audio` has to be declared as well, for a third reason that belongs to the next document:
> [07](07-audio-path-and-voice-loop.md) §Where the button actually comes from needs it to receive
> headset button presses while backgrounded. It still is not what keeps the process alive.

### The silent switch has no public API

iOS does not expose the ringer switch state to apps. So an app using `.playback` — which by
definition ignores the switch — will chime at a user who silenced their phone on purpose.

There is no way to detect this and no way to honour it automatically. The options are to use
`.ambient` and lose background playback, or to use `.playback` and own the problem in the UI.

Take the second: an explicit in-app **quiet mode** that disables earcons while leaving positioning
and conversation intact, surfaced during onboarding rather than buried. An app that asks is more
honest than an app that guesses wrong, and a user who silenced the phone for a meeting and still
wants the earpiece guide is a real case the hardware switch cannot express.

### What it should sound like, and why

The alarm literature exists because getting this wrong is dangerous in vehicles and hospitals.
It maps onto this feature cleanly, mostly by telling us what *not* to do:

| Finding | Applied here |
| --- | --- |
| Pulse duration, burst density and speed all raise perceived urgency more than annoyance | Choose **one slow pulse.** Urgency is the wrong register — nothing is wrong, something is merely present |
| Medium-priority alarms run ~920 ms, high-priority repetitions ~1250 ms | Stay **well under** both. 250–400 ms. We are not in the alarm hierarchy at all |
| Longer sounds improve identifiability; shorter ones reduce distraction | Identifiability does not apply — there is exactly **one** earcon with one meaning, so take the low-distraction end |
| Concurrent earcons need ~300 ms onset-to-onset separation and distinct timbres to be told apart | Never play two. Collapse overlapping bubbles to one chime and let the notification text carry the count |
| Varying the signal reduces habituation | **Rejected.** Variation means the user must learn a vocabulary. Prefer scarcity — the per-visit budget — over variety |

The last row is a real disagreement with the literature, taken deliberately. Varying alerts
works for trained operators with a reason to learn them. A visitor has no training session.
Scarcity is the version of the same defence that needs no learning.

### Schema addition

Suppression is stateful, which means it is a table. [05](05-data-model-and-contracts.md) is the
schema contract, so this belongs there — recorded here because it is this document's requirement.

```sql
create table earcon_event (
  id            bigserial primary key,
  session_id    uuid not null references session(id),
  agent_id      uuid not null references agent(id),
  fired_at      timestamptz not null default now(),
  p_containment real not null,                  -- the value that cleared the threshold
  sigma_m       real not null,                  -- so a miss can be explained later
  suppressed_by text null check (suppressed_by in
                  ('cooldown','rearm','greeted','ignored','budget','quiet_mode')),
  outcome       text null check (outcome in ('attached','approached','ignored','exited'))
);
create index earcon_event_session_idx on earcon_event (session_id, fired_at);
```

Two deliberate choices. **Suppressed candidates are written too**, with `suppressed_by` set and
no sound emitted — otherwise the only record of the policy's behaviour is the chimes it allowed,
and the interesting question is always what it swallowed. And `outcome` closes the loop: an agent
whose chimes always end in `ignored` is either badly placed or badly described, which is a
placement-quality signal the venue side will want long before anyone asks for analytics.

`p_containment` and `sigma_m` are stored rather than recomputed because σ is not reconstructible
after the fact — doc 02 derives it from a rolling window of stationary fixes that no longer exists.

### Reference implementation

```ts
const P_NOTIFY = 0.35;          // this document
const P_ATTACH = 0.90;          // doc 02

const COOLDOWN_MS   = 20_000;        // doc 02 T_COOL, global across agents
const REARM_MS      = 45 * 60_000;   // per agent
const SESSION_BUDGET = 5;
const IGNORE_LIMIT  = 2;

type EarconState = {
  lastAnyChimeAt: number;
  lastChimeAt: Map<string, number>;
  greeted: Set<string>;                // attached at least once this session
  ignoredCount: Map<string, number>;   // chimed, never approached
  chimesThisSession: number;
  quietMode: boolean;
};

type Candidate = { agentId: string; p: number; sigma: number };

/** Returns the single agent to announce, or a suppression reason. */
function selectEarcon(
  candidates: Candidate[], now: number, s: EarconState
): { agentId: string; p: number; sigma: number } | { suppressedBy: string } {
  if (s.quietMode) return { suppressedBy: 'quiet_mode' };
  if (s.chimesThisSession >= SESSION_BUDGET) return { suppressedBy: 'budget' };
  if (now - s.lastAnyChimeAt < COOLDOWN_MS) return { suppressedBy: 'cooldown' };

  const eligible = candidates
    .filter(c => c.p >= P_NOTIFY)
    .filter(c => !s.greeted.has(c.agentId))
    .filter(c => (s.ignoredCount.get(c.agentId) ?? 0) < IGNORE_LIMIT)
    .filter(c => now - (s.lastChimeAt.get(c.agentId) ?? -Infinity) >= REARM_MS);

  if (eligible.length === 0) return { suppressedBy: nearestReason(candidates, s, now) };

  // Overlapping bubbles collapse to one chime: highest confidence wins.
  return eligible.sort((a, b) => b.p - a.p)[0];
}
```

The sort is the concurrency rule from the summary table made mechanical: many candidates in,
at most one sound out. Everything filtered gets an `earcon_event` row with its reason.

### Battery, and the third load on the SoC

The two-stage design in G3 is what makes this affordable rather than a background location
tracker with extra steps. OS-level geofencing is cheap — the platform's own guidance puts
correctly-implemented geofence monitoring in the low single-digit percent per day, because it
is not polling. Continuous 1 Hz location is *not* cheap, and the architecture confines it to
the inside of a coarse ring: a venue, not a city.

Doc 03's thermal finding is the constraint to respect here. It measured a 44% throughput loss
within minutes of sustained inference and 10–12% battery per 20 iterations, on a device that is
already running GPS and audio. The earcon loop adds a third continuous consumer. Two mitigations
are free and should be in from the start: drop to a coarse accuracy class and a slower cadence
when no agent is within `R + 3σ` of the user, and stop the loop entirely on coarse-ring exit
rather than letting it idle. Neither needs measurement to justify; both need measurement to tune.

Android has an additional structural requirement: a foreground service declaring the `location`
service type, `FOREGROUND_SERVICE_LOCATION`, and `ACCESS_BACKGROUND_LOCATION` granted — a
location foreground service cannot be *started* from the background without it. That is a
permanent, user-visible notification during the walk. Worth reframing rather than hiding: it is
the honest version of "this app is tracking your position right now," and it is also the
surface the quiet-mode toggle should live on.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| Does `.playback` + `.duckOthers` reach a classic-Bluetooth earpiece from the background without forcing the link to HFP? | The whole delivery path in G4 rests on it. **Partly answered by [07](07-audio-path-and-voice-loop.md) G2:** HFP is forced by `.allowBluetooth`, which `.duckOthers` does not imply, and by `.voiceChat` mode, which the earcon path does not set. So it should hold — but a playback-only session has not been tested on a real earbud | **Test on device.** One hour, phase 2 |
| Is 0.35 the right notify threshold? | Invented, not measured. Too low and the chime lies two times in three; too high and the walker is past the bubble. The honest answer needs field walks | Phase 3 field test |
| Is a per-visit budget of 5 right? | G5's ordering is sound, the numbers are modelled. Real venues will have clustered agents and uneven dwell | Phase 3 |
| Can a haptic replace or accompany the chime? | A tap in the pocket sidesteps the ringer switch, the routing problem and the music entirely. Whether CoreHaptics fires reliably from a background-woken app is unverified | Worth one experiment |
| Does continuous location survive a 2-hour walk on Android under Doze? | A foreground service with the `location` type should be exempt, but vendor battery managers are not the AOSP policy and the device floor is still unset — [03](03-technical-stack.md) | Needs the Android device floor first |
| ~~Does the chime fire *before* or *after* the agent is ready to speak?~~ | **Resolved by [07](07-audio-path-and-voice-loop.md) §The earcon threshold is the preheat threshold.** The chime is what makes it ready: 0.35 is where ASR locale allocation and model warm-up start, so by the time containment reaches 0.90 everything is hot. The band this document called a design risk is what pays for the first turn being fast | Settled |

---

## Sources

- [Android — Create and monitor geofences: 100 per app, latency usually under 2 minutes, notification responsiveness](https://developer.android.com/develop/sensors-and-location/location/geofencing)
- [Android geofence limit per app](https://nextbillion.ai/feeds/blog/android-geofencing-api-geofence-limit-per-app)
- [Android 14 — foreground service types are required](https://developer.android.com/about/versions/14/changes/fgs-types-required)
- [Android — foreground service types, location](https://developer.android.com/develop/background-work/services/fgs/service-types)
- [Android — restrictions on starting a foreground service from the background](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start)
- [Geofencing battery and accuracy in practice](https://www.appypie.com/blog/geofencing-in-apps)
- [Apple — custom notification sounds must be under 30 seconds](https://developer.apple.com/library/archive/documentation/NetworkingInternet/Conceptual/RemoteNotificationsPG/SupportingNotificationsinYourApp.html)
- [Apple forums — notification tones not routing to a connected Bluetooth HFP accessory](https://developer.apple.com/forums/thread/808818)
- [Apple forums — notification sound not routing to Bluetooth or external speakers consistently](https://developer.apple.com/forums/thread/815591)
- [Apple — AVAudioSessionSilenceSecondaryAudioHintNotification explained](https://developer.apple.com/library/archive/qa/qa1882/_index.html)
- [duckOthers implies mixWithOthers; lowering background music in Swift](https://heyrahulrs.medium.com/how-to-lower-background-music-volume-when-playing-audio-in-swift-bb5ce9ef8f00)
- [iOS background modes — location updates refresh the background execution budget](https://uiswift.com/enable-continuous-location/)
- [iOS long-running background task categories](https://janviarora.medium.com/what-long-running-tasks-can-ios-support-in-the-background-9089d1c0112f)
- [FRA — In-vehicle auditory alerts literature review: urgency, pulse duration, burst density](https://railroads.dot.gov/sites/fra.dot.gov/files/2022-02/In-Vehicle%20Auditory%20Lit%20Review.pdf)
- [NTL — A review of the literature on alarms, alerts and warnings: habituation](https://rosap.ntl.bts.gov/view/dot/59041/dot_59041_DS1.pdf)
- [FHWA — in-vehicle display icons and information elements: alarm durations](https://www.fhwa.dot.gov/publications/research/safety/03065/06.cfm)
- [Designing auditory warning signals, doctoral thesis](https://www.diva-portal.org/smash/get/diva2:999804/FULLTEXT01.pdf)
