<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/decay.svg" width="900" alt="How Decay Works" />
</p>

> **At a glance**
>
> **This page:** How the town ages: the 48-second clock, the four stages, surface wear, and how Phase 2 adds to what is left.
>
> **The key idea:** Each building has its own clock. Stages arrive at ages 8, 20 and 40, with hard caps so the whole town has aged by 48 seconds.
>
> **Read next:** [Rendering](rendering.md)

# How decay works

*Nothing in this town is destroyed. Care just stops arriving, building by building, and the shell is left to the weather.*

---

<div align="center">
<img src="images/city-t00.png" width="31%" alt="t = 0 s" />
<img src="images/city-t24.png" width="31%" alt="t = 24 s" />
<img src="images/city-t48.png" width="31%" alt="t = 48 s" />
<br /><sub>The Phase 1 timeline at 0, 24 and 48 s.</sub>
</div>

## Chapter 1: every building has its own clock

Phase 1 lasts 48 seconds (`INTRO_DURATION 48`, played at `INTRO_PLAY_SPEED 2.75`). Each building gets a **vacate profile**, a delay and a rate, built from four questions:

- How close is it to the rim?
- How steep is the ground under it?
- How small is it?
- Is it industrial, commercial or residential?

A hashed `noise` term adds a little unevenness, with no dice rolls. Its age on the clock is:

```
age = max(0, (t - delay) * rate * decaySpeed)
```

Industry and the rim go first, so **the town empties from the outside in**.

## Chapter 2: four stages

Age is read against fixed marks (`stageFromAge`, in `timeline.ts`):

| Stage | Starts at age | What you see |
| :-- | :-: | :-- |
| **New** | 0 | Clean, light ramp only |
| **Settled** | `settledAt 8` | Chalk, soot, mild staining |
| **Abandoned** | `abandonedAt 20` | Water staining, rust bleed, missing panes |
| **Reclaimed** | `reclaimedAt 40` | Darkest palette, sparse debris, shell still standing |

```mermaid
flowchart LR
  N["New<br/>age 0"] -->|"age 8"| S["Settled"]
  S -->|"age 20"| A["Abandoned"]
  A -->|"age 40"| R["Reclaimed"]
  N -. "cap: gone by 20 s" .-> S
  S -. "cap: gone by 38 s" .-> A
```

Two caps keep the whole town on schedule. No lot may still be New after `STAGE_CAP_NEW 20` seconds, and none may be Settled after `STAGE_CAP_SETTLED 38` seconds. The one exception is a small, deliberate group of core housing (`lingerSettled`, about 15 % at 48 s), which holds on. That is the story's point: care has not vanished from the world, it has moved.

## Chapter 3: wear

Separate from the stage, every building has a **wear** value from 0 to 3 (`wearFromBuiltTime`) that rises steadily from the first second. By 48 s, core housing sits near 1.1 to 1.35, commerce near 1.6 to 2.1 and industry near 2.4 to 3.

## Chapter 4: how a building looks worn

Wear is painted before it is modelled (`buildingWearMaterial.ts`).

| | Texture | Geometry |
| :-- | :-- | :-- |
| What | Grime, rain streaks, rust, chalk, salt and moss, painted by a shader on the same mesh | A missing panel, broken panes and gutter voids in the shader; debris and tarp instances |
| Starts | Settled onward | Abandoned and Reclaimed only |
| Moves vertices | No | Only debris and tarps |

Colour uses stepped, cel-style tones (`celTone3`, `celGate`), so wear reads as flat bands rather than noisy gradients. The method is written up in [Tutorials/decay_texture_vs_geometry.md](../Tutorials/decay_texture_vs_geometry.md).

<div align="center">
<img src="images/grunge-city-t24.png" width="46%" alt="Grunge palette at 24 s" />
<img src="images/grunge-city-t48.png" width="46%" alt="Grunge palette at 48 s" />
<br /><sub>The dark end-state palette (<code>grungePalette.ts</code>).</sub>
<br /><br />
<img src="images/closeup-industry-stack.png" width="46%" alt="Industrial close-up" />
<img src="images/closeup-rust-dominant.png" width="46%" alt="Rust-dominant close-up" />
</div>

## Chapter 5: someone returns (Phase 2)

When the clock ends, nothing resets. Phase 2 lets the town be **added to**. `claims.ts` stores each claim as a plot id, a story count (starting at 1) and the clock time it was claimed, which becomes its age zero. Nothing in the data can remove or restore a lot.

The **Demo Agent** (`demoAgent.ts`) plays Phase 2 without a person. It follows three named rules, `AGENT_PICK_LOT`, `AGENT_PICK_TYPOLOGY` and `BUILD_ORDER_FROM_GRAMMAR`. Its seed is `AGENT_SEED_DEFAULT 6197`, it makes `AGENT_TARGET_PLACEMENTS 18` placements over about 60 s, and it acts once every 2.5 s. It is deterministic and add-only.

<div align="center">
<img src="images/agent-claim.png" width="46%" alt="Agent previewing a lot" />
<img src="images/agent-adopt.png" width="46%" alt="Agent adopting a lot" />
</div>

## What changing a parameter does

| Parameter | Effect |
| :-- | :-- |
| `decaySpeed` | Scales age. Higher means every stage arrives earlier. |
| `settledAt` / `abandonedAt` / `reclaimedAt` | Move the stage marks (8 / 20 / 40). Order is enforced with a 0.5 gap. |
| `STAGE_CAP_NEW` / `STAGE_CAP_SETTLED` | Hard deadlines (20 s / 38 s). |
| `lingerSettled` | How many core homes stay Settled past the cap (about 15 % at 48 s). |
| vacate `delay`, `rate` | Per building, from rim, steepness, size and use. |
| wear 0 to 3 | Surface wear, independent of stage. |

**Next:** see how all of this is drawn in [Rendering](rendering.md).
