<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/rendering.svg" width="900" alt="Rendering" />
</p>

> **At a glance**
>
> **This page:** How the city stays readable and fast at every zoom, plus the Illustration view and the street-level walk.
>
> **The key idea:** One zoom value picks the level of detail for every building, so detail arrives when you zoom in and never flickers between neighbours.
>
> **Read next:** [Debug layers](debug.md)

# Rendering: how the town stays readable

*The same town has to look right from high above and from the sidewalk, without flicker and without slowing down.*

---

## The problem

The town has hundreds of buildings. If every one is drawn in full detail all the time, the computer crawls. If detail switches on and off carelessly, the town shimmers every time you move the camera. So the real question is: **how much detail does each building need right now?**

## One dial for the whole town

Every building type is modelled three times: a simple **far** version, a **mid** version and a detailed **near** version. They are drawn as *instances*, which means many copies of one model are drawn in a single call.

In the Illustration view, the app reads one number from the camera, `zoomT`, between 0 (far away) and 1 (up close). That number picks the version for **every building at once**:

| `zoomT` | Version drawn | Threshold |
| :-: | :-- | :-- |
| below 0.62 | Far | `ZOOM_T_MID 0.62` |
| 0.62 to 0.85 | Mid | |
| above 0.85 | Near | `ZOOM_T_NEAR 0.85` |

Because every building reads the same dial, two neighbours can never disagree. That is what stops the flicker.

In the 3D view the camera tilts, so one dial is not enough. There the ground is split into 8 × 8 cells and each cell gets a version from how big it looks on screen. Three safeguards keep it calm:

- **Hysteresis**: a cell will not flip back and forth at the edge of a threshold.
- **Smoothing**: changes are eased in.
- **Caps**: at most 900 near and 420 mid instances at a time.

The paint follows the same dial. Window panes and trim fade in with `midGate` and `nearGate`, so shape and surface detail change together.

*Code: `detailLod.ts`, `LodArchetypeMesh.tsx`.*

## The Illustration view

This is the calm, drawn look. The sky is flat cream, the ground is stone, the roads are teal. One 2048 px shadow map gives the buildings weight. Fog is tuned so that distant buildings keep their colour instead of washing out to grey.

*Code: `IllustrationShadows.tsx`.*

## The roads

Early roads looked choppy, because each road was sampled coarsely and the curbs overlapped where roads crossed. The fix has two parts:

1. Each road is a **smoothed ribbon**: a point every 6.5 units (`SAMPLE_STEP_ILL`), smoothed over 8 passes (`SMOOTH_PASSES_ILL`).
2. Curbs and sidewalks are **trimmed back at junctions**, so they stop at the crossing road instead of running through it.

*Code: `RoadNetwork.tsx`.*

## Walking in (Jump In)

Last, you can step down into the street.

| Key | Action |
| :-: | :-- |
| W A S D or arrows | Walk and turn |
| Q / E | Strafe |
| Shift | Run |
| Drag | Look around |
| Esc | Leave |

Every step passes three checks, in order:

1. **Solid footprints**: you cannot walk through a building (`jumpSolids.ts`).
2. **Walkable map**: you can stand on road, crossing, sidewalk or open land (`walkableMap.ts`).
3. **Slope gate**: on open land only, steep ground blocks you.

Your eye sits 1.6 units above the surface (`JUMP_EYE_HEIGHT`, `jumpSurface.ts`).

This is the roughest part of the project. At street level, buildings still look flatter than they do from above, and I did not find the root cause before the deadline. The [learning journey](journey.md) says more.
