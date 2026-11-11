# FlowGen — Design Documentation

## Motive

FlowGen places **AI voice agents at fixed real-world coordinates**. An agent has no body and
no screen presence. A user walks within range, the agent activates, and they talk. Walk away
and it releases.

This folder exists to settle the questions that are expensive to get wrong *after* writing
code: what business model survives the cost structure, which platform the device APIs
actually permit, what Indian law allows us to remember, and how attachment works when the
only position signal is a noisy phone GPS.

Every document here follows the same shape: **motive → supporting graphs → summary table →
detail → sources.**

## Document map

```mermaid
flowchart TD
    A["01 - Viability constraints"] --> B["Decides: payer, platform, memory model"]
    B --> C["02 - Bubble attachment spec"]
    C --> D["Decides: when an agent activates"]
    B --> E["03 - Technical stack"]
    E --> F["Decides: on-device inference, native app"]
    E -.->|"overturns rows 4, 5, 7, 8"| A
    E -.->|"resolves foreground-only"| C
    G["04 - Venue sessions and identity"] --> H["Decides: entry gate, identity, retention, onboarding"]
    G -.->|"resolves row 9, revises retention"| A
    G -.->|"improves sigma and placement"| C
    G -.->|"moves the trust boundary"| E
```

## Documents

| # | Document | Decision it serves | Status |
| --- | --- | --- | --- |
| 01 | [Viability constraints](01-viability-constraints.md) | Who pays, native vs web, what we may remember | Researched; **partly superseded by 03 and 04** |
| 02 | [Bubble attachment spec](02-bubble-attachment-spec.md) | When an agent attaches, holds, and releases | Design, unimplemented, untested |
| 03 | [Technical stack](03-technical-stack.md) | On-device inference, native app, hybrid routing | Recommendation, nothing built |
| 04 | [Venue sessions and identity](04-venue-sessions-and-identity.md) | Entry gate, personal agent, identity, retention, venue onboarding | Reconciliation; **3 decisions blocked on Anton** |

**Read order:** 01 for the commercial and legal frame, 03 for what the on-device decision
changes about it, 04 for what the venue-session flow changes about both, then 02 for the
interaction mechanics.

**Blocked on Anton** (doc 04 open questions): does "enclosed" mean bounded or roofed; what
"Voxora" refers to; venue-issued earpiece or bring-your-own. Each one moves the architecture.

## Scope as of 2026-11-11

| Dimension | Decision |
| --- | --- |
| Deployment context | **Bounded outdoor venues** (gate, perimeter, surveyed agents) + sparse open-world placement |
| Entry | **QR scan at the venue entrance** — install prompt, age gate, and position anchor in one act |
| Placement authority | Venue authors its own agent set inside its perimeter; anyone may place in the open world |
| Access | Open — anyone may talk to any agent |
| Platform | **Native app** (React Native + Expo), forced by on-device inference |
| Inference | **On-device, tiered.** OS-supplied models where available, bundled Gemma 3n as fallback, cloud only as escalation |
| Audio | **LE Audio / LC3 earpiece.** Classic Bluetooth is disqualifying — it spends the whole 200 ms budget on transport |
| Positioning | Phone GPS, σ anchored at the surveyed QR. BLE available via native but unused in v1 |
| Identity | One account per verified phone. **"One human = one account" is policy, never a security primitive** |
| Memory | Three tiers: session (visit, on-device), visit history (structured, user-deletable), processing logs (server, contentless, ≥1 year per DPDP Rule 8(3)) |
| Agent model | A venue agent is a **signed content bundle**, not a deployed service. One local model interprets it |
| Explicitly out of scope for v1 | Roofed/indoor venues, beacon positioning, open chat transcripts, Aadhaar-based uniqueness |

## Health warning

No number in these documents has been measured on real hardware yet. Values marked
**(tune)** are starting hypotheses derived from published figures, not results. Document 02
§8 lists the falsification tests, in the order that kills the project fastest.
