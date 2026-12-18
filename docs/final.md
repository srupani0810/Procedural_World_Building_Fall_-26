<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/final.svg" width="900" alt="Final Demo" />
</p>

> **At a glance**
>
> **This page:** The end-of-semester demo of DECAY: Phase 1 stills from 0 to 48 seconds and the video link.
>
> **The key idea:** Watch the town age, then see how Phase 2 adds to it.
>
> **Read next:** [Run it live](run-it.md)

# Final demo

*The whole story in about a minute: a working town, forty-eight seconds of absence, and then someone adds to what remains.*

---

## Phase 1: the town empties

Phase 1 starts with a complete, working town and lets it age on a 48-second timeline (`INTRO_DURATION 48`). There is no disaster and no single cause. Every building has its own clock, the clocks are set by rules about where and what the building is, and the clocks do not agree.

<p align="center">
<img src="images/skyline-ill-0s.jpg" width="48%" alt="0 s" />
<img src="images/skyline-ill-48s.jpg" width="48%" alt="48 s" />
<br /><sub>The Illustration view at 0 s and at 48 s.</sub>
</p>

<p align="center">
<img src="images/city-t00.png" width="31%" alt="0 s" />
<img src="images/city-t24.png" width="31%" alt="24 s" />
<img src="images/city-t48.png" width="31%" alt="48 s" />
<br /><sub>The 3D view at 0, 24 and 48 s. Lit and clean at the start, a mix of lit, stained and dark lots by the end.</sub>
</p>

### At 0 seconds

Every lot is **New**: clean walls, windows lit, no stains. The town is held in place by the work that is still happening in it.

### Who goes first

Each building gets a score for how early its upkeep fails. The highest scores start vacating first. The score is built from what the lot is and where it sits (`buildVacateProfiles` in `timeline.ts`):

| Factor | Effect on the score | In the story |
| :-- | :-: | :-- |
| Industry or rail yard | **+0.48** | The work that left first |
| Commerce or civic | +0.18 | Next to go |
| Distance from the rim | +0.22 | The outer edge empties before the core |
| Steep ground | +0.08 | Harder to keep up |
| Small plot | +0.04 | Less worth keeping up |
| Hashed noise | +0.05 | A little unevenness, never a dice roll |
| Housing | **-0.12** | People hold on longest |

Each use also has a built-in lag before it starts vacating: industry 0 s, commerce 3.5 s, other uses 2.5 s, housing 6 s. A lot's start time is its rank in the score order (spread over about 10 seconds) plus that lag.

Rim lots and industry age up to 20% faster than the rest, a rule called **neighbour contagion**: emptiness spreads. The result is that **the town empties from the outside in**, and you can read why one street goes before the next.

### The four stages

Each building's age runs from its own start time:

```
age = max(0, (t - delay) * rate * decaySpeed)
```

| Stage | Starts at age | What you see | What it means |
| :-- | :-: | :-- | :-- |
| **New** | 0 | Clean walls, windows lit | The work is here, so the care is too. |
| **Settled** | `settledAt 8` | Chalk, soot, mild staining | Lived in, with upkeep slipping. |
| **Abandoned** | `abandonedAt 20` | Water stains, rust bleed, missing panes | The enclosure has failed. Weather is entering. |
| **Reclaimed** | `reclaimedAt 40` | Darkest palette, sparse debris, a few openings | Weather and ground press on the shell. It is still standing. |

The order follows how real vacant buildings fail: roof and windows first, then water, then surface decay. Nothing collapses for effect.

### The deadlines

Two hard caps keep the town on schedule, whatever else the rules say:

- **`STAGE_CAP_NEW 20`**: no lot is still New after 20 seconds.
- **`STAGE_CAP_SETTLED 38`**: no lot is still Settled after 38 seconds, except the lingering group below.

The aim at 48 seconds is roughly 0 % New, 15 % Settled, 35 % Abandoned and 50 % Reclaimed.

### The holdouts

Not everything goes. About **15 % of the town**, mostly core housing (inside the inner half of the map, picked by a hash), is allowed to stay Settled at 48 seconds. These lots leave New between about 10 and 20 seconds and then age slowly (the log tags them `MAINTENANCE_HISTORY`). They are the story's point that care has not vanished from the world. It has moved somewhere else.

### Wear, underneath

Alongside the stages, every building has a **wear** value from 0 to 3 that rises steadily from the first second (`wearFromBuiltTime`). It is the reason a New building already looks slightly worn, and the reason even a holdout is visibly aged at 48 seconds. The wear a lot reaches at 48 s depends on its use:

| Use | Wear at 48 s |
| :-- | :-: |
| Core housing | about 1.05 to 1.35 |
| Commerce | about 1.6 to 2.1 |
| Industry | about 2.4 to 3 |

### At 48 seconds

The town is a **mix**: a few lit homes in the core, thinning blocks, vacated lots and dark reclaimed industry at the rim, all side by side. It is not a ruin where everything fell at once.

### Checking it

Every stage change is written to the process log with the rule behind it:

```
[stage] p2911 abandoned→reclaimed · t=48.0s · rule housing+rim+small-plot+lingering+STAGE_CAP_NEW+STAGE_CAP_SETTLED
```

The Debug panel shows lots per stage over time, and a monotonicity test confirms stages only move forward. See [Debug layers](debug.md). The full clock and its parameters are on [The project: how the city is built and how it decays](how-it-works.md#part-3-letting-it-decay).

## Phase 2: someone returns

When the 48-second clock ends, the town does not reset. Every lot stays exactly where Phase 1 left it, and the ageing keeps going. Phase 2 is the first act of care in a long time, and it has one rule: **you only add**. Nothing can be demolished, repaired or cleared.

<p align="center">
<img src="images/agent-claim.png" width="48%" alt="The Demo Agent previewing an empty lot" />
<img src="images/agent-adopt.png" width="48%" alt="The Demo Agent adopting an abandoned shell" />
<br /><sub>Left: the agent previews an empty lot before claiming it. Right: it adopts an abandoned shell.</sub>
</p>

### Three ways to add

| Action | What it works on | What happens | Share of the agent's moves |
| :-- | :-- | :-- | :-: |
| **Claim** | An empty open lot | A new building starts at 1 story and stage New. Its age zero is the moment it was claimed, so it will weather too. | about 65 % of the rest |
| **Adopt** | An abandoned or reclaimed shell | The shell keeps its stains and debris. It only gains scaffold, a deck or new story, patched panels and lit windows. Its shape is not changed. | about 35 % of the rest |
| **Add** | A shell that was already adopted | One more story, or an annex beside it. | about 22 % of all moves, when one is available |

Nothing in the data can remove a claim, restore a decayed building, or turn a shell back into open land.

### How the Demo Agent chooses

The Demo Agent plays Phase 2 with no person involved. Its seed is `6197`, it makes 18 placements, and it acts once every 2.5 seconds. It follows named rules, so every choice can be explained:

- **`AGENT_PICK_LOT`** scores empty lots by how central they are, how close to a road, and how near they are to places already claimed, with a small district spread. The best score wins. New activity grows outward from where care has already returned.
- **Shell choice** works the same way for shells. It weights centrality (0.30), road access (0.20), nearness to already-lit buildings (0.35) and distance from the rim (0.10).
- **`AGENT_PICK_TYPOLOGY`** matches the building to the lot's land use. Park and farm lots are remapped to a building use. Story count comes from how central the lot is and how big it is.

There is no random number anywhere in this. Each decision is a hash of the seed and the step number, so the same seed plays out identically every time.

### How a build looks

A claimed building assembles in 1.5 to 2.5 seconds, in the order set by `BUILD_ORDER_FROM_GRAMMAR`. Each number is how far through the build that step finishes.

| Foundation | Floors | Facade | Windows | Roof | Props | Lamps |
| :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 0.12 | 0.40 | 0.58 | 0.72 | 0.84 | 0.93 | 1.00 |

An adopted shell is drawn as overlays on top of the old building, in the order set by `ADOPT_ORDER_FROM_GRAMMAR`, also over 1.5 to 2.5 seconds:

| Scaffold | Roof deck or story | Patched panels | Lit windows |
| :-: | :-: | :-: | :-: |
| 0.35 | 0.55 | 0.75 | 1.00 |

The old grime stays under the new light. That is the point: care returns, and the past is still standing.

### What a person can do

| You can | You cannot |
| :-- | :-- |
| Click an empty lot in **Claim mode** | Demolish anything |
| Add stories to your own new lots | Repair a decayed building |
| Press **Claim by rule** to claim from the centre outward | Erase a shell |
| Press **Demo agent** and watch the rules play out | Stop the clock |

Every action is logged with the rule behind it, so you can say why each lot was chosen. The full mechanics are on [The project: how the city is built and how it decays](how-it-works.md#part-3-letting-it-decay).

**Video:** _Sarah: add the link to the demo video here._

**Run it live:** see [Run it](run-it.md).
