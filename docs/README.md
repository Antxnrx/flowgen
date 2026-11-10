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
```

## Documents

| # | Document | Decision it serves | Status |
| --- | --- | --- | --- |
| 01 | [Viability constraints](01-viability-constraints.md) | Who pays, native vs web, what we may remember | Researched; **partly superseded by 03** |
| 02 | [Bubble attachment spec](02-bubble-attachment-spec.md) | When an agent attaches, holds, and releases | Design, unimplemented, untested |
| 03 | [Technical stack](03-technical-stack.md) | On-device inference, native app, hybrid routing | Recommendation, nothing built |

**Read order:** 01 for the commercial and legal frame, 03 for what the on-device decision
changes about it, then 02 for the interaction mechanics.

## Scope as of 2026-11-10

| Dimension | Decision |
| --- | --- |
| Deployment context | Sparse outdoor placement + consumer open world |
| Placement authority | Anyone may place an agent anywhere |
| Access | Open — anyone may talk to any agent |
| Platform | **Native app** (React Native + Expo), forced by on-device inference |
| Inference | **On-device, tiered.** OS-supplied models where available, bundled Gemma 3n as fallback, cloud only as escalation |
| Positioning | Phone GPS. BLE now technically available via native, but unused in v1 |
| Memory | Private per user, per visit, ephemeral, on-device. Cross-agent handoff carries structured fields only, never prose |
| Explicitly out of scope for v1 | Indoor galleries, dense designed layouts, cross-visit memory |

## Health warning

No number in these documents has been measured on real hardware yet. Values marked
**(tune)** are starting hypotheses derived from published figures, not results. Document 02
§8 lists the falsification tests, in the order that kills the project fastest.
