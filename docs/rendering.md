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

# Rendering: LOD, shaders, Jump In

Level of detail, the Illustration view, roads, and the street-level walk.

---

**Level of detail (`detailLod.ts`, `LodArchetypeMesh.tsx`).** Each archetype has far, mid and near geometry, drawn as instanced meshes. In the Illustration view a single global zoom value `zoomT` (0–1, from the orthographic camera zoom) picks one band for every building (`ZOOM_T_MID 0.62`, `ZOOM_T_NEAR 0.85`), so detail cannot flicker between neighbours. In 3D, bands are chosen per 8 × 8 cell from projected pixel size, with hysteresis, smoothing and instance caps (near 900, mid 420). Shader detail gates (`midGate`, `nearGate`) are driven from the same value so geometry and surface detail change together.

**Illustration view.** Flat cream sky and stone ground, teal roads, one 2048 px shadow map (`IllustrationShadows.tsx`), and fog tuned so far buildings keep their colour instead of washing out.

**Roads (`RoadNetwork.tsx`).** Each edge is a smoothed ribbon sampled every `SAMPLE_STEP_ILL 6.5` units with `SMOOTH_PASSES_ILL 8`. Curbs and sidewalks are trimmed back at junctions so they do not overlap the crossing road.

**Jump In.** A first-person walk (`DecayFirstPerson.tsx`): WASD or arrows to walk and turn, Q/E strafe, Shift run, drag to look, Esc to exit. Movement is checked in three layers: solid building footprints (`jumpSolids.ts`), a walkable map of road, crossing, sidewalk and open land (`walkableMap.ts`), then a slope gate on open land only. Eye height is `JUMP_EYE_HEIGHT 1.6` above the walking surface (`jumpSurface.ts`).
