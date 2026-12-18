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

The first still is the town at 0 seconds, every lot held and lit. The last is the same town at 48 seconds: lit, thinning, vacated and reclaimed lots side by side.

<p align="center">
<img src="images/skyline-ill-0s.jpg" width="48%" alt="0 s" />
<img src="images/skyline-ill-48s.jpg" width="48%" alt="48 s" />
</p>

Here are the same moments in the 3D view, at 0, 24 and 48 seconds.

<p align="center">
<img src="images/city-t00.png" width="31%" alt="0 s" />
<img src="images/city-t24.png" width="31%" alt="24 s" />
<img src="images/city-t48.png" width="31%" alt="48 s" />
</p>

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

Every action is logged with the rule behind it, so you can say why each lot was chosen. The full mechanics are on [How decay works](decay.md).

**Video:** _Sarah: add the link to the demo video here._

**Run it live:** see [Run it](run-it.md).
