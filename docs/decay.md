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

The absence clock, the four stages, wear, texture versus geometry, and Phase 2 adoption.

---

<div align="center">
<img src="images/city-t00.png" width="31%" alt="t = 0 s" />
<img src="images/city-t24.png" width="31%" alt="t = 24 s" />
<img src="images/city-t48.png" width="31%" alt="t = 48 s" />
<br /><sub>The Phase 1 timeline at 0, 24 and 48 s.</sub>
</div>

### The absence clock (`timeline.ts`)

Phase 1 is a 48-second clock (`INTRO_DURATION 48`, played at `INTRO_PLAY_SPEED 2.75`). Each building has a **vacate profile**: a delay and a rate built from how close it is to the rim, how steep its ground is, how small it is, and how industrial, commercial or residential it is, plus a hashed `noise` term. Age on the vacate clock is

```
age = max(0, (t - delay) * rate * decaySpeed)
```

and the stage is read from age against fixed marks (`stageFromAge`):

| Stage | Starts at age | Reads as |
| :-- | :-: | :-- |
| **New** | 0 | Clean, light ramp only |
| **Settled** | `settledAt 8` | Lived-in: chalk, soot, mild staining |
| **Abandoned** | `abandonedAt 20` | Water staining, rust bleed, missing panes |
| **Reclaimed** | `reclaimedAt 40` | Pressure and absorption: darkest palette, sparse debris, shell still standing |

Two caps keep the whole town on schedule: no lot may still be New after `STAGE_CAP_NEW 20 s`, and none Settled after `STAGE_CAP_SETTLED 38 s`, except a small deliberate group of core housing (`lingerSettled`, about 15 % at 48 s). Industry and rim lots go first, so the town empties from the outside in.

**Wear** is a second, continuous 0–3 value (`wearFromBuiltTime`) that rises from t = 0 whatever the stage. At 48 s core housing sits near 1.1–1.35, commerce near 1.6–2.1, industry near 2.4–3.

### Stage timeline

```mermaid
flowchart LR
  N["New<br/>age 0"] -->|"age 8"| S["Settled"]
  S -->|"age 20"| A["Abandoned"]
  A -->|"age 40"| R["Reclaimed"]
  N -. "cap: gone by 20 s" .-> S
  S -. "cap: gone by 38 s" .-> A
```

### What changing a parameter does

| Parameter | Where | Effect on the output |
| :-- | :-- | :-- |
| `decaySpeed` | `timeline.ts` | Scales vacate age. Higher means every stage arrives earlier. |
| `settledAt` / `abandonedAt` / `reclaimedAt` | `timeline.ts` | Move the stage thresholds (8 / 20 / 40). Order is enforced with a 0.5 gap. |
| `STAGE_CAP_NEW` / `STAGE_CAP_SETTLED` | `timeline.ts` | Hard deadlines (20 s / 38 s) so the whole town has aged by 48 s. |
| `lingerSettled` | `timeline.ts` | Lets a small core-housing group stay Settled past the cap (about 15 % at 48 s). |
| vacate `delay`, `rate` | per building | Built from rim, steepness, size and use, plus a hashed noise term. Industry and the rim go first. |
| wear 0–3 | `wearFromBuiltTime` | Continuous surface wear, independent of stage. |

### Texture versus geometry (`buildingWearMaterial.ts`)

| | Texture | Geometry |
| :-- | :-- | :-- |
| What | Grime, rain streaks, rust, chalk, salt, moss, painted in a wear shader on the same mesh | Missing panel, broken panes and gutter voids in the shader; debris and tarp instances |
| Starts | Settled onward | Abandoned and Reclaimed only |
| Moves vertices | No | Only debris and tarps |

The method is written up in [Tutorials/decay_texture_vs_geometry.md](../Tutorials/decay_texture_vs_geometry.md). Colour uses a cel-style stepped tone (`celTone3`, `celGate`) so wear reads as flat bands instead of noisy gradients.

<div align="center">
<img src="images/grunge-city-t24.png" width="46%" alt="Grunge palette at 24 s" />
<img src="images/grunge-city-t48.png" width="46%" alt="Grunge palette at 48 s" />
<br /><sub>The dark grunge end-state palette (<code>grungePalette.ts</code>).</sub>
<br /><br />
<img src="images/closeup-industry-stack.png" width="46%" alt="Industrial close-up" />
<img src="images/closeup-rust-dominant.png" width="46%" alt="Rust-dominant close-up" />
</div>

---

## Phase 2: adoption

Phase 2 lets the town be added to. `claims.ts` stores each claim as a plot id, a story count (starting at 1) and the clock time it was claimed, which becomes its age zero. Nothing in the data model can remove or restore a lot.

The **Demo Agent** (`demoAgent.ts`) plays Phase 2 without a person. It follows three named rules, `AGENT_PICK_LOT`, `AGENT_PICK_TYPOLOGY` and `BUILD_ORDER_FROM_GRAMMAR`, with `AGENT_SEED_DEFAULT 6197`, `AGENT_TARGET_PLACEMENTS 18` over about 60 s, and one action every 2.5 s. It is deterministic and add-only.

<div align="center">
<img src="images/agent-claim.png" width="46%" alt="Agent previewing a lot" />
<img src="images/agent-adopt.png" width="46%" alt="Agent adopting a lot" />
</div>
